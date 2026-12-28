import { afterEach, describe, expect, test } from 'vitest'

import { days_between, is_overdue, parse_local } from '@x-tech-laboratories/x-app/dates'

import { rule_from, type SavedCondition, type SavedRule } from '../src/shared/saved_rules.ts'
import type { RuleCondition, Task } from '../src/shared/tasks.ts'
import { frequency_of, rule_matches } from '../src/web/rules.ts'
import { make_task } from './fixtures.ts'
import { close_test_database, open_test_database, store } from './store.ts'

// ============================================================================
// What the older conditions match
// ============================================================================

const NOW = new Date(2026, 5, 10, 12, 0)

// The matching each older condition was saved under, which its converted form is held against.
function older_holds(condition: SavedCondition, task: Task): boolean {
  switch (condition.kind) {
    case 'status': return task.is_done === condition.is_done
    case 'due': {
      if (condition.when === 'none') return task.due_at === null
      if (task.due_at === null) return false
      if (condition.when === 'overdue') return is_overdue(task.due_at, NOW)
      const day_offset = days_between(NOW, parse_local(task.due_at))
      if (condition.when === 'today') return day_offset === 0
      if (condition.when === 'within_days') return day_offset >= 0 && day_offset <= condition.days
      return true
    }
    case 'start': {
      if (condition.when === 'none') return task.start_at === null
      if (condition.when === 'passed_or_none') return task.start_at === null || parse_local(task.start_at) <= NOW
      const has_started = task.start_at !== null && parse_local(task.start_at) <= NOW
      return condition.when === 'started' ? has_started : !has_started
    }
    case 'completed_within': return task.is_done && task.done_at !== null && days_between(new Date(task.done_at), NOW) < condition.days
    case 'recurring': return (task.recurrence !== '') === condition.is_recurring
    case 'frequency': return frequency_of(task.recurrence) === condition.freq
    case 'nested': return older_matches(condition, task)
    default: throw new Error(`no older matching for ${condition.kind}`)
  }
}

function older_matches(rule: SavedRule, task: Task): boolean {
  const holds = (condition: SavedCondition) => older_holds(condition, task)
  return rule.match === 'all' ? rule.conditions.every(holds) : rule.conditions.length === 0 || rule.conditions.some(holds)
}

// ============================================================================
// Tasks and conditions
// ============================================================================

const DATES = [
  null, '2026-05-01', '2026-06-03', '2026-06-04', '2026-06-09', '2026-06-09T23:59', '2026-06-10', '2026-06-10T00:00', '2026-06-10T11:59',
  '2026-06-10T12:00', '2026-06-10T12:01', '2026-06-11', '2026-06-17', '2026-06-17T23:59', '2026-06-18', '2027-01-01'
]
const RECURRENCES = ['', 'FREQ=DAILY', 'FREQ=WEEKLY;INTERVAL=2', 'FREQ=WEEKLY', 'FREQ=MONTHLY;INTERVAL=3', 'FREQ=YEARLY']

// Every date as a due, start and completed one, on done and open tasks, with the other date and the repeat varied beside it.
const TASKS: Task[] = DATES.flatMap((date, index) =>
  [true, false].flatMap((is_done) => {
    const other_date = DATES[(index * 5 + 3) % DATES.length]!
    const recurrence = RECURRENCES[index % RECURRENCES.length]!
    const done_at = date === null ? null : parse_local(date).toISOString()
    return [
      make_task({ id: `due ${date} ${is_done}`, due_at: date, start_at: other_date, is_done, done_at, recurrence }),
      make_task({ id: `start ${date} ${is_done}`, start_at: date, due_at: other_date, is_done, done_at, recurrence })
    ]
  })
)

const OLDER_CONDITIONS: SavedCondition[] = [
  ...(['overdue', 'today', 'within_days', 'any', 'none'] as const).map((when) => ({ kind: 'due' as const, when, days: 7 })),
  ...(['started', 'not_started', 'passed_or_none', 'none'] as const).map((when) => ({ kind: 'start' as const, when })),
  { kind: 'completed_within', days: 1 },
  { kind: 'completed_within', days: 7 },
  { kind: 'recurring', is_recurring: true },
  { kind: 'recurring', is_recurring: false },
  ...(['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'] as const).map((freq) => ({ kind: 'frequency' as const, freq }))
]

const is_open: SavedCondition = { kind: 'status', is_done: false }

function expect_same_matches(rule: SavedRule): void {
  const converted = rule_from(rule)
  const older_ids = TASKS.filter((task) => older_matches(rule, task)).map((task) => task.id)
  const converted_ids = TASKS.filter((task) => rule_matches(converted, task, TASKS, new Set(), [], NOW)).map((task) => task.id)
  expect(converted_ids).toEqual(older_ids)
}

// ============================================================================
// Conversion
// ============================================================================

