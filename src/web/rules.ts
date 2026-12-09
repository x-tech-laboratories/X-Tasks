import { links_of, task_and_ancestors, type LevelCondition, type RuleCondition, type Tag, type TagGroup, type TagHolder, type TagRule, type Task } from '../shared/tasks.ts'
import { days_between, is_overdue, parse_local } from '@x-tech-laboratories/x-app/dates'
import { children_of, subtree_ids } from '@x-tech-laboratories/x-app/web/tree'

// ============================================================================
// Conditions
// ============================================================================

export type ConditionKind = RuleCondition['kind']

export const CONDITION_CHOICES: { kind: ConditionKind; label: string }[] = [
  { kind: 'status', label: 'Status' },
  { kind: 'tag', label: 'Tag' },
  { kind: 'group', label: 'Filter group' },
  { kind: 'due', label: 'Due date' },
  { kind: 'start', label: 'Start date' },
  { kind: 'completed_within', label: 'Completed in the last' },
  { kind: 'recurring', label: 'Repeats' },
  { kind: 'subtask', label: 'Nesting' },
  { kind: 'level', label: 'Level' },
  { kind: 'open_subtasks', label: 'Open subtasks' },
  { kind: 'tagged', label: 'Tags' },
  { kind: 'title', label: 'Title contains' },
  { kind: 'link', label: 'Relationship' },
  { kind: 'nested', label: 'Condition group' }
]

export const TAG_HOLDER_CHOICES: { value: TagHolder; label: string }[] = [
  { value: 'task_or_above', label: 'on the task or one above it' },
  { value: 'task', label: 'on the task itself' },
  { value: 'above', label: 'on a task above it' }
]

// The condition a row starts as when its kind is picked; a tag or group condition starts on the first plain one.
export function default_condition(kind: ConditionKind, tags: Tag[], groups: TagGroup[]): RuleCondition {
  switch (kind) {
    case 'status': return { kind, is_done: true }
    case 'tag': return { kind, tag_id: tags.find((tag) => !tag.rule)?.id ?? '', has_tag: true }
    case 'group': return { kind, group_id: groups.find((group) => !group.is_rule)?.id ?? '', has_tag: false }
    case 'due': return { kind, when: 'overdue', days: 7 }
    case 'start': return { kind, when: 'started' }
    case 'completed_within': return { kind, days: 7 }
    case 'recurring': return { kind, is_recurring: true }
    case 'subtask': return { kind, is_subtask: false }
    case 'level': return { kind, when: 'top', level: 1 }
    case 'open_subtasks': return { kind, has_open: false }
    case 'tagged': return { kind, is_tagged: false }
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

export function condition_holds(condition: RuleCondition, task: Task, all_tasks: Task[], chain_tag_ids: Set<string>, tags: Tag[], now: Date): boolean {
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
    case 'due': {
      if (condition.when === 'none') return task.due_at === null
      if (task.due_at === null) return false
      if (condition.when === 'overdue') return is_overdue(task.due_at, now)
      const day_offset = days_between(now, parse_local(task.due_at))
      if (condition.when === 'today') return day_offset === 0
      if (condition.when === 'within_days') return day_offset >= 0 && day_offset <= condition.days
      return true
    }
    case 'start': {
      if (condition.when === 'none') return task.start_at === null
      if (condition.when === 'passed_or_none') return task.start_at === null || parse_local(task.start_at) <= now
      const has_started = task.start_at !== null && parse_local(task.start_at) <= now
      return condition.when === 'started' ? has_started : !has_started
    }
    case 'completed_within':
      return task.is_done && task.done_at !== null && days_between(new Date(task.done_at), now) < condition.days
    case 'recurring': return (task.recurrence !== '') === condition.is_recurring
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
    case 'nested': return rule_matches(condition, task, all_tasks, chain_tag_ids, tags, now)
  }
}

export function rule_matches(rule: TagRule, task: Task, all_tasks: Task[], chain_tag_ids: Set<string>, tags: Tag[], now = new Date()): boolean {
  const holds = (condition: RuleCondition) => condition_holds(condition, task, all_tasks, chain_tag_ids, tags, now)
  return rule.match === 'all' ? rule.conditions.every(holds) : rule.conditions.length === 0 || rule.conditions.some(holds)
}
