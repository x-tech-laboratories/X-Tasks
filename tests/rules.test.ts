import { describe, expect, test } from 'vitest'

import type { LevelCondition, RuleCondition, TagRule, Task } from '../src/shared/tasks.ts'
import { frequency_of, level_of, rule_matches, rule_refers_to } from '../src/web/rules.ts'
import { chain_tag_ids_of } from '../src/web/views.ts'
import { make_tag, make_task } from './fixtures.ts'

// ============================================================================
// Tag holders
// ============================================================================

describe('tag conditions by holder', () => {
  const tags = [make_tag({ id: 'work', group_id: 'area' })]
  const parent = make_task({ id: 'parent', tag_ids: ['work'] })
  const child = make_task({ id: 'child', parent_id: 'parent' })
  const tagged_child = make_task({ id: 'tagged_child', parent_id: 'parent', tag_ids: ['work'] })
  const loner = make_task({ id: 'loner' })
  const all_tasks = [parent, child, tagged_child, loner]

  function matching(...conditions: RuleCondition[]): string[] {
    const matches = (task: Task) => rule_matches({ match: 'all', conditions }, task, all_tasks, chain_tag_ids_of(task, all_tasks), tags)
    return all_tasks.filter(matches).map((task) => task.id)
  }

  test('a condition saved without a holder reads the task and the tasks above it', () => {
    expect(matching({ kind: 'tagged', is_tagged: false })).toEqual(['loner'])
    expect(matching({ kind: 'tag', tag_id: 'work', has_tag: true })).toEqual(['parent', 'child', 'tagged_child'])
  })

  test('held by the task reads only its own tags', () => {
    expect(matching({ kind: 'tagged', is_tagged: false, held_by: 'task' })).toEqual(['child', 'loner'])
    expect(matching({ kind: 'group', group_id: 'area', has_tag: true, held_by: 'task' })).toEqual(['parent', 'tagged_child'])
  })

  test('held above reads only the tasks above it', () => {
    expect(matching({ kind: 'tag', tag_id: 'work', has_tag: true, held_by: 'above' })).toEqual(['child', 'tagged_child'])
  })

  test('the two combine into an untagged task under a tagged parent', () => {
    expect(matching({ kind: 'tagged', is_tagged: false, held_by: 'task' }, { kind: 'tagged', is_tagged: true, held_by: 'above' })).toEqual(['child'])
  })
})

// ============================================================================
// Nested groups
// ============================================================================

describe('nested condition groups', () => {
  const tags = [make_tag({ id: 'work', group_id: 'area' }), make_tag({ id: 'home', group_id: 'area' })]
  const work = make_task({ id: 'work', tag_ids: ['work'] })
  const home = make_task({ id: 'home', tag_ids: ['home'] })
  const done_work = make_task({ id: 'done_work', tag_ids: ['work'], is_done: true })
  const repeating = make_task({ id: 'repeating', recurrence: 'FREQ=DAILY' })
  const all_tasks = [work, home, done_work, repeating]

  const is_open: RuleCondition = { kind: 'status', is_done: false }
  const has_work: RuleCondition = { kind: 'tag', tag_id: 'work', has_tag: true }
  const has_home: RuleCondition = { kind: 'tag', tag_id: 'home', has_tag: true }
  const repeats: RuleCondition = { kind: 'repeats', when: 'yes' }

  function matching(rule: TagRule): string[] {
    return all_tasks.filter((task) => rule_matches(rule, task, all_tasks, chain_tag_ids_of(task, all_tasks), tags)).map((task) => task.id)
  }

  test('an any group inside an all rule', () => {
    expect(matching({ match: 'all', conditions: [is_open, { kind: 'nested', match: 'any', conditions: [has_work, has_home] }] })).toEqual(['work', 'home'])
  })

  test('an all group inside an any rule', () => {
    expect(matching({ match: 'any', conditions: [repeats, { kind: 'nested', match: 'all', conditions: [has_work, is_open] }] })).toEqual(['work', 'repeating'])
  })

  test('groups nest to any depth', () => {
    const innermost: RuleCondition = { kind: 'nested', match: 'any', conditions: [has_home, repeats] }
    const middle: RuleCondition = { kind: 'nested', match: 'all', conditions: [is_open, innermost] }
    expect(matching({ match: 'any', conditions: [{ kind: 'nested', match: 'all', conditions: [middle] }, { kind: 'status', is_done: true }] })).toEqual(['home', 'done_work', 'repeating'])
  })

  test('an empty group matches every task', () => {
    expect(matching({ match: 'all', conditions: [{ kind: 'nested', match: 'any', conditions: [] }] })).toEqual(['work', 'home', 'done_work', 'repeating'])
  })
})

// ============================================================================
// Levels
// ============================================================================

