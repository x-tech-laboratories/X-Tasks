import { useState, type FormEvent } from 'react'

import { CommitInput, Select, Switch } from '@x-tech-laboratories/x-app/web/react/controls'
import { SettingRow, Stack, type SettingsCategory } from '@x-tech-laboratories/x-app/web/react/layout'
import { DataTable, type DataTableProps, type TableColumn } from '@x-tech-laboratories/x-app/web/react/table'
import { SettingRows } from '@x-tech-laboratories/x-app/web/react/setting_rows'
import { DATE_POINTS, date_point_label, type DateComparison, type DatePoint, type Inclusivity } from '@x-tech-laboratories/x-app/date_ranges'
import { describe_rule } from '@x-tech-laboratories/x-app/recurrence'
import type { PageSettingsProps } from '@x-tech-laboratories/x-app/app/web/settings_page'

import { type Settings, type DateRange, type DateRangeSplit, type TaskLayout, type ViewLayout, type RescheduleOption, settings_from, type SyntaxId, type TaskDuration, type TaskGrouping, type TaskRelationship, DURATION_UNITS, task_duration } from '../shared/settings.ts'
import type { Tag, TagGroup, Task } from '../shared/tasks.ts'
import { detail_section_name, ordered_detail_sections, type TaskDetailSection } from './detail_sections.ts'
import { grouping_choices, view_of_key } from './grouping.ts'
import { TASK_LAYOUT_CHOICES, task_shown_specs } from '../shared/settings_shown.ts'
import { RecurrencePicker } from './RecurrencePicker.tsx'
import { SyntaxExamples } from './SyntaxHelp.tsx'
import { SYNTAXES, syntax_by_id, type SyntaxExample } from './syntax/index.ts'
import { view_title } from './views.ts'
import { duration_label, rule_format } from '../shared/schedule.ts'
import { page } from './api.ts'
import { tasks_state } from './tasks_state.ts'

// ============================================================================
// Choices
// ============================================================================

const RANGE_COMPARISON_CHOICES: { value: DateComparison; label: string }[] = [
  { value: 'is_before', label: 'Before' },
  { value: 'is_between', label: 'Between' },
  { value: 'is_after', label: 'After' }
]

const RANGE_INCLUSIVITY_CHOICES: { value: Inclusivity; label: string }[] = [
  { value: '[]', label: 'Both ends' },
  { value: '[)', label: 'Start only' },
  { value: '(]', label: 'End only' },
  { value: '()', label: 'Neither end' }
]

const RANGE_SPLIT_CHOICES: { value: DateRangeSplit; label: string }[] = [
  { value: 'none', label: 'One heading' },
  { value: 'day', label: 'By day' },
  { value: 'week', label: 'By week' },
  { value: 'month', label: 'By month' }
]

// ============================================================================
// Syntax setting
// ============================================================================

interface SyntaxSettingProps {
  label: string
  hint: string
  value: SyntaxId
  on_change: (id: SyntaxId) => void
  examples_of: (id: SyntaxId) => SyntaxExample[]
}

// A syntax picker with what the chosen syntax looks like below it.
function SyntaxSetting({ label, hint, value, on_change, examples_of }: SyntaxSettingProps) {
  return (
    <Stack tight>
      <SettingRow label={label} hint={hint} as_label>
        <select value={value} onChange={(event) => on_change(event.currentTarget.value as SyntaxId)}>
          {SYNTAXES.map((syntax) => (
            <option key={syntax.id} value={syntax.id}>
              {syntax.name}
            </option>
          ))}
        </select>
      </SettingRow>
      <p className="setting-hint">{syntax_by_id(value).summary}</p>
      <SyntaxExamples examples={examples_of(value)} />
    </Stack>
  )
}

// ============================================================================
// Notifications
// ============================================================================

// A browser asks once whether this site may show notifications; the desktop app needs no leave.
function ask_to_notify(): void {
  if ('Notification' in window && Notification.permission === 'default') void Notification.requestPermission()
}

// ============================================================================
// Settings page
// ============================================================================

// How long pruned history can be kept, in days.
const HISTORY_DAYS_RANGE = { min: 1, max: 3650 }

