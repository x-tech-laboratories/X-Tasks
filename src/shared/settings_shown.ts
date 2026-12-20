// How Settings shows each setting that is a plain row: its label, hint and control, which X-App's SettingRows draws.
// Settings with editors of their own, such as date ranges or relationships, are drawn by the settings page itself.

import { shown, type SettingShow, type SettingSpec } from '@x-tech-laboratories/x-app/settings'

import {
  BREAK_MINUTES_RANGE,
  BREAK_REMINDER_MINUTES_RANGE,
  IDLE_PROMPT_MINUTES_RANGE,
  POMODORO_MINUTES_RANGE,
  POMODORO_ROUNDS_RANGE,
  REMINDER_LEAD_MINUTES_RANGE,
  UPCOMING_REPEAT_DAYS_RANGE,
  task_setting_specs,
  type TaskLayout
} from './settings.ts'

// ============================================================================
// Choices
// ============================================================================

export const TASK_LAYOUT_CHOICES: { value: TaskLayout; label: string }[] = [
  { value: 'list', label: 'List' },
  { value: 'table', label: 'Table' },
  { value: 'board', label: 'Board' },
  { value: 'calendar', label: 'Calendar' },
  { value: 'gantt', label: 'Gantt' }
]

const MEMORY_CHOICES = [
  { value: 'automatic', label: 'Remembered' },
  { value: 'on_demand', label: 'Saved by hand' },
  { value: 'shared', label: 'Same everywhere' }
]

// Writes a number of minutes the way a person says it, such as "30 minutes" or "2 hours".
export function minutes_label(minutes: number): string {
  if (minutes % 60 !== 0) return `${minutes} minutes`
  return minutes === 60 ? '1 hour' : `${minutes / 60} hours`
}

const minute_choices = (minutes: number[]) => minutes.map((value) => ({ value, label: minutes_label(value) }))

// A stepper over a range; `zero_word` is shown in place of 0 where 0 means "never" or "none".
function minutes(range: { min: number; max: number }, unit = 'minutes', zero_word?: string) {
  return { kind: 'number' as const, min: range.min, max: range.max, unit, ...(zero_word === undefined ? {} : { zero_word }) }
}

// ============================================================================
// Rows
// ============================================================================

