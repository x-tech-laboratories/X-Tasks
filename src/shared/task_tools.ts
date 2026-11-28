import { z } from 'zod'

import type { MethodSpec } from '@x-tech-laboratories/x-app/api_spec'
import { define_feature } from '@x-tech-laboratories/x-app/app/define'
import { format_local } from '@x-tech-laboratories/x-app/dates'
import type { SqlDatabase } from '@x-tech-laboratories/x-app/sql'
import { can_drop, children_of, move_for_drop } from '@x-tech-laboratories/x-app/web/tree'

import { next_schedule, recurrence_anchor } from './schedule.ts'
import {
  add_tag, add_tag_group, add_task, link_tasks, list_tag_groups, list_tags, list_tasks, list_time_entries, move_task, remove_tag, remove_tag_group, remove_task, set_task_done,
  set_task_estimate, set_task_my_day, set_task_notes, set_task_reminders, set_task_schedule, set_task_title, start_timer, stop_timer, tag_task, task_settings, unlink_tasks, untag_task,
  update_tag, update_tag_group
} from './task_database.ts'
import { task_item_api, task_item_methods } from './task_items.ts'
import { can_link, links_of, type Tag, type TagGroup, type Task } from './tasks.ts'
import { entry_seconds, running_entries, task_entries, total_seconds } from './time_tracking.ts'

// ============================================================================
// Task helpers
// ============================================================================

const estimate_minutes = z.number().int().positive().nullable().describe('How long the task should take, in minutes; null clears it')

const reminders = z
  .array(z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, 'use YYYY-MM-DDTHH:MM'))
  .describe("Local times as YYYY-MM-DDTHH:MM to be reminded of the task at, apart from its dates; they move with a repeat, and an empty list clears them")

const TASK_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/

const task_date = z
  .string()
  .regex(TASK_DATE_PATTERN, 'use YYYY-MM-DD or YYYY-MM-DDTHH:MM')
  .nullable()
  .describe('A local date as YYYY-MM-DD, or a local time as YYYY-MM-DDTHH:MM; null clears it')

function find_task(database: SqlDatabase, task_id: string): Task {
  const task = list_tasks(database).find((each) => each.id === task_id)
  if (!task) throw new Error(`no task with id ${task_id}`)
  return task
}

// A plain tag can be given by hand; a rule tag applies itself and cannot.
function check_plain_tag(database: SqlDatabase, tag_id: string): void {
  const tag = list_tags(database).find((each) => each.id === tag_id)
  if (!tag) throw new Error(`no tag with id ${tag_id}`)
  if (tag.rule) throw new Error(`tag ${tag.name} is a rule tag, which applies itself`)
}

function find_tag_group(database: SqlDatabase, group_id: string): TagGroup {
  const group = list_tag_groups(database).find((each) => each.id === group_id)
  if (!group) throw new Error(`no tag group with id ${group_id}`)
  return group
}

function find_tag(database: SqlDatabase, tag_id: string): Tag {
  const tag = list_tags(database).find((each) => each.id === tag_id)
  if (!tag) throw new Error(`no tag with id ${tag_id}`)
  return tag
}

function describe_tag(tag: Tag): object {
  const { id, name, group_id, parent_id, rule, color, icon } = tag
  return { id, name, group_id, parent_id, is_rule_tag: rule !== null, color, icon }
}

const tag_color = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, 'use #rrggbb')
  .nullable()
  .describe('A colour as #rrggbb; null clears it')

const tag_icon = z.string().nullable().describe('An icon name; null clears it')

// Each task with its tags and links named, so a client need not look the ids up.
function describe_tasks(database: SqlDatabase, tasks: Task[]): object[] {
  const tags = list_tags(database)
  const groups = list_tag_groups(database)
  const all_tasks = list_tasks(database)
  const relationships = task_settings(database).task_relationships
  const entries = list_time_entries(database)
  const now = new Date()
  return tasks.map((task) => ({
    ...task,
    tag_ids: undefined,
    tags: task.tag_ids.map((tag_id) => {
      const tag = tags.find((each) => each.id === tag_id)
      return { id: tag_id, name: tag?.name, group: groups.find((group) => group.id === tag?.group_id)?.name }
    }),
    links: links_of(task, all_tasks).map((link) => {
      const relationship = relationships.find((each) => each.id === link.relationship_id)
      return { relationship: link.is_inverse ? relationship?.inverse_name : relationship?.name, task_id: link.other.id, title: link.other.title }
    }),
    time_spent_seconds: Math.round(total_seconds(task_entries(entries, task.id), now))
  }))
}