// X-Tasks's own categories in the base app's Settings, which reach the tasks and tags through the page's state.
export function task_settings_categories({ settings: stored, set_setting }: PageSettingsProps): SettingsCategory[] {
  const state = tasks_state.current
  if (!state) return []
  const settings = { ...settings_from(stored), ...state.settings }
  const { tags, tag_groups, tasks, change_relationships: on_change_relationships, add_tag_group: on_add_tag_group } = state
  const on_change = state.change_setting
  const save = async (key: string, value: unknown): Promise<void> => {
    await on_change(key as keyof Settings, value as never)
  }
  // What turning a row on does on the page besides saving it, while the click still counts as the user's.
  const row_effects: Record<string, (value: unknown) => void> = {
    remind_due_tasks: (on) => {
      if (on) ask_to_notify()
    },
    // A browser shows the break reminder as a notification too once allowed.
    break_reminder_minutes: (minutes) => {
      if (Number(minutes) > 0 && 'Notification' in window && Notification.permission === 'default') void Notification.requestPermission()
    }
  }
  const history_days = Number(stored.history_days ?? 0)
  return [
    {
      heading: 'General',
      sections: [
        {
          id: 'startup',
          heading: 'Startup',
          content: (
            <SettingRows specs={task_shown_specs} keys={['launch_view']} settings={settings as unknown as Record<string, unknown>} set_setting={save} on_change={row_effects} />
          )
        }
      ]
    },
    {
      heading: 'Tasks',
      sections: [
        {
          id: 'adding-tasks',
          heading: 'Adding tasks',
          content: (
            <>
              <SyntaxSetting
                label="Syntax"
                hint="How Enter reads tags, dates and repeats from what you type."
                value={settings.quick_add_syntax}
                on_change={(id) => on_change('quick_add_syntax', id)}
                examples_of={(id) => syntax_by_id(id).quick_add_examples}
              />

              <SettingRows specs={task_shown_specs} keys={['subtasks_inherit_tags']} settings={settings as unknown as Record<string, unknown>} set_setting={save} on_change={row_effects} />
            </>
          )
        },
        {
          id: 'completing-tasks',
          heading: 'Completing tasks',
          content: (
            <>
              <SettingRows specs={task_shown_specs} keys={['collapse_completed_branches', 'confirm_clear_completed']} settings={settings as unknown as Record<string, unknown>} set_setting={save} on_change={row_effects} />
            </>
          )
        },
        {
          id: 'my-day',
          heading: 'My Day',
          content: (
            <>
              <SettingRows specs={task_shown_specs} keys={['auto_clear_my_day', 'add_due_to_my_day', 'remove_done_from_my_day', 'remove_future_from_my_day']} settings={settings as unknown as Record<string, unknown>} set_setting={save} on_change={row_effects} />
            </>
          )
        },
        {
          id: 'reminders',
          heading: 'Reminders',
          content: (
            <>
              <SettingRows specs={task_shown_specs} keys={['remind_due_tasks']} settings={settings as unknown as Record<string, unknown>} set_setting={save} on_change={row_effects} />
              {page().host === 'web' && 'Notification' in window && Notification.permission !== 'granted' && (
                <SettingRow label="Allow notifications" hint="This browser shows reminders only once it is allowed to; a browser that has blocked them changes that in its own site settings." as_label>
                  <button onClick={ask_to_notify} disabled={Notification.permission === 'denied'}>
                    {Notification.permission === 'denied' ? 'Blocked' : 'Allow'}
                  </button>
                </SettingRow>
              )}
              <SettingRows specs={task_shown_specs} keys={['reminder_lead_minutes']} settings={settings as unknown as Record<string, unknown>} set_setting={save} on_change={row_effects} />
            </>
          )
        },
        {
          id: 'time-tracking',
          heading: 'Time tracking',
          content: (
            <>
              <SettingRows specs={task_shown_specs} keys={['allow_several_timers', 'idle_prompt_minutes', 'break_reminder_minutes', 'break_minutes', 'pomodoro_work_minutes', 'pomodoro_break_minutes', 'pomodoro_long_break_minutes', 'pomodoro_rounds']} settings={settings as unknown as Record<string, unknown>} set_setting={save} on_change={row_effects} />
            </>
          )
        },
        {
          id: 'task-details',
          heading: 'Task details',
          hint: "The sections a task's details show, top to bottom. Turned off sections are left out.",
          content: (
            <DetailSectionsEditor
              order={ordered_detail_sections(settings.task_detail_order, tag_groups)}
              hidden={settings.hidden_task_detail_sections}
              tag_groups={tag_groups}
              on_change_order={(order) => on_change('task_detail_order', order)}
              on_change_hidden={(hidden) => on_change('hidden_task_detail_sections', hidden)}
            />
          )
        },
        {
          id: 'relationships',
          heading: 'Relationships',
          hint:
            'The ways one task can relate to another, named from both ends. Setting one on a task gives the other task its inverse, so ' +
            '"A waits on B" shows on B as "B blocks A". Use the same name twice for a relationship that reads the same both ways. A ' +
            'task that depends on another shows how many open tasks it waits on, and the Gantt chart draws an arrow to it.',
          content: <RelationshipsEditor relationships={settings.task_relationships} tasks={tasks} on_change={on_change_relationships} />
        }
      ]
    },
    {
      heading: 'Dates',
      sections: [
        {
          id: 'dates',
          heading: 'Dates and repeats',
          content: (
            <>
              <SettingRows specs={task_shown_specs} keys={['task_date_field', 'reschedule_overdue_repeats', 'upcoming_repeat_days']} settings={settings as unknown as Record<string, unknown>} set_setting={save} on_change={row_effects} />
            </>
          )
        },
        {
          id: 'date_ranges',
          heading: 'Date ranges',
          hint:
            'The headings of Upcoming and of views grouped by date, and the choices of the date filters. Each range holds the dates ' +
            'before, after or between points counted from now, so between start of today and now is earlier today, and between start ' +
            'and end of next week is next week. A task goes under the first range that holds it, and Upcoming shows only tasks overdue or in a range.',
          content: <DateRangesEditor ranges={settings.date_ranges} on_change={(ranges) => on_change('date_ranges', ranges)} />
        },
        {
          id: 'reschedule',
          heading: 'Reschedule',
          hint:
            "The quick days offered by Reschedule in a task's menu and details. Each is a number of days from today, or the next " +
            'date of a repeat rule counted from now. The task keeps its time of day.',
          content: <RescheduleOptionsEditor options={settings.reschedule_options} on_change={(options) => on_change('reschedule_options', options)} />
        },
        {
          id: 'durations',
          heading: 'Durations',
          hint:
            "The gaps offered by Duration in a task's details, which set the due date that long after the start. Units can be mixed, " +
            'such as 1 hour 30 minutes. A gap with minutes or hours shows only when the start has a time, and Same day only when it ' +
            'has none.',
          content: <DurationsEditor durations={settings.task_durations} on_change={(durations) => on_change('task_durations', durations)} />
        }
      ]
    },
    {
      heading: 'Views',
      sections: [
        {
          id: 'layout',
          heading: 'Layout',
          content: (
            <>
              <SettingRows specs={task_shown_specs} keys={['task_layout', 'layout_memory', 'scroll_table_sideways']} settings={settings as unknown as Record<string, unknown>} set_setting={save} on_change={row_effects} />

              {settings.layout_memory !== 'shared' && (
                <SavedLayouts layouts={settings.view_layouts} tags={tags} on_change={(layouts) => on_change('view_layouts', layouts)} />
              )}
            </>
          )
        },
        {
          id: 'grouping',
          heading: 'Grouping',
          content: (
            <>
              <SettingRow
                label="Default grouping"
                hint="The headings a view puts its tasks under by default."
                as_label
              >
                <Select bare label="Default grouping" options={grouping_choices(tag_groups, tags).map(({ value, label }): [typeof value, string] => [value, label])} value={settings.task_grouping} on_change={(value) => on_change('task_grouping', value)} />
              </SettingRow>

              <SettingRows specs={task_shown_specs} keys={['grouping_memory']} settings={settings as unknown as Record<string, unknown>} set_setting={save} on_change={row_effects} />

              {settings.grouping_memory !== 'shared' && (
                <SavedGroupings groupings={settings.view_groupings} tags={tags} tag_groups={tag_groups} on_change={(groupings) => on_change('view_groupings', groupings)} />
              )}
            </>
          )
        },
        {
          id: 'calendar',
          heading: 'Calendar',
          content: (
            <>
              <SettingRows specs={task_shown_specs} keys={['calendar_slot_minutes', 'calendar_slot_label_minutes']} settings={settings as unknown as Record<string, unknown>} set_setting={save} on_change={row_effects} />
            </>
          )
        }
      ]
    },
    {
      heading: 'Tags and search',
      sections: [
        {
          id: 'tags',
          heading: 'Tags',
          content: (
            <>
              <NewGroupForm on_add={on_add_tag_group} />

              <SettingRows specs={task_shown_specs} keys={['tag_selection', 'tag_match', 'tag_scope', 'show_empty_tags', 'confirm_tag_removal']} settings={settings as unknown as Record<string, unknown>} set_setting={save} on_change={row_effects} />
            </>
          )
        },
        {
          id: 'tag-colours',
          heading: 'Tag colours',
          hint:
            'The colours offered as swatches when editing a tag. Any other colour can still be picked there. Changing a swatch ' +
            'leaves tags already given that colour as they are.',
          content: <TagColorsEditor colors={settings.tag_colors} on_change={(colors) => on_change('tag_colors', colors)} />
        },
        {
          id: 'search',
          heading: 'Search',
          content: (
            <>
              <SettingRows specs={task_shown_specs} keys={['search_scope']} settings={settings as unknown as Record<string, unknown>} set_setting={save} on_change={row_effects} />

              <SyntaxSetting
                label="Syntax"
                hint="How typing in the bar filters tasks."
                value={settings.search_syntax}
                on_change={(id) => on_change('search_syntax', id)}
                examples_of={(id) => syntax_by_id(id).search_examples}
              />
            </>
          )
        }
      ]
    },
    {
      heading: 'Data',
      sections: [
        {
          id: 'history',
          heading: 'History',
          hint: 'Every change to a task is kept as a version you can compare and restore, and syncs to every connected device.',
          content: (
            <>
              <SettingRow label="Delete old history" hint="Deletes versions older than the period below on every device." as_label>
                <Switch label="Delete old history" checked={history_days > 0} on_change={(on) => void set_setting('history_days', on ? 365 : 0)} />
              </SettingRow>
              <SettingRow label="Days of history to keep" hint="A deleted task can be restored while its last version is kept." as_label>
                <CommitInput
                  type="number"
                  min={HISTORY_DAYS_RANGE.min}
                  max={HISTORY_DAYS_RANGE.max}
                  step="1"
                  className="input-xs"
                  value={history_days > 0 ? history_days : 365}
                  disabled={history_days === 0}
                  on_commit={(event) =>
                    void set_setting('history_days', Math.min(HISTORY_DAYS_RANGE.max, Math.max(HISTORY_DAYS_RANGE.min, Math.round(Number(event.currentTarget.value) || HISTORY_DAYS_RANGE.min))))
                  }
                />
              </SettingRow>
            </>
          )
        }
      ]
    }
  ]
}

