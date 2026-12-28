import { links_of, task_and_ancestors, type CalendarUnit, type DateCondition, type DateTest, type LevelCondition, type RepeatFrequency, type RepeatsCondition, type RuleCondition, type RuleDateField, type Tag, type TagGroup, type TagHolder, type TagRule, type Task } from '../shared/tasks.ts'
import { add_months, days_between, is_overdue, parse_local } from '@x-tech-laboratories/x-app/dates'
import { children_of, subtree_ids } from '@x-tech-laboratories/x-app/web/tree'

// ============================================================================
// Conditions
// ============================================================================

export type TagCondition = Extract<RuleCondition, { kind: 'tag' | 'group' | 'tagged' }>
export type LevelRowCondition = Extract<RuleCondition, { kind: 'level' | 'subtask' | 'open_subtasks' }>

// The kinds a row offers: tag stands for every condition on tags, and level for every one on a task's place in the tree.
export type OfferedKind = Exclude<RuleCondition['kind'], 'group' | 'tagged' | 'subtask' | 'open_subtasks'>

export const CONDITION_CHOICES: { kind: OfferedKind; label: string }[] = [
  { kind: 'status', label: 'Status' },
  { kind: 'tag', label: 'Tag' },
  { kind: 'date', label: 'Date' },
  { kind: 'repeats', label: 'Repeats' },
  { kind: 'level', label: 'Level' },
  { kind: 'title', label: 'Title contains' },
  { kind: 'link', label: 'Relationship' },
  { kind: 'filter', label: 'Rule filter' },
  { kind: 'nested', label: 'Condition group' }
]

export function offered_kind(kind: RuleCondition['kind']): OfferedKind {
  switch (kind) {
    case 'group':
    case 'tagged': return 'tag'
    case 'subtask':
    case 'open_subtasks': return 'level'
    default: return kind
  }
}

export const TAG_HOLDER_CHOICES: { value: TagHolder; label: string }[] = [
  { value: 'task_or_above', label: 'on the task or one above it' },
  { value: 'task', label: 'on the task itself' },
  { value: 'above', label: 'on a task above it' }
]

export const TAG_CHOICES: { kind: TagCondition['kind']; label: string }[] = [
  { kind: 'tagged', label: 'any tag' },
  { kind: 'group', label: 'any tag from a filter group' },
  { kind: 'tag', label: 'one tag' }
]

// A tag or group condition starts on the first plain one.
function tag_condition(kind: TagCondition['kind'], has_tag: boolean, held_by: TagHolder | undefined, tags: Tag[], groups: TagGroup[]): TagCondition {
  const holder = held_by === undefined ? {} : { held_by }
  switch (kind) {
    case 'tagged': return { kind, is_tagged: has_tag, ...holder }
    case 'group': return { kind, group_id: groups.find((group) => !group.is_rule)?.id ?? '', has_tag, ...holder }
    case 'tag': return { kind, tag_id: tags.find((tag) => !tag.rule)?.id ?? '', has_tag, ...holder }
  }
}

export function has_tag_of(condition: TagCondition): boolean {
  return condition.kind === 'tagged' ? condition.is_tagged : condition.has_tag
}

export function with_has_tag(condition: TagCondition, has_tag: boolean): TagCondition {
  return condition.kind === 'tagged' ? { ...condition, is_tagged: has_tag } : { ...condition, has_tag }
}

// The condition on any tag, a group's tags or one tag, still asking whether it is there and in the same place.
export function with_tag_kind(condition: TagCondition, kind: TagCondition['kind'], tags: Tag[], groups: TagGroup[]): TagCondition {
  return tag_condition(kind, has_tag_of(condition), condition.held_by, tags, groups)
}

export type LevelTest = 'top' | 'subtask' | 'at' | 'at_least' | 'at_most' | 'branch' | 'leaf' | 'open_subtasks' | 'no_open_subtasks'

export const LEVEL_CHOICES: { value: LevelTest; label: string }[] = [
  { value: 'top', label: 'is top level' },
  { value: 'subtask', label: 'is a subtask' },
  { value: 'at', label: 'is at level' },
  { value: 'at_least', label: 'is at level or deeper' },
  { value: 'at_most', label: 'is at level or higher' },
  { value: 'branch', label: 'has subtasks' },
  { value: 'leaf', label: 'has no subtasks' },
  { value: 'open_subtasks', label: 'has open subtasks' },
  { value: 'no_open_subtasks', label: 'has no open subtasks' }
]

export function level_test_of(condition: LevelRowCondition): LevelTest {
  switch (condition.kind) {
    case 'level': return condition.when
    case 'subtask': return condition.is_subtask ? 'subtask' : 'top'
    case 'open_subtasks': return condition.has_open ? 'open_subtasks' : 'no_open_subtasks'
  }
}

// The condition for another test, keeping the level typed while the stored kind has one.
export function with_level_test(condition: LevelRowCondition, test: LevelTest): LevelRowCondition {
  switch (test) {
    case 'subtask': return { kind: 'subtask', is_subtask: true }
    case 'open_subtasks': return { kind: 'open_subtasks', has_open: true }
    case 'no_open_subtasks': return { kind: 'open_subtasks', has_open: false }
    default: return { kind: 'level', when: test, level: condition.kind === 'level' ? condition.level : 1 }
  }
}