// The running timers, oldest first, each with its task's title.
function describe_timers(database: SqlDatabase): object[] {
  const now = new Date()
  return running_entries(list_time_entries(database), task_settings(database).allow_several_timers).map((entry) => ({
    task_id: entry.task_id,
    title: find_task(database, entry.task_id).title,
    started_at: entry.started_at,
    elapsed_seconds: Math.round(entry_seconds(entry, now))
  }))
}

// The relationship and the way it reads for a name such as "Waits on" or its inverse "Blocks".
function find_relationship(database: SqlDatabase, name: string) {
  const relationships = task_settings(database).task_relationships
  const wanted = name.trim().toLowerCase()
  const forward = relationships.find((each) => each.name.toLowerCase() === wanted)
  if (forward) return { relationship: forward, is_inverse: false }
  const inverse = relationships.find((each) => each.inverse_name.toLowerCase() === wanted)
  if (inverse) return { relationship: inverse, is_inverse: true }
  const names = relationships.flatMap((each) => (each.name === each.inverse_name ? [each.name] : [each.name, each.inverse_name]))
  throw new Error(`no relationship named ${name}; the relationships are ${names.join(', ')}`)
}

function subtask_ids_of(task_id: string, tasks: Task[]): Set<string> {
  const ids = new Set([task_id])
  for (const id of ids) for (const each of tasks) if (each.parent_id === id) ids.add(each.id)
  ids.delete(task_id)
  return ids
}

// Completing a task completes its subtasks; a recurring one moves to its next occurrence and resets its subtasks instead.
function complete_task(database: SqlDatabase, task: Task): Task {
  const tasks = list_tasks(database)
  const done_at = new Date().toISOString()
  const next = next_schedule(task)
  const is_done = next === null

  if (next) set_task_schedule(database, task.id, next)
  set_task_done(database, task.id, is_done, done_at, { kind: 'add', occurrence_on: recurrence_anchor(task) })
  for (const each of tasks) {
    if (!subtask_ids_of(task.id, tasks).has(each.id) || each.is_done === is_done) continue
    if (is_done) set_task_done(database, each.id, true, done_at, { kind: 'add', occurrence_on: recurrence_anchor(each) })
    else set_task_done(database, each.id, false, each.done_at, { kind: 'none' })
  }

  return find_task(database, task.id)
}

// ============================================================================
// Tools
// ============================================================================

type Shape = Record<string, z.ZodType>

interface Tool {
  spec: MethodSpec
  method: (database: SqlDatabase, ...args: unknown[]) => unknown
}

// One tool for MCP: its words, its arguments by name, each checked and given its default, and what it does with them.
function tool<Fields extends Shape>(
  config: { description: string; inputSchema?: Fields; annotations?: { destructiveHint?: boolean; readOnlyHint?: boolean } },
  run: (database: SqlDatabase, args: z.infer<z.ZodObject<Fields>>) => unknown
): Tool {
  const shape = (config.inputSchema ?? {}) as Fields
  const names = Object.keys(shape)
  const schema = z.object(shape)
  const params = names.map((name) => {
    const { $schema: _, ...json } = z.toJSONSchema(shape[name]!) as Record<string, unknown>
    return { name, schema: json, ...(shape[name]!.safeParse(undefined).success ? { optional: true } : {}) }
  })
  return {
    spec: { description: config.description, params, ...(config.annotations?.destructiveHint ? { destructive: true } : {}) },
    method: (database, ...args) => run(database, schema.parse(Object.fromEntries(names.map((name, index) => [name, args[index]]))))
  }
}