// ============================================================================
// List tables
// ============================================================================

// A section's list as a form table across the section's whole width, under its own heading and description.
function ListTable<Row extends object>(props: DataTableProps<Row>) {
  return (
    <div className="setting-row list">
      <DataTable<Row> form {...props} />
    </div>
  )
}

// A cell that does not apply to its row.
const NO_VALUE = <span className="muted">—</span>

// ============================================================================
// Reschedule options
// ============================================================================

interface RescheduleOptionsEditorProps {
  options: RescheduleOption[]
  on_change: (options: RescheduleOption[]) => void
}

// The quick days the Reschedule popup offers, in the order shown here.
function RescheduleOptionsEditor({ options, on_change }: RescheduleOptionsEditorProps) {
  const [picking_rule_id, set_picking_rule_id] = useState<string | null>(null)
  const picking_option = options.find((option) => option.id === picking_rule_id)

  function update(id: string, change: Partial<RescheduleOption>): void {
    on_change(options.map((option) => (option.id === id ? { ...option, ...change } : option)))
  }

  function add(): void {
    on_change([...options, { id: crypto.randomUUID(), name: 'New option', mode: 'days', days: 7, rule: '' }])
  }

  // Widths are shares of the table's width, summing to the narrowest the Settings page draws it, so it never scrolls sideways.
  const columns: TableColumn<RescheduleOption>[] = [
    {
      label: 'Name',
      width: 136,
      cell: (option) => (
        <CommitInput value={option.name} on_commit={(event) => update(option.id, { name: event.currentTarget.value.trim() || option.name })} aria-label="Option name" />
      )
    },
    {
      label: 'Kind',
      width: 112,
      cell: (option) => (
        <select value={option.mode} onChange={(event) => update(option.id, { mode: event.currentTarget.value as RescheduleOption['mode'] })} aria-label="Option kind">
          <option value="days">Days from today</option>
          <option value="rule">Repeat rule</option>
        </select>
      )
    },
    {
      label: 'Days or rule',
      width: 152,
      cell: (option) =>
        option.mode === 'days' ? (
          <CommitInput
            type="number"
            min="0"
            step="1"
            value={option.days}
            on_commit={(event) => update(option.id, { days: Math.max(0, Math.round(Number(event.currentTarget.value) || 0)) })}
            aria-label="Days from today"
          />
        ) : (
          <button className="recurrence_button" onClick={() => set_picking_rule_id(option.id)}>
            {(option.rule && describe_rule(option.rule, rule_format(null))) || 'Choose a rule'}
          </button>
        )
    }
  ]

  return (
    <>
      <ListTable<RescheduleOption>
        caption="Reschedule options"
        columns={columns}
        rows={options}
        row_key={(option) => option.id}
        row_label={(option) => option.name}
        on_reorder={(next) => on_change(next)}
        on_remove={(option) => on_change(options.filter((each) => each.id !== option.id))}
        on_add={add}
        add_label="Add option"
      />

      {picking_option && (
        <RecurrencePicker
          recurrence={picking_option.rule}
          anchor={null}
          on_save={(rule) => update(picking_option.id, { rule })}
          on_close={() => set_picking_rule_id(null)}
        />
      )}
    </>
  )
}