export const DATE_FIELD_CHOICES: { value: RuleDateField; label: string }[] = [
  { value: 'due', label: 'Due' },
  { value: 'start', label: 'Start' },
  { value: 'completed', label: 'Completed' }
]

const DATE_TEST_CHOICES: { value: DateTest; label: string }[] = [
  { value: 'passed', label: 'has passed' },
  { value: 'not_passed', label: 'has not passed' },
  { value: 'today', label: 'is today' },
  { value: 'within_next', label: 'is within the next' },
  { value: 'within_past', label: 'is within the past' },
  { value: 'set', label: 'is set' },
  { value: 'not_set', label: 'is not set' }
]

// Whether a task was completed at all is its status, so a completed date is only tested for when it was.
const COMPLETED_TESTS: DateTest[] = ['today', 'within_past']

export function date_test_choices(field: RuleDateField): { value: DateTest; label: string }[] {
  return field === 'completed' ? DATE_TEST_CHOICES.filter((choice) => COMPLETED_TESTS.includes(choice.value)) : DATE_TEST_CHOICES
}

// The condition on another date, its test changed when the completed date does not have it.
export function with_date_field(condition: DateCondition, field: RuleDateField): DateCondition {
  const has_test = field !== 'completed' || COMPLETED_TESTS.includes(condition.when)
  return { ...condition, field, when: has_test ? condition.when : 'within_past' }
}

// The condition a row starts as when its kind is picked.
export function default_condition(kind: OfferedKind, tags: Tag[], groups: TagGroup[], rule_filters: Tag[] = tags.filter((tag) => tag.rule)): RuleCondition {
  switch (kind) {
    case 'status': return { kind, is_done: true }
    case 'tag': return tag_condition(kind, true, undefined, tags, groups)
    case 'date': return { kind, field: 'due', when: 'passed', count: 7, unit: 'days' }
    case 'repeats': return { kind, when: 'yes' }
    case 'filter': return { kind, tag_id: rule_filters[0]?.id ?? '', is_match: true }
    case 'level': return { kind, when: 'top', level: 1 }
    case 'title': return { kind, text: '' }
    case 'link': return { kind, relationship_id: '', direction: 'either', target: 'any', task_id: '', has_link: true }
    case 'nested': return { kind, match: 'any', conditions: [] }
  }
}

// ============================================================================
// Matching
// ============================================================================

// The tags a condition reads; by default the task's own and those of the tasks above it, as tag filters do.
function held_tag_ids(held_by: TagHolder | undefined, task: Task, all_tasks: Task[], chain_tag_ids: Set<string>): Set<string> {
  if (held_by === 'task') return new Set(task.tag_ids)
  if (held_by === 'above') return new Set(task_and_ancestors(task, all_tasks).slice(1).flatMap((each) => each.tag_ids))
  return chain_tag_ids
}

// A task's level is how many tasks its chain holds, itself included, so a top-level task is at level 1.
export function level_of(task: Task, all_tasks: Task[]): number {
  return task_and_ancestors(task, all_tasks).length
}

function level_holds(when: LevelCondition, level: number, task: Task, all_tasks: Task[]): boolean {
  switch (when) {
    case 'top': return task.parent_id === null
    case 'at': return level_of(task, all_tasks) === level
    case 'at_least': return level_of(task, all_tasks) >= level
    case 'at_most': return level_of(task, all_tasks) <= level
    case 'leaf': return children_of(task.id, all_tasks).length === 0
    case 'branch': return children_of(task.id, all_tasks).length > 0
  }
}

// The date a condition reads, or null when the task has none; only a done task has a completed date.
function date_of(field: RuleDateField, task: Task): string | null {
  switch (field) {
    case 'due': return task.due_at
    case 'start': return task.start_at
    case 'completed': return task.is_done ? task.done_at : null
  }
}

// A due date without a time passes when its day ends, and a start date without one when its day begins.
function has_passed(field: RuleDateField, local_date: string, now: Date): boolean {
  return field === 'due' ? is_overdue(local_date, now) : parse_local(local_date) <= now
}

// How many days from today the day so many units away is, a negative count being in the past.
function days_away(count: number, unit: CalendarUnit, now: Date): number {
  switch (unit) {
    case 'days': return count
    case 'weeks': return count * 7
    case 'months': return days_between(now, add_months(now, count))
    case 'years': return days_between(now, add_months(now, count * 12))
  }
}

function date_holds({ field, when, count, unit }: DateCondition, task: Task, now: Date): boolean {
  const date = date_of(field, task)
  if (date === null) return when === 'not_set'

  // A completion is a moment in time, while the dates a task plans are local ones.
  const day_offset = days_between(now, field === 'completed' ? new Date(date) : parse_local(date))
  switch (when) {
    case 'passed': return has_passed(field, date, now)
    case 'not_passed': return !has_passed(field, date, now)
    case 'today': return day_offset === 0
    case 'within_next': return day_offset >= 0 && day_offset <= days_away(count, unit, now)
    // A completion set to a later day still counts as past, since its task is done.
    case 'within_past': return day_offset > days_away(-count, unit, now) && (day_offset <= 0 || field === 'completed')
    case 'set': return true
    case 'not_set': return false
  }
}

