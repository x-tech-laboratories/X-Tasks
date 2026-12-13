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

function minutes(range: { min: number; max: number }, unit = 'minutes') {
  return { kind: 'number' as const, min: range.min, max: range.max, unit }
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
    },
    'The view shown when the app starts.'
  ),

  subtasks_inherit_tags: shown(
    "Subtasks start with their parent's tags",
    { kind: 'switch' },
    'A new subtask is given its parent\'s tags when added. Either way it already shows wherever its parent does.'
  ),
  collapse_completed_branches: shown(
    'Collapse completed branches',
    { kind: 'switch' },
    'Completing a task folds its subtasks away once they are all done too. Other tasks stay as they are.'
  ),
  confirm_clear_completed: shown('Ask before clearing completed tasks', { kind: 'switch' }, 'Undo can still bring them back for a few seconds either way.'),

  auto_clear_my_day: shown('Clear My Day each day', { kind: 'switch' }, 'My Day starts empty every morning. When off, tasks stay until you take them out.'),
  add_due_to_my_day: shown(
    'Add due tasks to My Day',
    { kind: 'switch' },
    'Open tasks whose task date is today or earlier go into My Day each morning, and when given such a date.'
  ),
  remove_done_from_my_day: shown(
    'Remove completed tasks from My Day',
    { kind: 'switch' },
    'Completing a top-level task takes it out of My Day. Subtasks stay with their parent.'
  ),
  remove_future_from_my_day: shown('Remove rescheduled tasks from My Day', { kind: 'switch' }, "Moving a task's task date past today takes it out of My Day."),

  remind_due_tasks: shown(
    'Notify when tasks come due',
    { kind: 'switch' },
    "A notification when an open task's date and time arrive, for tasks dated with a time; clicking it opens the task. Reminders a task has of its own come either way. " +
      'The desktop app shows it with its window closed too, while it runs in the background, and catches up on ones missed while it was not running; a browser shows it while the page is open; the phone app hands the next two weeks of reminders to Android, which shows them with the app closed.'
  ),
  reminder_lead_minutes: shown(
    'Notify ahead',
    minutes(REMINDER_LEAD_MINUTES_RANGE),
    "How many minutes before a task's time its reminder comes. Zero notifies at the time itself."
  ),

  allow_several_timers: shown(
    'Allow several timers at once',
    { kind: 'switch' },
    'Starting a timer leaves the others running, each stopped on its own. Time that overlaps counts towards every task it was spent on.'
  ),
  idle_prompt_minutes: shown(
    'Ask about time away',
    minutes(IDLE_PROMPT_MINUTES_RANGE),
    'Minutes without keyboard or mouse input, or asleep, while a timer runs before coming back asks whether to keep that time. A browser notices only sleep, and a phone never asks. Zero never asks.'
  ),
  break_reminder_minutes: shown(
    'Remind to take a break',
    minutes(BREAK_REMINDER_MINUTES_RANGE),
    "Minutes of timed work in a row before a reminder to take a break, and again after as many more. The reminder's button stops every timer. Zero never reminds."
  ),
  break_minutes: shown(
    'Break length',
    minutes(BREAK_MINUTES_RANGE),
    'How many minutes without a timer running count as a break, which starts the count of work in a row again.'
  ),
  pomodoro_work_minutes: shown('Pomodoro round', minutes(POMODORO_MINUTES_RANGE), 'How many minutes a round of work lasts in focus mode before a break.'),
  pomodoro_break_minutes: shown('Pomodoro break', minutes(POMODORO_MINUTES_RANGE), 'How many minutes a break between rounds lasts.'),
  pomodoro_long_break_minutes: shown('Pomodoro long break', minutes(POMODORO_MINUTES_RANGE), 'How many minutes the longer break lasts.'),
  pomodoro_rounds: shown('Rounds before a long break', minutes(POMODORO_ROUNDS_RANGE, 'rounds'), 'How many rounds of work come before the longer break.'),

  task_date_field: shown(
    'Task date',
    {
      kind: 'select',
      choices: [
        { value: 'due', label: 'Due date' },
        { value: 'start', label: 'Start date' }
      ]
    },
    'The date shown beside each task, and used to sort, filter, reschedule and fill My Day.'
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
    'Each day, open repeating tasks whose task date has passed move to today, or skip ahead to their first repeat date from today on.'
  ),
  upcoming_repeat_days: shown(
    'Repeats in Upcoming',
    minutes(UPCOMING_REPEAT_DAYS_RANGE, 'days'),
    'How many days ahead Upcoming lists the later dates of repeating tasks. Zero lists none.'
  ),

  task_layout: shown(
    'Default layout',
    { kind: 'select', choices: TASK_LAYOUT_CHOICES },
    'How a view shows its tasks when no layout is saved for it: a list, a table, a board, a calendar or a Gantt chart.'
  ),
  layout_memory: shown(
    'Layout per view',
    { kind: 'segmented', choices: MEMORY_CHOICES },
    'Remembered: each view or tag selection keeps the layout, calendar span and Gantt scale last picked in it. Saved by ' +
      'hand: each keeps its own once Save layout is pressed. Same everywhere: a layout picked in one view applies to every view.'
  ),
  scroll_table_sideways: shown(
    'Scroll the table sideways',
    { kind: 'switch' },
    "The table's columns keep their widths and scroll sideways when they do not fit, instead of shrinking."
  ),
  grouping_memory: shown(
    'Grouping per view',
    { kind: 'segmented', choices: MEMORY_CHOICES },
    'Remembered: each view or tag selection keeps the grouping last picked in it. Saved by hand: each keeps its own ' +
      'once Save grouping is pressed. Same everywhere: a grouping picked at the top of a view applies to every view.'
  ),
  calendar_slot_minutes: shown(
    'Time slots',
    { kind: 'select', choices: minute_choices([5, 10, 15, 20, 30, 60]) },
    "How much time each row covers in the calendar's week and day views, which is also the step a dragged task snaps to."
  ),
  calendar_slot_label_minutes: shown(
    'Time labels',
    { kind: 'select', choices: minute_choices([15, 30, 60, 120, 180]) },
    "How often a time is printed down the side of the calendar's week and day views."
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
    'How many sidebar tags can be selected at once: one in all, one from each group, or any number. Clicking a selected tag clears it.'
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
    'Whether a task must have every selected tag, or just one of them, to show.'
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
    'Whether selecting a tag with tags inside it shows their tasks too, or only the tasks with that tag itself.'
  ),
  show_empty_tags: shown(
    'Show empty tags',
    { kind: 'switch' },
    'When off, the sidebar hides tags no task has, done or not. A selected tag, and one holding a tag that shows, still shows.'
  ),
  confirm_tag_removal: shown('Ask before deleting a tag', { kind: 'switch' }, 'Deleting a tag also deletes its sub-tags. Tasks are kept.'),

  search_scope: shown(
    'Search in',
    {
      kind: 'segmented',
      choices: [
        { value: 'view', label: 'This view' },
        { value: 'all', label: 'All tasks' }
      ]
    },
    'Whether typing in the bar at the top searches only the view on screen, or every task. Enter still adds the task to the view on screen.'
  )
}

// Every setting's spec with how Settings shows it, for the feature and the settings page.
export const task_shown_specs: Record<string, SettingSpec> = Object.fromEntries(
  Object.entries(task_setting_specs).map(([key, spec]) => [key, { ...spec, ...SHOWN_SETTINGS[key] }])
)