// ============================================================================
// Date ranges
// ============================================================================

interface DateRangesEditorProps {
  ranges: DateRange[]
  on_change: (ranges: DateRange[]) => void
}

// The date ranges in the order tasks are matched against them and their headings shown.
export function DateRangesEditor({ ranges, on_change }: DateRangesEditorProps) {
  function update(id: string, change: Partial<DateRange>): void {
    on_change(ranges.map((range) => (range.id === id ? { ...range, ...change } : range)))
  }

  function add(): void {
    on_change([...ranges, { id: crypto.randomUUID(), name: 'New range', comparison: 'is_between', from: 'start_of_this_day', to: 'end_of_this_day', inclusivity: '[]', split: 'none' }])
  }

  // From applies unless the range is before a point, To unless it is after one, and Ends only between two. Widths are
  // shares of the table's width in proportion to what each column holds, summing to the narrowest the Settings page
  // draws it, so it never scrolls sideways; a select cut short shows its choice in full when opened.
  const columns: TableColumn<DateRange>[] = [
    {
      label: 'Name',
      width: 55,
      cell: (range) => <CommitInput value={range.name} on_commit={(event) => update(range.id, { name: event.currentTarget.value.trim() || range.name })} aria-label="Range name" />
    },
    {
      label: 'Comparison',
      width: 63,
      cell: (range) => (
        <ChoiceSelect label="Comparison" value={range.comparison} choices={RANGE_COMPARISON_CHOICES} on_change={(comparison) => update(range.id, { comparison })} />
      )
    },
    {
      label: 'From',
      width: 79,
      cell: (range) => (range.comparison === 'is_before' ? NO_VALUE : <DatePointSelect label="From" point={range.from} on_change={(from) => update(range.id, { from })} />)
    },
    {
      label: 'To',
      width: 79,
      cell: (range) => (range.comparison === 'is_after' ? NO_VALUE : <DatePointSelect label="To" point={range.to} on_change={(to) => update(range.id, { to })} />)
    },
    {
      label: 'Ends',
      width: 60,
      cell: (range) =>
        range.comparison !== 'is_between' ? NO_VALUE : (
          <ChoiceSelect label="Ends" value={range.inclusivity} choices={RANGE_INCLUSIVITY_CHOICES} on_change={(inclusivity) => update(range.id, { inclusivity })} />
        )
    },
    {
      label: 'Headings',
      width: 60,
      cell: (range) => <ChoiceSelect label="Headings" value={range.split} choices={RANGE_SPLIT_CHOICES} on_change={(split) => update(range.id, { split })} />
    }
  ]

  return (
    <ListTable<DateRange>
      caption="Date ranges"
      columns={columns}
      rows={ranges}
      row_key={(range) => range.id}
      row_label={(range) => range.name}
      on_reorder={(next) => on_change(next)}
      on_remove={(range) => on_change(ranges.filter((each) => each.id !== range.id))}
      on_add={add}
      add_label="Add range"
    />
  )
}