// The FREQ part of a recurrence rule, or empty when the task does not repeat.
export function frequency_of(recurrence: string): string {
  return /(?:^|;)FREQ=([A-Z]+)/i.exec(recurrence)?.[1]?.toUpperCase() ?? ''
}

// The INTERVAL part of a recurrence rule, which is 1 when the rule leaves it out.
function interval_of(recurrence: string): number {
  return Number(/(?:^|;)INTERVAL=(\d+)/i.exec(recurrence)?.[1] ?? 1)
}

const UNIT_FREQUENCIES: Record<CalendarUnit, RepeatFrequency> = { days: 'DAILY', weeks: 'WEEKLY', months: 'MONTHLY', years: 'YEARLY' }

function repeat_holds(condition: RepeatsCondition, recurrence: string): boolean {
  switch (condition.when) {
    case 'yes': return recurrence !== ''
    case 'no': return recurrence === ''
    case 'every':
      return frequency_of(recurrence) === UNIT_FREQUENCIES[condition.unit] && (condition.count === null || interval_of(recurrence) === condition.count)
  }
}

// Whether a rule names the rule filter, directly or through the rule filters it names; such a filter is left out of its choices.
export function rule_refers_to(rule: TagRule, tag_id: string, tags: Tag[], seen = new Set<string>()): boolean {
  return rule.conditions.some((condition) => {
    if (condition.kind === 'nested') return rule_refers_to(condition, tag_id, tags, seen)
    if (condition.kind !== 'filter') return false
    if (condition.tag_id === tag_id) return true
    if (seen.has(condition.tag_id)) return false
    seen.add(condition.tag_id)
    const named = tags.find((tag) => tag.id === condition.tag_id)?.rule
    return named ? rule_refers_to(named, tag_id, tags, seen) : false
  })
}

// visiting holds the rule filters being matched further up, so filters that name each other in a loop match nothing rather than recurse forever.
export function condition_holds(condition: RuleCondition, task: Task, all_tasks: Task[], chain_tag_ids: Set<string>, tags: Tag[], now: Date, visiting: Set<string> = new Set()): boolean {
  switch (condition.kind) {
    case 'status': return task.is_done === condition.is_done
    case 'tag': {
      const held_ids = held_tag_ids(condition.held_by, task, all_tasks, chain_tag_ids)
      const has_tag = [...subtree_ids(condition.tag_id, tags)].some((id) => held_ids.has(id))
      return has_tag === condition.has_tag
    }
    case 'group': {
      const held_ids = held_tag_ids(condition.held_by, task, all_tasks, chain_tag_ids)
      const has_tag = tags.some((tag) => tag.group_id === condition.group_id && held_ids.has(tag.id))
      return has_tag === condition.has_tag
    }
    case 'date': return date_holds(condition, task, now)
    case 'repeats': return repeat_holds(condition, task.recurrence)
    case 'filter': {
      const rule = tags.find((tag) => tag.id === condition.tag_id)?.rule
      if (!rule || visiting.has(condition.tag_id)) return false
      const is_match = rule_matches(rule, task, all_tasks, chain_tag_ids, tags, now, new Set([...visiting, condition.tag_id]))
      return is_match === condition.is_match
    }
    case 'subtask': return (task.parent_id !== null) === condition.is_subtask
    case 'level': return level_holds(condition.when, condition.level, task, all_tasks)
    case 'open_subtasks': return all_tasks.some((each) => each.parent_id === task.id && !each.is_done) === condition.has_open
    case 'tagged': return (held_tag_ids(condition.held_by, task, all_tasks, chain_tag_ids).size > 0) === condition.is_tagged
    case 'title': return task.title.toLowerCase().includes(condition.text.trim().toLowerCase())
    case 'link': {
      const has_link = links_of(task, all_tasks).some(
        (link) =>
          (condition.relationship_id === '' || link.relationship_id === condition.relationship_id) &&
          (condition.direction === 'either' || link.is_inverse === (condition.direction === 'inverse')) &&
          (condition.target === 'any' || (condition.target === 'open' ? !link.other.is_done : link.other.id === condition.task_id))
      )
      return has_link === condition.has_link
    }
    case 'nested': return rule_matches(condition, task, all_tasks, chain_tag_ids, tags, now, visiting)
  }
}

export function rule_matches(rule: TagRule, task: Task, all_tasks: Task[], chain_tag_ids: Set<string>, tags: Tag[], now = new Date(), visiting: Set<string> = new Set()): boolean {
  const holds = (condition: RuleCondition) => condition_holds(condition, task, all_tasks, chain_tag_ids, tags, now, visiting)
  return rule.match === 'all' ? rule.conditions.every(holds) : rule.conditions.length === 0 || rule.conditions.some(holds)
}
