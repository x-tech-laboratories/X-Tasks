import { describe, expect, test } from 'vitest'

import type { CalendarUnit, DateCondition, DateTest, RuleDateField, Task } from '../src/shared/tasks.ts'
import { date_test_choices, default_condition, rule_matches, with_date_field } from '../src/web/rules.ts'
import { make_task } from './fixtures.ts'

// ============================================================================
// Helpers
// ============================================================================

const NOON = new Date(2026, 5, 10, 12, 0)

function date_condition(field: RuleDateField, when: DateTest, count = 1, unit: CalendarUnit = 'days'): DateCondition {
  return { kind: 'date', field, when, count, unit }
}

function holds(condition: DateCondition, task: Task, now = NOON): boolean {
  return rule_matches({ match: 'all', conditions: [condition] }, task, [task], new Set(), [], now)
}

// A task with the date set, done at that local time when it is the completed one.
function task_on(field: RuleDateField, date: string | null): Task {
  if (field === 'due') return make_task({ id: 'task', due_at: date })
  if (field === 'start') return make_task({ id: 'task', start_at: date })
  return make_task({ id: 'task', is_done: date !== null, done_at: date === null ? null : new Date(date.includes('T') ? date : `${date}T12:00`).toISOString() })
}

function dates_held(condition: DateCondition, dates: (string | null)[], now = NOON): (string | null)[] {
  return dates.filter((date) => holds(condition, task_on(condition.field, date), now))
}

// ============================================================================
// Tests without a length
// ============================================================================

describe('date tests without a length', () => {
  const dates = ['2026-06-09', '2026-06-10', '2026-06-10T11:59', '2026-06-10T12:00', '2026-06-10T12:01', '2026-06-11', null]

  test('a due date passes at its time, or without one when its day ends', () => {
    expect(dates_held(date_condition('due', 'passed'), dates)).toEqual(['2026-06-09', '2026-06-10T11:59'])
    expect(dates_held(date_condition('due', 'not_passed'), dates)).toEqual(['2026-06-10', '2026-06-10T12:00', '2026-06-10T12:01', '2026-06-11'])
  })

  test('a start date passes at its time, or without one when its day begins', () => {
    expect(dates_held(date_condition('start', 'passed'), dates)).toEqual(['2026-06-09', '2026-06-10', '2026-06-10T11:59', '2026-06-10T12:00'])
    expect(dates_held(date_condition('start', 'not_passed'), dates)).toEqual(['2026-06-10T12:01', '2026-06-11'])
  })

  test.each(['due', 'start'] as const)('a %s date is set or not set', (field) => {
    expect(dates_held(date_condition(field, 'set'), dates)).toEqual(dates.slice(0, -1))
    expect(dates_held(date_condition(field, 'not_set'), dates)).toEqual([null])
  })

  test.each(['due', 'start', 'completed'] as const)('a %s date is today at any time of the day', (field) => {
    const around_today = ['2026-06-09T23:59', '2026-06-10T00:00', '2026-06-10T23:59', '2026-06-11T00:00', null]
    expect(dates_held(date_condition(field, 'today'), around_today)).toEqual(['2026-06-10T00:00', '2026-06-10T23:59'])
  })

  test('a task that is not done has no completed date, though it was ticked before', () => {
    const ticked_routine = make_task({ id: 'routine', is_done: false, done_at: NOON.toISOString() })
    expect(holds(date_condition('completed', 'today'), ticked_routine)).toBe(false)
    expect(holds(date_condition('completed', 'within_past', 1, 'years'), ticked_routine)).toBe(false)
  })
})

// ============================================================================
// Within so many units
// ============================================================================

describe('within the next', () => {
  const last_days: [number, CalendarUnit, string, string][] = [
    [7, 'days', '2026-06-17', '2026-06-18'],
    [12, 'weeks', '2026-09-02', '2026-09-03'],
    [4, 'months', '2026-10-10', '2026-10-11'],
    [5, 'years', '2031-06-10', '2031-06-11']
  ]

  describe.each(['due', 'start'] as const)('of a %s date', (field) => {
    test.each(last_days)('%i %s runs from today to the day that far away', (count, unit, last_day, day_after) => {
      const dates = ['2026-06-09T23:59', '2026-06-10', '2026-06-10T00:00', last_day, `${last_day}T23:59`, day_after, null]
      expect(dates_held(date_condition(field, 'within_next', count, unit), dates)).toEqual(['2026-06-10', '2026-06-10T00:00', last_day, `${last_day}T23:59`])
    })
  })
})