interface ChoiceSelectProps<Value extends string> {
  label: string
  value: Value
  choices: { value: Value; label: string }[]
  on_change: (value: Value) => void
}

// A select of a few fixed choices, named by its column.
function ChoiceSelect<Value extends string>({ label, value, choices, on_change }: ChoiceSelectProps<Value>) {
  return (
    <select value={value} onChange={(event) => on_change(event.currentTarget.value as Value)} aria-label={label}>
      {choices.map((choice) => (
        <option key={choice.value} value={choice.value}>
          {choice.label}
        </option>
      ))}
    </select>
  )
}

interface DatePointSelectProps {
  label: string
  point: DatePoint
  on_change: (point: DatePoint) => void
}

// One end of a range: now, or the start or end of a day, week, month or year.
function DatePointSelect({ label, point, on_change }: DatePointSelectProps) {
  return (
    <select value={point} onChange={(event) => on_change(event.currentTarget.value as DatePoint)} aria-label={label}>
      {DATE_POINTS.map((each) => (
        <option key={each} value={each}>
          {date_point_label(each)}
        </option>
      ))}
    </select>
  )
}

// ============================================================================
// Task detail sections
// ============================================================================

interface DetailSectionsEditorProps {
  order: TaskDetailSection[]
  hidden: string[]
  tag_groups: TagGroup[]
  on_change_order: (order: TaskDetailSection[]) => void
  on_change_hidden: (hidden: string[]) => void
}