describe('level conditions', () => {
  const project = make_task({ id: 'project' })
  const phase = make_task({ id: 'phase', parent_id: 'project' })
  const step = make_task({ id: 'step', parent_id: 'phase' })
  const done_step = make_task({ id: 'done_step', parent_id: 'phase', is_done: true })
  const loner = make_task({ id: 'loner' })
  const all_tasks = [project, phase, step, done_step, loner]

  function matching(when: LevelCondition, level = 1): string[] {
    const rule: TagRule = { match: 'all', conditions: [{ kind: 'level', when, level }] }
    return all_tasks.filter((task) => rule_matches(rule, task, all_tasks, chain_tag_ids_of(task, all_tasks), [])).map((task) => task.id)
  }

  test('a task is at level 1 at the top and one deeper for each task above it', () => {
    expect(all_tasks.map((task) => level_of(task, all_tasks))).toEqual([1, 2, 3, 3, 1])
  })

  test('top level finds the tasks with no parent', () => {
    expect(matching('top')).toEqual(['project', 'loner'])
  })

  test('a level finds the tasks on it, at or below it, or at or above it', () => {
    expect(matching('at', 2)).toEqual(['phase'])
    expect(matching('at', 3)).toEqual(['step', 'done_step'])
    expect(matching('at_least', 2)).toEqual(['phase', 'step', 'done_step'])
    expect(matching('at_most', 2)).toEqual(['project', 'phase', 'loner'])
  })

  test('leaves have no subtasks, done ones included, and branches have some', () => {
    expect(matching('leaf')).toEqual(['step', 'done_step', 'loner'])
    expect(matching('branch')).toEqual(['project', 'phase'])
  })
})

// ============================================================================
// Repeats and rule filter conditions
// ============================================================================

describe('repeats and rule filter conditions', () => {
  const routines = make_tag({ id: 'routines', group_id: 'views', rule: { match: 'all', conditions: [{ kind: 'repeats', when: 'yes' }] } })
  const weekly = make_tag({ id: 'weekly', group_id: 'views', rule: { match: 'all', conditions: [{ kind: 'filter', tag_id: 'routines', is_match: true }, { kind: 'repeats', when: 'every', count: null, unit: 'weeks' }] } })
  const loop_a = make_tag({ id: 'loop_a', group_id: 'views', rule: { match: 'all', conditions: [{ kind: 'filter', tag_id: 'loop_b', is_match: true }] } })
  const loop_b = make_tag({ id: 'loop_b', group_id: 'views', rule: { match: 'all', conditions: [{ kind: 'filter', tag_id: 'loop_a', is_match: true }] } })
  const tags = [routines, weekly, loop_a, loop_b]
  const all_tasks = [
    make_task({ id: 'gym', recurrence: 'FREQ=WEEKLY;BYDAY=MO' }),
    make_task({ id: 'meds', recurrence: 'FREQ=DAILY' }),
    make_task({ id: 'fortnightly', recurrence: 'INTERVAL=2;FREQ=WEEKLY' }),
    make_task({ id: 'once' })
  ]

  function matching(rule: TagRule): string[] {
    return all_tasks.filter((task) => rule_matches(rule, task, all_tasks, chain_tag_ids_of(task, all_tasks), tags)).map((task) => task.id)
  }

  test('the frequency is read from anywhere in the rule', () => {
    expect(frequency_of('INTERVAL=2;FREQ=weekly')).toBe('WEEKLY')
    expect(frequency_of('')).toBe('')
  })

  test('every with no number matches on the frequency, whatever the interval', () => {
    expect(matching({ match: 'all', conditions: [{ kind: 'repeats', when: 'every', count: null, unit: 'weeks' }] })).toEqual(['gym', 'fortnightly'])
    expect(matching({ match: 'all', conditions: [{ kind: 'repeats', when: 'every', count: null, unit: 'days' }] })).toEqual(['meds'])
  })

  test('a rule filter condition matches what the named filter matches', () => {
    expect(matching(weekly.rule!)).toEqual(['gym', 'fortnightly'])
    expect(matching({ match: 'all', conditions: [{ kind: 'filter', tag_id: 'routines', is_match: false }] })).toEqual(['once'])
  })

  test('a deleted filter matches nothing', () => {
    expect(matching({ match: 'all', conditions: [{ kind: 'filter', tag_id: 'gone', is_match: true }] })).toEqual([])
  })

  test('filters that name each other in a loop match nothing instead of recursing forever', () => {
    expect(matching(loop_a.rule!)).toEqual([])
  })

  test('a rule refers to a filter it names directly, through a group or through another filter', () => {
    expect(rule_refers_to(weekly.rule!, 'routines', tags)).toBe(true)
    expect(rule_refers_to({ match: 'any', conditions: [{ kind: 'nested', match: 'all', conditions: [{ kind: 'filter', tag_id: 'weekly', is_match: true }] }] }, 'routines', tags)).toBe(true)
    expect(rule_refers_to(routines.rule!, 'weekly', tags)).toBe(false)
    expect(rule_refers_to(loop_a.rule!, 'nothing', tags)).toBe(false)
  })
})