const tools: Record<string, Tool> = {
  list_tasks: tool(
    {
      description: 'Lists tasks with their notes (Markdown), dates, recurrence, My Day day, estimate and time spent, reminders, parent and tags.',
      inputSchema: { include_done: z.boolean().default(false).describe('Also list completed tasks') }
    },
    (database, { include_done }) => describe_tasks(database, list_tasks(database).filter((task) => include_done || !task.is_done))
  ),

  list_tags: tool(
    { description: 'Lists the tag groups, such as Area and Priority, each with its tags. Rule tags apply themselves and cannot be given by hand.' },
    (database) => {
      const tags = list_tags(database)
      return list_tag_groups(database).map((group) => ({
        ...group,
        tags: tags.filter((tag) => tag.group_id === group.id).map(({ id, name, parent_id, rule, color, icon }) => ({ id, name, parent_id, is_rule_tag: rule !== null, color, icon }))
      }))
    }
  ),

  add_tag_group: tool(
    {
      description: 'Adds a group of tags, such as Area. A one-tag-per-task group lets a task hold only one of its tags. Rule groups are set up in the app.',
      inputSchema: {
        name: z.string().trim().min(1),
        is_single_choice: z.boolean().default(false).describe('Let a task hold only one tag from this group')
      }
    },
    (database, { name, is_single_choice }) => {
      const group = add_tag_group(database, name, false)
      if (is_single_choice) update_tag_group(database, group.id, name, false, true)
      return find_tag_group(database, group.id)
    }
  ),

  update_tag_group: tool(
    {
      description: 'Renames a tag group or changes whether a task may hold only one of its tags. Fields left out stay as they are.',
      inputSchema: {
        group_id: z.string(),
        name: z.string().trim().min(1).optional(),
        is_single_choice: z.boolean().optional().describe('Let a task hold only one tag from this group; a rule group cannot')
      }
    },
    (database, { group_id, name, is_single_choice }) => {
      const group = find_tag_group(database, group_id)
      if (group.is_rule && is_single_choice) throw new Error(`${group.name} is a rule group, which cannot limit a task to one tag`)
      update_tag_group(database, group_id, name ?? group.name, group.is_rule, is_single_choice ?? group.is_single_choice)
      return find_tag_group(database, group_id)
    }
  ),

  remove_tag_group: tool(
    {
      description: 'Deletes a tag group and all its tags for good. Tasks stay and only lose those tags.',
      inputSchema: { group_id: z.string() },
      annotations: { destructiveHint: true }
    },
    (database, { group_id }) => {
      const group = find_tag_group(database, group_id)
      remove_tag_group(database, group_id)
      return { removed: group.name }
    }
  ),

  add_tag: tool(
    {
      description: 'Adds a tag to a tag group, or a sub-tag when parent_id is given. Rule tags are set up in the app.',
      inputSchema: {
        group_id: z.string(),
        name: z.string().trim().min(1),
        parent_id: z.string().optional().describe('The tag to put this one under, in the same group'),
        color: tag_color.optional(),
        icon: tag_icon.optional()
      }
    },
    (database, { group_id, name, parent_id, color, icon }) => {
      const group = find_tag_group(database, group_id)
      if (group.is_rule) throw new Error(`${group.name} is a rule group, whose tags are set up in the app`)
      if (parent_id && find_tag(database, parent_id).group_id !== group_id) throw new Error(`tag ${parent_id} is in another group`)
      return describe_tag(add_tag(database, name, group_id, parent_id ?? null, null, color ?? null, icon ?? null, true))
    }
  ),

  update_tag: tool(
    {
      description: "Renames a tag or changes its colour or icon. Fields left out stay as they are; a rule tag's rule is kept.",
      inputSchema: { tag_id: z.string(), name: z.string().trim().min(1).optional(), color: tag_color.optional(), icon: tag_icon.optional() }
    },
    (database, { tag_id, name, color, icon }) => {
      const tag = find_tag(database, tag_id)
      update_tag(database, tag_id, name ?? tag.name, tag.rule, color === undefined ? tag.color : color, icon === undefined ? tag.icon : icon, tag.shows_on_rows)
      return describe_tag(find_tag(database, tag_id))
    }
  ),

  remove_tag: tool(
    {
      description: 'Deletes a tag and its sub-tags for good. Tasks stay and only lose those tags.',
      inputSchema: { tag_id: z.string() },
      annotations: { destructiveHint: true }
    },
    (database, { tag_id }) => {
      const tag = find_tag(database, tag_id)
      remove_tag(database, tag_id)
      return { removed: tag.name }
    }
  ),

  add_task: tool(
    {
      description: 'Adds a task, or a subtask when parent_id is given.',
      inputSchema: {
        title: z.string().trim().min(1),
        notes: z.string().optional().describe('Markdown, shown formatted'),
        parent_id: z.string().optional().describe('The task to put this one under'),
        tag_ids: z.array(z.string()).default([]),
        start_at: task_date.optional(),
        due_at: task_date.optional(),
        recurrence: z.string().optional().describe('An RFC 5545 rule without the RRULE: prefix, such as FREQ=WEEKLY;BYDAY=MO'),
        in_my_day: z.boolean().default(false),
        estimate_minutes: estimate_minutes.optional(),
        reminders: reminders.optional()
      }
    },
    (database, { title, notes, parent_id, tag_ids, start_at, due_at, recurrence, in_my_day, estimate_minutes, reminders }) => {
      if (parent_id) find_task(database, parent_id)
      tag_ids.forEach((tag_id) => check_plain_tag(database, tag_id))

      const task = add_task(database, title, parent_id ?? null, tag_ids, in_my_day ? format_local(new Date(), false) : null)
      if (notes) set_task_notes(database, task.id, notes)
      if (estimate_minutes) set_task_estimate(database, task.id, estimate_minutes)
      if (reminders?.length) set_task_reminders(database, task.id, reminders)
      if (start_at || due_at || recurrence) {
        set_task_schedule(database, task.id, { start_at: start_at ?? null, due_at: due_at ?? null, recurrence: recurrence ?? '' })
      }
      return describe_tasks(database, [find_task(database, task.id)])[0]
    }
  ),

  update_task: tool(
    {
      description: 'Changes a task. Fields left out stay as they are.',
      inputSchema: {
        task_id: z.string(),
        title: z.string().trim().min(1).optional(),
        notes: z.string().optional().describe('Markdown, shown formatted'),
        start_at: task_date.optional(),
        due_at: task_date.optional(),
        recurrence: z.string().optional().describe('An RFC 5545 rule without the RRULE: prefix; an empty string stops it repeating'),
        in_my_day: z.boolean().optional(),
        estimate_minutes: estimate_minutes.optional(),
        reminders: reminders.optional()
      }
    },
    (database, { task_id, title, notes, start_at, due_at, recurrence, in_my_day, estimate_minutes, reminders }) => {
      const task = find_task(database, task_id)
      if (title !== undefined) set_task_title(database, task_id, title)
      if (notes !== undefined) set_task_notes(database, task_id, notes)
      if (start_at !== undefined || due_at !== undefined || recurrence !== undefined) {
        set_task_schedule(database, task_id, {
          start_at: start_at === undefined ? task.start_at : start_at,
          due_at: due_at === undefined ? task.due_at : due_at,
          recurrence: recurrence ?? task.recurrence
        })
      }
      if (in_my_day !== undefined) set_task_my_day(database, task_id, in_my_day ? format_local(new Date(), false) : null)
      if (estimate_minutes !== undefined) set_task_estimate(database, task_id, estimate_minutes)
      if (reminders !== undefined) set_task_reminders(database, task_id, reminders)
      return describe_tasks(database, [find_task(database, task_id)])[0]
    }
  ),

  move_task: tool(
    {
      description:
        'Moves a task, with its subtasks, before or after another task, or inside it as its last subtask. ' +
        'Without target_id the task goes to the end of the top level. Refused when the target is the task itself or one of its subtasks.',
      inputSchema: {
        task_id: z.string(),
        target_id: z.string().optional().describe('The task to move next to or into; left out, the task goes to the top level'),
        placement: z.enum(['before', 'after', 'inside']).default('inside').describe('Where the task goes relative to the target')
      }
    },
    (database, { task_id, target_id, placement }) => {
      const task = find_task(database, task_id)
      const tasks = list_tasks(database)
      if (target_id === undefined) {
        const top_level = children_of(null, tasks).filter((each) => each.id !== task_id)
        move_task(database, task_id, null, Math.max(0, ...top_level.map((each) => each.position)) + 1)
      } else {
        const target = find_task(database, target_id)
        if (!can_drop(task_id, target_id, tasks)) throw new Error('a task cannot move next to or into itself or its own subtasks')
        const move = move_for_drop(task, target, placement, tasks)
        move_task(database, task_id, move.parent_id, move.position)
      }
      return describe_tasks(database, [find_task(database, task_id)])[0]
    }
  ),

  complete_task: tool(
    {
      description: 'Completes a task and its subtasks. A recurring task instead moves to its next occurrence and stays open.',
      inputSchema: { task_id: z.string() }
    },
    (database, { task_id }) => describe_tasks(database, [complete_task(database, find_task(database, task_id))])[0]
  ),

  reopen_task: tool(
    { description: 'Marks a completed task as not done.', inputSchema: { task_id: z.string() } },
    (database, { task_id }) => {
      set_task_done(database, task_id, false, null, find_task(database, task_id).is_done ? { kind: 'remove' } : { kind: 'none' })
      return describe_tasks(database, [find_task(database, task_id)])[0]
    }
  ),

  tag_task: tool(
    {
      description: 'Gives a task a tag. In a one-tag-per-task group the new tag replaces the old one.',
      inputSchema: { task_id: z.string(), tag_id: z.string() }
    },
    (database, { task_id, tag_id }) => {
      find_task(database, task_id)
      check_plain_tag(database, tag_id)
      tag_task(database, task_id, tag_id)
      return describe_tasks(database, [find_task(database, task_id)])[0]
    }
  ),

  untag_task: tool(
    { description: 'Takes a tag off a task.', inputSchema: { task_id: z.string(), tag_id: z.string() } },
    (database, { task_id, tag_id }) => {
      find_task(database, task_id)
      untag_task(database, task_id, tag_id)
      return describe_tasks(database, [find_task(database, task_id)])[0]
    }
  ),

  link_tasks: tool(
    {
      description:
        'Links a task to another by a relationship from the Relationships setting, by its name or inverse name, as in "Waits on" or "Blocks". ' +
        'The other task gets the inverse; any link the two already had is replaced. Refused when it would make a task wait on itself through others.',
      inputSchema: { task_id: z.string(), relationship: z.string(), other_id: z.string() }
    },
    (database, { task_id, relationship: name, other_id }) => {
      find_task(database, task_id)
      find_task(database, other_id)
      const { relationship, is_inverse } = find_relationship(database, name)
      if (!can_link(task_id, other_id, relationship, is_inverse, list_tasks(database), task_settings(database).task_relationships)) throw new Error('that link would make a loop')
      if (is_inverse) link_tasks(database, other_id, task_id, relationship.id)
      else link_tasks(database, task_id, other_id, relationship.id)
      return describe_tasks(database, [find_task(database, task_id)])[0]
    }
  ),

  unlink_tasks: tool(
    { description: 'Removes the link between two tasks, whichever way it was made.', inputSchema: { task_id: z.string(), other_id: z.string() } },
    (database, { task_id, other_id }) => {
      find_task(database, task_id)
      unlink_tasks(database, task_id, other_id)
      return describe_tasks(database, [find_task(database, task_id)])[0]
    }
  ),

  remove_task: tool(
    {
      description: 'Deletes a task and all its subtasks for good.',
      inputSchema: { task_id: z.string() },
      annotations: { destructiveHint: true }
    },
    (database, { task_id }) => {
      const task = find_task(database, task_id)
      remove_task(database, task_id)
      return { removed: task.title }
    }
  ),

  list_timers: tool(
    {
      description: 'Lists the running timers: each task timed, since when, and for how many seconds. Only one runs unless the settings allow several.',
      annotations: { readOnlyHint: true }
    },
    (database) => describe_timers(database)
  ),

  start_timer: tool(
    {
      description: 'Starts a timer on a task, counting time spent on it. It stops the other running timers unless the settings allow several.',
      inputSchema: { task_id: z.string() }
    },
    (database, { task_id }) => {
      find_task(database, task_id)
      start_timer(database, task_id, new Date().toISOString())
      return describe_timers(database)
    }
  ),

  stop_timer: tool(
    {
      description: "Stops one task's timer, or every running timer when no task is given, keeping the time counted.",
      inputSchema: { task_id: z.string().optional().describe('The task whose timer to stop; left out, every timer stops') }
    },
    (database, { task_id }) => {
      if (task_id) find_task(database, task_id)
      stop_timer(database, new Date().toISOString(), task_id ?? null)
      return { running: describe_timers(database) }
    }
  ),

}

// ============================================================================
// Feature
// ============================================================================

// The tools assistants reach over MCP, which name tags and links and do a completion's steps at once, and the item calls every X-app answers.
export const task_tools = define_feature({
  id: 'task_tools',
  migrations: [],
  tables: [],
  methods: { ...Object.fromEntries(Object.entries(tools).map(([name, each]) => [name, each.method])), ...task_item_methods },
  api: { ...Object.fromEntries(Object.entries(tools).map(([name, each]) => [name, each.spec])), ...task_item_api }
})