interface DetailSectionRow {
  section: TaskDetailSection
  name: string
}

// Each section of a task's details with a switch to show it, moved up or down by its grip; none can be removed.
function DetailSectionsEditor({ order, hidden, tag_groups, on_change_order, on_change_hidden }: DetailSectionsEditorProps) {
  function set_shown(section: TaskDetailSection, is_shown: boolean): void {
    const others = hidden.filter((each) => each !== section)
    on_change_hidden(is_shown ? others : [...others, section])
  }

  const rows = order.map((section): DetailSectionRow => ({ section, name: detail_section_name(section, tag_groups) }))
  const columns: TableColumn<DetailSectionRow>[] = [
    { label: 'Section', card_label: false, cell: (row) => row.name },
    {
      label: 'Shown',
      width: 112,
      cell: (row) => <Switch label={`Show ${row.name}`} checked={!hidden.includes(row.section)} on_change={(is_shown) => set_shown(row.section, is_shown)} />
    }
  ]

  return (
    <ListTable<DetailSectionRow>
      caption="Task detail sections"
      columns={columns}
      rows={rows}
      row_key={(row) => row.section}
      row_label={(row) => row.name}
      on_reorder={(next) => on_change_order(next.map((row) => row.section))}
    />
  )
}

// ============================================================================
// Relationships
// ============================================================================

interface RelationshipsEditorProps {
  relationships: TaskRelationship[]
  tasks: Task[]
  on_change: (relationships: TaskRelationship[]) => void
}

// The kinds of links tasks can have, each named from both ends, in the order a task's details offer them.
function RelationshipsEditor({ relationships, tasks, on_change }: RelationshipsEditorProps) {
  function update(id: string, change: Partial<TaskRelationship>): void {
    on_change(relationships.map((relationship) => (relationship.id === id ? { ...relationship, ...change } : relationship)))
  }

  function add(): void {
    on_change([...relationships, { id: crypto.randomUUID(), name: 'Depends on', inverse_name: 'Needed by', waiter: 'first' }])
  }

  // Taking out a relationship in use takes its links off every task, so that asks first.
  function remove(relationship: TaskRelationship): void {
    const count = tasks.reduce((total, task) => total + task.links.filter((link) => link.relationship_id === relationship.id).length, 0)
    if (count > 0 && !window.confirm(`Remove "${relationship.name}" and its ${count} ${count === 1 ? 'link' : 'links'} between tasks?`)) return
    on_change(relationships.filter((each) => each.id !== relationship.id))
  }

  const columns: TableColumn<TaskRelationship>[] = [
    {
      label: 'A … B',
      cell: (relationship) => (
        <CommitInput value={relationship.name} on_commit={(event) => update(relationship.id, { name: event.currentTarget.value.trim() || relationship.name })} aria-label="Name" />
      )
    },
    {
      label: 'B … A',
      cell: (relationship) => (
        <CommitInput
          value={relationship.inverse_name}
          on_commit={(event) => update(relationship.id, { inverse_name: event.currentTarget.value.trim() || relationship.inverse_name })}
          aria-label="Inverse name"
        />
      )
    },
    {
      label: 'Depends',
      width: 240,
      cell: (relationship) => (
        <select value={relationship.waiter} onChange={(event) => update(relationship.id, { waiter: event.currentTarget.value as TaskRelationship['waiter'] })} aria-label="Which task depends on the other">
          <option value="none">Neither depends on the other</option>
          <option value="first">A depends on B</option>
          <option value="second">B depends on A</option>
        </select>
      )
    }
  ]

  return (
    <ListTable<TaskRelationship>
      caption="Relationships"
      columns={columns}
      rows={relationships}
      row_key={(relationship) => relationship.id}
      row_label={(relationship) => relationship.name}
      on_reorder={(next) => on_change(next)}
      on_remove={remove}
      on_add={add}
      add_label="Add relationship"
    />
  )
}