describe('older conditions', () => {
  describe.each(OLDER_CONDITIONS.map((condition) => [JSON.stringify(condition), condition] as const))('%s', (_name, condition) => {
    test('tells the example tasks apart', () => {
      const matched = TASKS.filter((task) => older_holds(condition, task))
      expect(matched.length).toBeGreaterThan(0)
      expect(matched.length).toBeLessThan(TASKS.length)
    })

    test.each(['all', 'any'] as const)('matches the same tasks at the top of a rule matching %s', (match) => {
      expect_same_matches({ match, conditions: [condition] })
      expect_same_matches({ match, conditions: [is_open, condition] })
    })

    test.each(['all', 'any'] as const)('matches the same tasks inside groups in a rule matching %s', (match) => {
      const other_match = match === 'all' ? 'any' : 'all'
      const inner: SavedCondition = { kind: 'nested', match, conditions: [condition, is_open] }
      expect_same_matches({ match, conditions: [is_open, { kind: 'nested', match: other_match, conditions: [condition, { kind: 'due', when: 'today', days: 7 }] }] })
      expect_same_matches({ match, conditions: [{ kind: 'nested', match: other_match, conditions: [inner, { kind: 'start', when: 'none' }] }] })
    })
  })

  const planned = (field: 'due' | 'start', when: 'passed' | 'not_passed' | 'not_set'): RuleCondition => ({ kind: 'date', field, when, count: 7, unit: 'days' })

  test.each<[SavedCondition, RuleCondition]>([
    [{ kind: 'due', when: 'overdue', days: 7 }, planned('due', 'passed')],
    [{ kind: 'due', when: 'within_days', days: 30 }, { kind: 'date', field: 'due', when: 'within_next', count: 30, unit: 'days' }],
    [{ kind: 'start', when: 'started' }, planned('start', 'passed')],
    [{ kind: 'start', when: 'passed_or_none' }, { kind: 'nested', match: 'any', conditions: [planned('start', 'passed'), planned('start', 'not_set')] }],
    [{ kind: 'start', when: 'not_started' }, { kind: 'nested', match: 'any', conditions: [planned('start', 'not_passed'), planned('start', 'not_set')] }],
    [{ kind: 'completed_within', days: 3 }, { kind: 'date', field: 'completed', when: 'within_past', count: 3, unit: 'days' }],
    [{ kind: 'recurring', is_recurring: true }, { kind: 'repeats', when: 'yes' }],
    [{ kind: 'recurring', is_recurring: false }, { kind: 'repeats', when: 'no' }],
    [{ kind: 'frequency', freq: 'DAILY' }, { kind: 'repeats', when: 'every', count: null, unit: 'days' }],
    [{ kind: 'frequency', freq: 'WEEKLY' }, { kind: 'repeats', when: 'every', count: null, unit: 'weeks' }],
    [{ kind: 'frequency', freq: 'MONTHLY' }, { kind: 'repeats', when: 'every', count: null, unit: 'months' }],
    [{ kind: 'frequency', freq: 'YEARLY' }, { kind: 'repeats', when: 'every', count: null, unit: 'years' }]
  ])('%j reads as %j', (saved, expected) => {
    expect(rule_from({ match: 'all', conditions: [saved] })).toEqual({ match: 'all', conditions: [expected] })
    expect(rule_from({ match: 'any', conditions: [{ kind: 'nested', match: 'all', conditions: [saved] }] })).toEqual({ match: 'any', conditions: [{ kind: 'nested', match: 'all', conditions: [expected] }] })
  })

  test("a rule in today's shape stays as it is", () => {
    const rule = rule_from({ match: 'any', conditions: [...OLDER_CONDITIONS, is_open, { kind: 'title', text: 'milk' }] })
    expect(rule_from(rule)).toEqual(rule)
  })
})

// ============================================================================
// Reading the store
// ============================================================================

describe('tags read from the store', () => {
  afterEach(close_test_database)

  test('an older rule is listed in the new shape and its stored text is left alone', () => {
    const database = open_test_database()
    const older_rule = JSON.stringify({ match: 'any', conditions: [{ kind: 'nested', match: 'all', conditions: [{ kind: 'due', when: 'within_days', days: 14 }] }] })
    const tag = store.add_tag('Soon', 'filters', null, { match: 'all', conditions: [] }, null, null, true)
    database.prepare('UPDATE tags SET rule = ? WHERE id = ?').run(older_rule, tag.id)

    expect(store.list_tags().find((each) => each.id === tag.id)!.rule).toEqual({
      match: 'any',
      conditions: [{ kind: 'nested', match: 'all', conditions: [{ kind: 'date', field: 'due', when: 'within_next', count: 14, unit: 'days' }] }]
    })
    expect(database.prepare('SELECT rule FROM tags WHERE id = ?').get(tag.id)).toEqual({ rule: older_rule })
  })

  test.each([
    ['{}', { match: 'any', conditions: [] }],
    ['null', null],
    ['{"match":"all","conditions":"none"}', { match: 'all', conditions: [] }],
    ['{"match":"all","conditions":[null,{"kind":"status","is_done":true}]}', { match: 'all', conditions: [{ kind: 'status', is_done: true }] }],
    ['{"match":"all","conditions":[{"kind":"nested","match":"any"}]}', { match: 'all', conditions: [{ kind: 'nested', match: 'any', conditions: [] }] }]
  ])('a damaged rule %s is read as far as it can be and every tag is still listed', (text, expected) => {
    const database = open_test_database()
    const tag = store.add_tag('Damaged', 'filters', null, { match: 'all', conditions: [] }, null, null, true)
    const tag_count = store.list_tags().length
    database.prepare('UPDATE tags SET rule = ? WHERE id = ?').run(text, tag.id)

    const tags = store.list_tags()
    expect(tags).toHaveLength(tag_count)
    expect(tags.find((each) => each.id === tag.id)!.rule).toEqual(expected)
  })

  test('the preset Actionable filter reads as a start date that has passed or is not set', () => {
    open_test_database()
    const start = { kind: 'date', field: 'start', count: 7, unit: 'days' }
    expect(store.list_tags().find((tag) => tag.id === 'filter_actionable')!.rule!.conditions[1]).toEqual({
      kind: 'nested', match: 'any', conditions: [{ ...start, when: 'passed' }, { ...start, when: 'not_set' }]
    })
  })
})
