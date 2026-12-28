import { describe, expect, test } from 'vitest'

import type { CalendarUnit, RepeatsCondition } from '../src/shared/tasks.ts'
import { default_condition, rule_matches } from '../src/web/rules.ts'
import { make_task } from './fixtures.ts'

// ============================================================================
// Helpers
// ============================================================================

function matching(condition: RepeatsCondition, recurrences: string[]): string[] {
  return recurrences.filter((recurrence) => {
    const task = make_task({ id: 'task', recurrence })
    return rule_matches({ match: 'all', conditions: [condition] }, task, [task], new Set(), [])
  })
}

const every = (count: number | null, unit: CalendarUnit): RepeatsCondition => ({ kind: 'repeats', when: 'every', count, unit })

// ============================================================================
// Matching
// ============================================================================

describe('the repeats condition', () => {
  test('a new one matches every repeating task', () => {
    expect(default_condition('repeats', [], [])).toEqual({ kind: 'repeats', when: 'yes' })
  })

  test('yes and no tell repeating tasks from the others', () => {
    expect(matching({ kind: 'repeats', when: 'yes' }, ['', 'FREQ=DAILY', 'FREQ=HOURLY'])).toEqual(['FREQ=DAILY', 'FREQ=HOURLY'])
    expect(matching({ kind: 'repeats', when: 'no' }, ['', 'FREQ=DAILY', 'FREQ=HOURLY'])).toEqual([''])
  })

  const frequencies: [CalendarUnit, string][] = [['days', 'DAILY'], ['weeks', 'WEEKLY'], ['months', 'MONTHLY'], ['years', 'YEARLY']]

  test.each(frequencies)('every so many %s compares the interval, 1 when the rule has none', (unit, frequency) => {
    const missing = `FREQ=${frequency}`
    const one = `FREQ=${frequency};INTERVAL=1`
    const two = `INTERVAL=2;FREQ=${frequency}`
    const others = frequencies.filter(([other_unit]) => other_unit !== unit).flatMap(([, other]) => [`FREQ=${other}`, `FREQ=${other};INTERVAL=2`])
    const recurrences = ['', missing, one, two, ...others]

    expect(matching(every(null, unit), recurrences)).toEqual([missing, one, two])
    expect(matching(every(1, unit), recurrences)).toEqual([missing, one])
    expect(matching(every(2, unit), recurrences)).toEqual([two])
  })

  test('the rule is read as written, whatever else it holds', () => {
    expect(matching(every(2, 'weeks'), ['FREQ=DAILY;INTERVAL=14', 'FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,TH', 'FREQ=WEEKLY;INTERVAL=20'])).toEqual(['FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,TH'])
  })
})