// ============================================================================
// Tag colours
// ============================================================================

interface TagColorsEditorProps {
  colors: string[]
  on_change: (colors: string[]) => void
}

interface TagColorRow {
  index: number
  color: string
}

const HEX_COLOR = /^#[0-9a-f]{6}$/i

// The swatches the tag dialog offers, in the order shown here; tags keep their colour when its swatch is changed or removed.
function TagColorsEditor({ colors, on_change }: TagColorsEditorProps) {
  // A code that is not #rrggbb is put back to the colour it replaced.
  function update(index: number, input: HTMLInputElement): void {
    const color = input.value.trim()
    if (HEX_COLOR.test(color)) on_change(colors.map((each, at) => (at === index ? color.toLowerCase() : each)))
    else input.value = colors[index]!
  }

  const rows = colors.map((color, index): TagColorRow => ({ index, color }))
  const columns: TableColumn<TagColorRow>[] = [
    {
      label: 'Swatch',
      width: 96,
      cell: (row) => <input type="color" value={row.color} onChange={(event) => update(row.index, event.currentTarget)} aria-label="Colour" />
    },
    {
      label: 'Code',
      cell: (row) => <CommitInput className="tag_color_hex" value={row.color} on_commit={(event) => update(row.index, event.currentTarget)} aria-label="Colour code" />
    }
  ]

  return (
    <ListTable<TagColorRow>
      caption="Tag colours"
      columns={columns}
      rows={rows}
      row_key={(row) => `${row.index}-${row.color}`}
      row_label={(row) => row.color}
      on_reorder={(next) => on_change(next.map((row) => row.color))}
      on_remove={(row) => on_change(colors.filter((_each, at) => at !== row.index))}
      on_add={() => on_change([...colors, '#64748b'])}
      add_label="Add colour"
    />
  )
}

// ============================================================================
// Durations
// ============================================================================

interface DurationsEditorProps {
  durations: TaskDuration[]
  on_change: (durations: TaskDuration[]) => void
}

const DURATION_UNIT_NAMES: Record<(typeof DURATION_UNITS)[number], string> = {
  months: 'Months',
  weeks: 'Weeks',
  days: 'Days',
  hours: 'Hours',
  minutes: 'Minutes'
}

// The gaps the Duration list in a task's details offers, in the order shown here.
function DurationsEditor({ durations, on_change }: DurationsEditorProps) {
  function update(id: string, change: Partial<TaskDuration>): void {
    on_change(durations.map((duration) => (duration.id === id ? { ...duration, ...change } : duration)))
  }

  function add(): void {
    on_change([...durations, task_duration(crypto.randomUUID(), { days: 1 })])
  }

  // Widths are shares of the table's width, summing to the narrowest the Settings page draws it, so it never scrolls sideways.
  const columns: TableColumn<TaskDuration>[] = [
    ...DURATION_UNITS.map(
      (unit): TableColumn<TaskDuration> => ({
        label: DURATION_UNIT_NAMES[unit],
        id: unit,
        width: 56,
        cell: (duration) => (
          <CommitInput
            type="number"
            min="0"
            step="1"
            value={duration[unit]}
            on_commit={(event) => update(duration.id, { [unit]: Math.max(0, Math.round(Number(event.currentTarget.value) || 0)) })}
            aria-label={unit}
          />
        )
      })
    ),
    { label: 'Shown as', width: 96, cell: (duration) => duration_label(duration) }
  ]

  return (
    <ListTable<TaskDuration>
      caption="Durations"
      columns={columns}
      rows={durations}
      row_key={(duration) => duration.id}
      row_label={(duration) => duration_label(duration)}
      on_reorder={(next) => on_change(next)}
      on_remove={(duration) => on_change(durations.filter((each) => each.id !== duration.id))}
      on_add={add}
      add_label="Add duration"
    />
  )
}

