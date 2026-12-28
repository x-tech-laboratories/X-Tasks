import type { DateCondition, RepeatFrequency, RuleCondition, TagRule } from './tasks.ts'

// ============================================================================
// Rules as they were saved
// ============================================================================

// The shapes a saved rule can still hold: a kind for each date, and one each for whether and how often a task repeats.
type OlderCondition =
  | { kind: 'due'; when: 'overdue' | 'today' | 'within_days' | 'any' | 'none'; days: number }
  | { kind: 'start'; when: 'started' | 'not_started' | 'passed_or_none' | 'none' }
  | { kind: 'completed_within'; days: number }
  | { kind: 'recurring'; is_recurring: boolean }
  | { kind: 'frequency'; freq: RepeatFrequency }

export type SavedCondition = Exclude<RuleCondition, { kind: 'nested' }> | OlderCondition | ({ kind: 'nested' } & SavedRule)

export interface SavedRule {
  match: TagRule['match']
  conditions: SavedCondition[]
}

const DUE_TESTS = { overdue: 'passed', today: 'today', within_days: 'within_next', any: 'set', none: 'not_set' } as const

const FREQUENCY_UNITS = { DAILY: 'days', WEEKLY: 'weeks', MONTHLY: 'months', YEARLY: 'years' } as const

function date_condition(field: DateCondition['field'], when: DateCondition['when'], count = 7): DateCondition {
  return { kind: 'date', field, when, count, unit: 'days' }
}

// A start test that also held without a start date is a group of its two halves, either of which may hold.
function start_condition(when: (OlderCondition & { kind: 'start' })['when']): RuleCondition {
  const not_set = date_condition('start', 'not_set')
  switch (when) {
    case 'started': return date_condition('start', 'passed')
    case 'passed_or_none': return { kind: 'nested', match: 'any', conditions: [date_condition('start', 'passed'), not_set] }
    case 'none': return not_set
    default: return { kind: 'nested', match: 'any', conditions: [date_condition('start', 'not_passed'), not_set] }
  }
}

function condition_from(saved: SavedCondition): RuleCondition {
  switch (saved.kind) {
    case 'due': return date_condition('due', DUE_TESTS[saved.when], saved.days)
    case 'start': return start_condition(saved.when)
    case 'completed_within': return date_condition('completed', 'within_past', saved.days)
    case 'recurring': return { kind: 'repeats', when: saved.is_recurring ? 'yes' : 'no' }
    case 'frequency': return { kind: 'repeats', when: 'every', count: null, unit: FREQUENCY_UNITS[saved.freq] }
    case 'nested': return { kind: 'nested', ...rule_from(saved) }
    default: return saved
  }
}

// A saved rule as the app uses it, with every older condition at any depth read as today's; a damaged one keeps the conditions that can be read.
export function rule_from(saved: SavedRule): TagRule {
  const conditions = Array.isArray(saved.conditions) ? saved.conditions.filter((condition) => condition !== null && typeof condition === 'object') : []
  return { match: saved.match === 'all' ? 'all' : 'any', conditions: conditions.map(condition_from) }
}

// The rule in a tag's stored text, or null for a plain tag.
export function stored_rule(text: string | null): TagRule | null {
  const saved = text === null ? null : (JSON.parse(text) as SavedRule | null)
  return saved === null ? null : rule_from(saved)
}
