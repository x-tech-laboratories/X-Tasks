import type { Settings, TaskGrouping } from '../shared/settings.ts'
import type { Tag, TagGroup, Task, View } from '../shared/tasks.ts'
import type { TaskGroup } from './dates.ts'
import { in_tree_order, path_names } from '@x-tech-laboratories/x-app/web/tree'
import { tag_path, with_icon, type TaskNode } from './views.ts'

// ============================================================================
// Grouping choices
// ============================================================================

// The groupings the task list offers: none, the date, and each filter group, with each deeper level of a nested group when its tags are given.
export function grouping_choices(tag_groups: TagGroup[], tags?: Tag[]): { value: TaskGrouping; label: string }[] {
  return [
    { value: 'none', label: 'Ungrouped' },
    { value: 'date', label: 'By date' },
    ...tag_groups.flatMap((group) => {
      const levels = tags ? tag_levels(group, tags) : 1
      return Array.from({ length: levels }, (_, index) => ({
        value: tag_grouping(group.id, index + 1),
        label: index === 0 ? `By ${group.name}` : `By ${group.name}, level ${index + 1}`
      }))
    })
  ]
}

// Names the grouping by a filter group's tags down to the given level, where level 1 is its top tags.
export function tag_grouping(group_id: string, level: number): TaskGrouping {
  return level > 1 ? `group:${group_id}:${level}` : `group:${group_id}`
}

// The filter group the list is grouped by, or null when it goes by date, by nothing, or by a group since removed.
export function grouping_tag_group(grouping: TaskGrouping, tag_groups: TagGroup[]): TagGroup | null {
  const group_id = parsed_tag_grouping(grouping)?.group_id
  return tag_groups.find((group) => group.id === group_id) ?? null
}

// How deep into a filter group's tags the grouping goes, 1 for its top tags only.
export function grouping_level(grouping: TaskGrouping): number {
  return parsed_tag_grouping(grouping)?.level ?? 1
}

// The grouping by the same filter group at its top level, as the header's group picker shows it.
export function grouping_without_level(grouping: TaskGrouping): TaskGrouping {
  const parsed = parsed_tag_grouping(grouping)
  return parsed ? tag_grouping(parsed.group_id, 1) : grouping
}

function parsed_tag_grouping(grouping: TaskGrouping): { group_id: string; level: number } | null {
  const match = /^group:(.+?)(?::(\d+))?$/.exec(grouping)
  if (!match) return null
  return { group_id: match[1]!, level: match[2] ? Math.max(1, Number(match[2])) : 1 }
}

// ============================================================================
// Groupings per view
// ============================================================================

// Names a view for its saved grouping, with a tag selection named by its tags in any order.
export function view_key(view: View): string {
  return view.kind === 'tag' ? `tag:${[...view.tag_ids].sort().join(',')}` : view.kind
}

// The view a saved grouping belongs to.
export function view_of_key(key: string): View {
  return key.startsWith('tag:') ? { kind: 'tag', tag_ids: key.slice(4).split(',') } : ({ kind: key } as View)
}

// The grouping saved for a view, or the default when it has none or every view shares one.
export function saved_grouping(settings: Settings, view: View): TaskGrouping {
  if (settings.grouping_memory === 'shared') return settings.task_grouping
  return settings.view_groupings[view_key(view)] ?? settings.task_grouping
}

// The saved groupings with this view's set to the one given, leaving it out when that matches the default.
export function with_view_grouping(settings: Settings, view: View, grouping: TaskGrouping): Record<string, TaskGrouping> {
  const { [view_key(view)]: _, ...others } = settings.view_groupings
  return grouping === settings.task_grouping ? others : { ...others, [view_key(view)]: grouping }
}

// ============================================================================
// Tag groups
// ============================================================================

// How many levels deep the group's tags nest, 1 when none sits under another.
export function tag_levels(tag_group: TagGroup, tags: Tag[]): number {
  const group_tags = tags.filter((tag) => tag.group_id === tag_group.id)
  return Math.max(1, ...group_tags.map((tag) => path_names(tag, tags, (each) => each.id).length))
}

// The tags that get a heading when grouping down to the level: every tag of the group no deeper than it, in sidebar order.
export function heading_tags(tag_group: TagGroup, tags: Tag[], level: number): Tag[] {
  return in_tree_order(tags.filter((tag) => tag.group_id === tag_group.id && path_names(tag, tags, (each) => each.id).length <= level))
}

// The headings a task's tags fall under: each deeper tag rolls up into its parent at the level.
export function heading_ids(task_tags: Tag[], tag_group: TagGroup, tags: Tag[], level: number): Set<string> {
  const group_tags = task_tags.filter((tag) => tag.group_id === tag_group.id)
  return new Set(group_tags.map((tag) => {
    const branch = path_names(tag, tags, (each) => each.id)
    return branch[Math.min(level, branch.length) - 1]!
  }))
}

// Puts each top task once under every heading its tags from the group fall under, in sidebar order, with tasks holding none of them last.
export function group_by_tag(nodes: TaskNode[], tag_group: TagGroup, tags: Tag[], tags_of: (task: Task) => Tag[], level = 1): TaskGroup[] {
  const groups = heading_tags(tag_group, tags, level).map((tag): TaskGroup => ({ key: tag.id, label: with_icon(tag, tag_path(tag, tags)), nodes: [], repeats: [], drop_day: null }))
  const untagged: TaskGroup = { key: 'none', label: `No ${tag_group.name}`, nodes: [], repeats: [], drop_day: null }

  for (const node of nodes) {
    const held_ids = heading_ids(tags_of(node.task), tag_group, tags, level)
    const held = groups.filter((group) => held_ids.has(group.key))
    for (const group of held.length > 0 ? held : [untagged]) group.nodes.push(node)
  }

  return [...groups, untagged].filter((group) => group.nodes.length > 0)
}