// ============================================================================
// New filter group
// ============================================================================

function NewGroupForm({ on_add }: { on_add: (name: string, is_rule: boolean) => void }) {
  const [new_group_name, set_new_group_name] = useState('')
  const [is_new_group_rule, set_is_new_group_rule] = useState(false)

  function submit_new_group(event: FormEvent): void {
    event.preventDefault()
    const name = new_group_name.trim()
    if (!name) return

    on_add(name, is_new_group_rule)
    set_new_group_name('')
  }

  return (
    <form onSubmit={submit_new_group}>
      <SettingRow
        label="New filter group"
        hint="Adds a section to the sidebar with its own tags."
      >
        <input
          value={new_group_name}
          onChange={(event) => set_new_group_name(event.currentTarget.value)}
          placeholder="Group name"
          aria-label="New filter group"
        />
        <select
          value={is_new_group_rule ? 'rule' : 'plain'}
          onChange={(event) => set_is_new_group_rule(event.currentTarget.value === 'rule')}
          aria-label="New filter group type"
        >
          <option value="plain">Plain tags</option>
          <option value="rule">Rule tags</option>
        </select>
        <button type="submit">Add</button>
      </SettingRow>
    </form>
  )
}

// ============================================================================
// Saved groupings
// ============================================================================

interface SavedGroupingsProps {
  groupings: Record<string, TaskGrouping>
  tags: Tag[]
  tag_groups: TagGroup[]
  on_change: (groupings: Record<string, TaskGrouping>) => void
}

// The views and tag selections with a grouping of their own, each of which can be changed or sent back to the default.
function SavedGroupings({ groupings, tags, tag_groups, on_change }: SavedGroupingsProps) {
  const entries = Object.entries(groupings)
  if (entries.length === 0) return <p className="setting-hint">No view has a grouping of its own yet.</p>

  return (
    <>
      {entries.map(([key, grouping]) => {
        const title = view_title(view_of_key(key), tags)
        return (
          <SettingRow key={key} label={title}>
            <select value={grouping} onChange={(event) => on_change({ ...groupings, [key]: event.currentTarget.value as TaskGrouping })} aria-label={`Grouping for ${title}`}>
              {grouping_choices(tag_groups, tags).map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
            </select>
            <span className="row-actions">
              <button
                className="icon remove"
                onClick={() => on_change(Object.fromEntries(entries.filter(([each_key]) => each_key !== key)))}
                aria-label={`Use the default grouping for ${title}`}
                title="Use the default grouping"
              >
                ×
              </button>
            </span>
          </SettingRow>
        )
      })}
    </>
  )
}

// ============================================================================
// Saved layouts
// ============================================================================

interface SavedLayoutsProps {
  layouts: Record<string, ViewLayout>
  tags: Tag[]
  on_change: (layouts: Record<string, ViewLayout>) => void
}

// The views and tag selections with a layout of their own, each of which can be changed or sent back to the default.
function SavedLayouts({ layouts, tags, on_change }: SavedLayoutsProps) {
  const entries = Object.entries(layouts)
  if (entries.length === 0) return <p className="setting-hint">No view has a layout of its own yet.</p>

  return (
    <>
      {entries.map(([key, layout]) => {
        const title = view_title(view_of_key(key), tags)
        return (
          <SettingRow key={key} label={title}>
            <select
              value={layout.layout}
              onChange={(event) => on_change({ ...layouts, [key]: { ...layout, layout: event.currentTarget.value as TaskLayout } })}
              aria-label={`Layout for ${title}`}
            >
              {TASK_LAYOUT_CHOICES.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
            </select>
            <span className="row-actions">
              <button
                className="icon remove"
                onClick={() => on_change(Object.fromEntries(entries.filter(([each_key]) => each_key !== key)))}
                aria-label={`Use the default layout for ${title}`}
                title="Use the default layout"
              >
                ×
              </button>
            </span>
          </SettingRow>
        )
      })}
    </>
  )
}
