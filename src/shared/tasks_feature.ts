import { define_feature } from '@x-tech-laboratories/x-app/app/define'
import type { JsonSchema, MethodSpec } from '@x-tech-laboratories/x-app/api_spec'
import type { SqlDatabase } from '@x-tech-laboratories/x-app/sql'

import { task_shown_specs } from './settings_shown.ts'
import * as store from './task_database.ts'
import { task_item_api, task_item_methods } from './task_items.ts'
import { TASK_SYNC_TABLES } from './task_sync.ts'
import { task_history } from './task_versions.ts'

// ============================================================================
// Arguments
// ============================================================================

const text: JsonSchema = { type: 'string' }
const text_or_null: JsonSchema = { type: ['string', 'null'] }
const flag: JsonSchema = { type: 'boolean' }
const number: JsonSchema = { type: 'number' }
const number_or_null: JsonSchema = { type: ['number', 'null'] }
const texts: JsonSchema = { type: 'array', items: { type: 'string' } }
const object: JsonSchema = { type: 'object' }
const object_or_null: JsonSchema = { type: ['object', 'null'] }

// A call's words and its arguments in order, each with its schema.
function call(description: string, params: [name: string, schema: JsonSchema][] = [], extra: Partial<MethodSpec> = {}): MethodSpec {
  return { description, params: params.map(([name, schema]) => ({ name, schema })), ...extra }
}

// ============================================================================
// Feature
// ============================================================================