export const SHOWN_SETTINGS: Record<string, { show: SettingShow }> = {
  launch_view: shown(
    'Open on launch',
    {
      kind: 'select',
      choices: [
        { value: 'last', label: 'Last view used' },
        { value: 'my_day', label: 'My Day' },
        { value: 'upcoming', label: 'Upcoming' },
        { value: 'all', label: 'All tasks' },
        { value: 'active', label: 'Active' },
        { value: 'completed', label: 'Completed' },
        { value: 'reports', label: 'Reports' },
        { value: 'worklog', label: 'Worklog' },
        { value: 'history', label: 'History' }
      ]
    }
  ),

  subtasks_inherit_tags: shown(
    "Subtasks start with their parent's tags",
    { kind: 'switch' },
    "A new subtask is given its parent's tags."
  ),
  collapse_completed_branches: shown(
    'Collapse completed branches',
    { kind: 'switch' },
    'Completing a task folds its subtasks away once all are done.'
  ),
  confirm_clear_completed: shown('Ask before clearing completed tasks', { kind: 'switch' }, 'Undo still brings them back for a few seconds.'),

  auto_clear_my_day: shown('Clear My Day each day', { kind: 'switch' }, 'My Day starts empty every morning.'),
  add_due_to_my_day: shown(
    'Add due tasks to My Day',
    { kind: 'switch' },
    'Tasks dated today or earlier go into My Day each morning.'
  ),
  remove_done_from_my_day: shown(
    'Remove completed tasks from My Day',
    { kind: 'switch' },
    'Completing a top-level task takes it out of My Day.'
  ),
  remove_future_from_my_day: shown('Remove rescheduled tasks from My Day', { kind: 'switch' }, "Moving a task's date past today takes it out of My Day."),

  remind_due_tasks: shown(
    'Notify when tasks come due',
    { kind: 'switch' },
    "A notification when a task's date and time arrive."
  ),
  reminder_lead_minutes: shown(
    'Notify ahead',
    minutes(REMINDER_LEAD_MINUTES_RANGE, 'minutes', 'At the time'),
    "How many minutes before a task's time its reminder comes."
  ),

  allow_several_timers: shown(
    'Allow several timers at once',
    { kind: 'switch' },
    'Starting a timer leaves the others running.'
  ),
  idle_prompt_minutes: shown(
    'Ask about time away',
    minutes(IDLE_PROMPT_MINUTES_RANGE, 'minutes', 'Never'),
    'Minutes away before coming back asks whether to keep the time.'
  ),
  break_reminder_minutes: shown(
    'Remind to take a break',
    minutes(BREAK_REMINDER_MINUTES_RANGE, 'minutes', 'Never'),
    'Minutes of timed work in a row before a break reminder.'
  ),
  break_minutes: shown(
    'Break length',
    minutes(BREAK_MINUTES_RANGE),
    'Minutes without a timer that count as a break.'
  ),
  pomodoro_work_minutes: shown('Pomodoro round', minutes(POMODORO_MINUTES_RANGE), 'Minutes a round of work lasts in focus mode.'),
  pomodoro_break_minutes: shown('Pomodoro break', minutes(POMODORO_MINUTES_RANGE)),
  pomodoro_long_break_minutes: shown('Pomodoro long break', minutes(POMODORO_MINUTES_RANGE)),
  pomodoro_rounds: shown('Rounds before a long break', minutes(POMODORO_ROUNDS_RANGE, 'rounds')),

  task_date_field: shown(
    'Task date',
    {
      kind: 'select',
      choices: [
        { value: 'due', label: 'Due date' },
        { value: 'start', label: 'Start date' }
      ]
    },
    'The date shown beside each task and used to sort and filter.'
  ),
  reschedule_overdue_repeats: shown(
    'Overdue repeating tasks',
    {
      kind: 'select',
      choices: [
        { value: 'off', label: 'Leave them overdue' },
        { value: 'today', label: 'Move to today' },
        { value: 'next', label: 'Move to next repeat' }
      ]
    },
    'Where open repeating tasks go once their date has passed.'
  ),
  upcoming_repeat_days: shown(
    'Repeats in Upcoming',
    minutes(UPCOMING_REPEAT_DAYS_RANGE, 'days', 'None'),
    'How many days ahead Upcoming lists later repeats.'
  ),

  task_layout: shown(
    'Default layout',
    { kind: 'select', choices: TASK_LAYOUT_CHOICES },
    'How a view shows its tasks when it has no saved layout.'
  ),
  layout_memory: shown(
    'Layout per view',
    { kind: 'segmented', choices: MEMORY_CHOICES },
    'Whether each view remembers its own layout.'
  ),
  scroll_table_sideways: shown(
    'Scroll the table sideways',
    { kind: 'switch' },
    'Table columns keep their widths and scroll sideways.'
  ),
  grouping_memory: shown(
    'Grouping per view',
    { kind: 'segmented', choices: MEMORY_CHOICES },
    'Whether each view remembers its own grouping.'
  ),
  calendar_slot_minutes: shown(
    'Time slots',
    { kind: 'select', choices: minute_choices([5, 10, 15, 20, 30, 60]) },
    'How much time each row covers in the week and day views.'
  ),
  calendar_slot_label_minutes: shown(
    'Time labels',
    { kind: 'select', choices: minute_choices([15, 30, 60, 120, 180]) },
    'How often a time is printed down the side of the calendar.'
  ),

  tag_selection: shown(
    'Tag selection',
    {
      kind: 'segmented',
      choices: [
        { value: 'single', label: 'One tag' },
        { value: 'one_per_group', label: 'One per group' },
        { value: 'many', label: 'Any number' }
      ]
    },
    'How many sidebar tags can be selected at once.'
  ),
  tag_match: shown(
    'Match tasks with',
    {
      kind: 'segmented',
      choices: [
        { value: 'all', label: 'All tags' },
        { value: 'any', label: 'Any tag' }
      ]
    },
    'Whether a task needs every selected tag or just one.'
  ),
  tag_scope: shown(
    'Parent tags show',
    {
      kind: 'segmented',
      choices: [
        { value: 'subtags', label: 'With subtags' },
        { value: 'own', label: 'Own only' }
      ]
    },
    'Whether a tag also shows the tasks of the tags inside it.'
  ),
  show_empty_tags: shown(
    'Show empty tags',
    { kind: 'switch' },
    'Whether the sidebar shows tags that no task has.'
  ),
  confirm_tag_removal: shown('Ask before deleting a tag', { kind: 'switch' }, 'Deleting a tag also deletes its sub-tags.'),

  search_scope: shown(
    'Search in',
    {
      kind: 'segmented',
      choices: [
        { value: 'view', label: 'This view' },
        { value: 'all', label: 'All tasks' }
      ]
    },
    'Whether the top bar searches the view on screen or every task.'
  )
}

// Every setting's spec with how Settings shows it, for the feature and the settings page.
export const task_shown_specs: Record<string, SettingSpec> = Object.fromEntries(
  Object.entries(task_setting_specs).map(([key, spec]) => [key, { ...spec, ...SHOWN_SETTINGS[key] }])
)