describe('within the past', () => {
  const first_days: [number, CalendarUnit, string, string][] = [
    [7, 'days', '2026-06-04', '2026-06-03'],
    [12, 'weeks', '2026-03-19', '2026-03-18'],
    [4, 'months', '2026-02-11', '2026-02-10'],
    [5, 'years', '2021-06-11', '2021-06-10']
  ]

  describe.each(['due', 'start', 'completed'] as const)('of a %s date', (field) => {
    test.each(first_days)('%i %s runs from the day after the one that far back up to today', (count, unit, first_day, day_before) => {
      const dates = [`${day_before}T23:59`, `${first_day}T00:00`, '2026-06-10T23:59', null]
      expect(dates_held(date_condition(field, 'within_past', count, unit), dates)).toEqual([`${first_day}T00:00`, '2026-06-10T23:59'])
    })
  })

  test('a planned date after today is not past, while a completion set to a later day is', () => {
    expect(holds(date_condition('due', 'within_past', 7), task_on('due', '2026-06-11'))).toBe(false)
    expect(holds(date_condition('start', 'within_past', 7), task_on('start', '2026-06-11'))).toBe(false)
    expect(holds(date_condition('completed', 'within_past', 7), task_on('completed', '2026-06-11'))).toBe(true)
  })
})

describe('months and years at a month end', () => {
  test.each<[string, number, CalendarUnit, string, string]>([
    ['2026-12-31', 2, 'months', '2027-02-28', '2027-03-01'],
    ['2027-12-31', 2, 'months', '2028-02-29', '2028-03-01'],
    ['2026-03-31', 1, 'months', '2026-04-30', '2026-05-01'],
    ['2028-02-29', 1, 'years', '2029-02-28', '2029-03-01'],
    ['2028-02-29', 4, 'years', '2032-02-29', '2032-03-01']
  ])('from %s the next %i %s ends on %s', (today, count, unit, last_day, day_after) => {
    const now = new Date(`${today}T12:00`)
    expect(dates_held(date_condition('due', 'within_next', count, unit), [last_day, day_after], now)).toEqual([last_day])
  })

  test.each<[string, number, CalendarUnit, string, string]>([
    ['2026-03-31', 1, 'months', '2026-03-01', '2026-02-28'],
    ['2028-03-31', 1, 'months', '2028-03-01', '2028-02-29'],
    ['2026-12-31', 1, 'months', '2026-12-01', '2026-11-30'],
    ['2028-02-29', 1, 'years', '2027-03-01', '2027-02-28']
  ])('from %s the past %i %s begins on %s', (today, count, unit, first_day, day_before) => {
    const now = new Date(`${today}T12:00`)
    expect(dates_held(date_condition('completed', 'within_past', count, unit), [day_before, first_day], now)).toEqual([first_day])
  })
})

// ============================================================================
// Choices
// ============================================================================

describe('date choices', () => {
  const all_tests: DateTest[] = ['passed', 'not_passed', 'today', 'within_next', 'within_past', 'set', 'not_set']

  test('a new date condition is a due date that has passed', () => {
    expect(default_condition('date', [], [])).toEqual({ kind: 'date', field: 'due', when: 'passed', count: 7, unit: 'days' })
  })

  test('due and start share every test and completed has two of them', () => {
    expect(date_test_choices('due').map((choice) => choice.value)).toEqual(all_tests)
    expect(date_test_choices('start').map((choice) => choice.value)).toEqual(all_tests)
    expect(date_test_choices('completed').map((choice) => choice.value)).toEqual(['today', 'within_past'])
  })

  test.each(all_tests)('switching the date keeps %s where the new date has it', (when) => {
    const condition = date_condition('due', when, 3, 'months')
    expect(with_date_field(condition, 'start')).toEqual({ ...condition, field: 'start' })
    expect(with_date_field(condition, 'completed')).toEqual({ ...condition, field: 'completed', when: when === 'today' ? 'today' : 'within_past' })
  })
})