// The tasks, their tags and groups, completions, time and the Pomodoro, as the page calls them; the tasks' history syncs with them.
export const tasks_feature = define_feature({
  id: 'tasks',
  migrations: store.task_migrations,
  tables: TASK_SYNC_TABLES,
  settings: task_shown_specs,
  histories: [task_history],
  methods: {
    list_tasks: (database: SqlDatabase) => store.list_tasks(database),
    add_task: store.add_task,
    set_task_done: store.set_task_done,
    set_task_title: store.set_task_title,
    set_task_notes: store.set_task_notes,
    set_task_schedule: store.set_task_schedule,
    set_task_my_day: store.set_task_my_day,
    set_task_estimate: store.set_task_estimate,
    set_task_reminders: store.set_task_reminders,
    remove_task: store.remove_task,
    move_task: store.move_task,
    tag_task: store.tag_task,
    untag_task: store.untag_task,
    link_tasks: store.link_tasks,
    unlink_tasks: store.unlink_tasks,
    list_completions: store.list_completions,
    list_task_versions: store.list_task_versions,
    list_recent_versions: store.list_recent_versions,
    restore_task_version: store.restore_task_version,
    list_time_entries: store.list_time_entries,
    start_timer: store.start_timer,
    stop_timer: store.stop_timer,
    remove_time_entry: store.remove_time_entry,
    get_pomodoro: store.get_pomodoro,
    start_pomodoro: store.start_pomodoro,
    next_pomodoro_round: store.next_pomodoro_round,
    skip_pomodoro_break: store.skip_pomodoro_break,
    stop_pomodoro: store.stop_pomodoro,
    tick_pomodoro: store.tick_pomodoro,
    list_tag_groups: store.list_tag_groups,
    add_tag_group: store.add_tag_group,
    update_tag_group: store.update_tag_group,
    remove_tag_group: store.remove_tag_group,
    move_tag_group: store.move_tag_group,
    list_tags: store.list_tags,
    add_tag: store.add_tag,
    update_tag: store.update_tag,
    remove_tag: store.remove_tag,
    move_tag: store.move_tag,
    ...task_item_methods
  },
  api: {
    list_tasks: call('Every task, done or not, in its order, with its tag ids and links.'),
    add_task: call('Adds a task, under a parent when given, with the tags given, in My Day on the day given; gives the task.', [['title', text], ['parent_id', text_or_null], ['tag_ids', texts], ['my_day_on', text_or_null]]),
    set_task_done: call('Marks a task done or not at a time, and adds to, takes from or retimes its log of completions.', [['task_id', text], ['is_done', flag], ['done_at', text_or_null], ['log_change', object]]),
    set_task_title: call("Renames a task.", [['task_id', text], ['title', text]]),
    set_task_notes: call("Sets a task's notes, as Markdown.", [['task_id', text], ['notes', text]]),
    set_task_schedule: call("Sets a task's start and due dates and its repeat rule.", [['task_id', text], ['schedule', object]]),
    set_task_my_day: call('Puts a task in My Day on a day, or takes it out with null.', [['task_id', text], ['my_day_on', text_or_null]]),
    set_task_estimate: call('Sets how many minutes a task should take, or clears it with null.', [['task_id', text], ['estimate_minutes', number_or_null]]),
    set_task_reminders: call("Sets a task's own reminder times, as local times.", [['task_id', text], ['reminders', texts]]),
    remove_task: call('Deletes a task and its subtasks.', [['task_id', text]], { destructive: true }),
    move_task: call('Moves a task under a parent, or to the top level with null, at a position.', [['task_id', text], ['parent_id', text_or_null], ['position', number]]),
    tag_task: call('Gives a task a tag.', [['task_id', text], ['tag_id', text]]),
    untag_task: call('Takes a tag off a task.', [['task_id', text], ['tag_id', text]]),
    link_tasks: call('Links one task to another by a relationship id.', [['task_id', text], ['other_id', text], ['relationship_id', text]]),
    unlink_tasks: call("Removes the two tasks' link.", [['task_id', text], ['other_id', text]]),
    list_completions: call('Every completion of every task, oldest first.'),
    list_task_versions: call("One task's versions, newest first.", [['task_id', text]]),
    list_recent_versions: call('The latest versions of every task, newest first.', [['limit', number]]),
    restore_task_version: call('Brings a task back to one of its versions.', [['version_id', text]]),
    list_time_entries: call('Every stretch of time worked on a task; the one with no end is running.'),
    start_timer: call("Starts a task's timer at a time; gives the running entry.", [['task_id', text], ['started_at', text]]),
    stop_timer: call("Stops a task's timer at a time, or every timer with null.", [['ended_at', text], ['task_id', text_or_null]]),
    remove_time_entry: call('Deletes a stretch of time.', [['entry_id', text]], { destructive: true }),
    get_pomodoro: call('The Pomodoro running on this device, or null.'),
    start_pomodoro: call('Starts a Pomodoro on a task at a time.', [['task_id', text], ['started_at', text]]),
    next_pomodoro_round: call("Starts the Pomodoro's next round of work at a time.", [['started_at', text]]),
    skip_pomodoro_break: call("Skips what is left of the Pomodoro's break."),
    stop_pomodoro: call('Stops the Pomodoro.'),
    tick_pomodoro: call("Moves the Pomodoro on to a time, giving the phases that ended.", [['now', text]]),
    list_tag_groups: call('Every tag group, in order.'),
    add_tag_group: call('Adds a tag group, of rule tags when asked.', [['name', text], ['is_rule', flag]]),
    update_tag_group: call('Renames a tag group and sets whether it holds rule tags and one tag per task.', [['group_id', text], ['name', text], ['is_rule', flag], ['is_single_choice', flag]]),
    remove_tag_group: call('Deletes a tag group and its tags; tasks stay.', [['group_id', text]], { destructive: true }),
    move_tag_group: call('Moves a tag group to a position.', [['group_id', text], ['position', number]]),
    list_tags: call('Every tag, in order.'),
    add_tag: call('Adds a tag to a group, under a parent tag when given.', [['name', text], ['group_id', text], ['parent_id', text_or_null], ['rule', object_or_null], ['color', text_or_null], ['icon', text_or_null], ['shows_on_rows', flag]]),
    update_tag: call("Sets a tag's name, rule, colour, icon and whether it shows on rows.", [['tag_id', text], ['name', text], ['rule', object_or_null], ['color', text_or_null], ['icon', text_or_null], ['shows_on_rows', flag]]),
    remove_tag: call('Deletes a tag and its sub-tags; tasks stay.', [['tag_id', text]], { destructive: true }),
    move_tag: call('Moves a tag under a parent tag, or to the top of its group with null, at a position; into another group of its kind when given one, its sub-tags along.', [['tag_id', text], ['parent_id', text_or_null], ['position', number], ['group_id', text_or_null]]),
    ...task_item_api
  }
})
