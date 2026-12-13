import { useState, type FormEvent } from 'react'

import { CommitInput, Select, Switch } from '@x-tech-laboratories/x-app/web/react/controls'
import { RowActions, SettingRow, Stack, moved, type SettingsCategory } from '@x-tech-laboratories/x-app/web/react/layout'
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
  { value: '[]', label: 'Both ends included' },
  { value: '[)', label: 'Start included' },
  { value: '(]', label: 'End included' },
  { value: '()', label: 'Neither end included' }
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
                hint="How Enter reads tags, dates and repeats out of what you typed; the rest becomes the title."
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
                hint="The headings a view puts its tasks under when no grouping is saved for it. Upcoming always goes by date."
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
                hint="How typing in the bar filters tasks; words a syntax does not know are looked for in titles and notes."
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
              <SettingRow label="Delete old history" hint="Deletes versions older than the period below on every device. Each task keeps its newest version." as_label>
                <Switch label="Delete old history" checked={history_days > 0} on_change={(on) => void set_setting('history_days', on ? 365 : 0)} />
              </SettingRow>
              <SettingRow label="Days of history to keep" hint="A deleted task can be restored only while its last version is kept." as_label>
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

  function move(from: number, to: number): void {
    on_change(moved(options, from, to))
  }

  function add(): void {
    on_change([...options, { id: crypto.randomUUID(), name: 'New option', mode: 'days', days: 7, rule: '' }])
  }

  return (
    <>
      {options.map((option, index) => (
        <div key={option.id} className="setting-row reschedule_option">
          <CommitInput
            value={option.name}
            on_commit={(event) => update(option.id, { name: event.currentTarget.value.trim() || option.name })}
            aria-label="Option name"
          />
          <select
            value={option.mode}
            onChange={(event) => update(option.id, { mode: event.currentTarget.value as RescheduleOption['mode'] })}
            aria-label="Option kind"
          >
            <option value="days">Days from today</option>
            <option value="rule">Repeat rule</option>
          </select>
          {option.mode === 'days' ? (
            <CommitInput
              type="number"
              min="0"
              step="1"
              className="input-xs"
              value={option.days}
              on_commit={(event) => update(option.id, { days: Math.max(0, Math.round(Number(event.currentTarget.value) || 0)) })}
              aria-label="Days from today"
            />
          ) : (
            <button className="recurrence_button reschedule_rule" onClick={() => set_picking_rule_id(option.id)}>
              {(option.rule && describe_rule(option.rule, rule_format(null))) || 'Choose a rule'}
            </button>
          )}
          <RowActions
            index={index}
            count={options.length}
            remove_label={`Remove ${option.name}`}
            on_move={move}
            on_remove={() => on_change(options.filter((each) => each.id !== option.id))}
          />
        </div>
      ))}

      <button className="fit-content" onClick={add}>
        Add option
      </button>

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

  return (
    <>
      {ranges.map((range, index) => (
        <div key={range.id} className="setting-row reschedule_option date_range">
          <CommitInput value={range.name} on_commit={(event) => update(range.id, { name: event.currentTarget.value.trim() || range.name })} aria-label="Range name" />
          <select value={range.comparison} onChange={(event) => update(range.id, { comparison: event.currentTarget.value as DateComparison })} aria-label="Comparison">
            {RANGE_COMPARISON_CHOICES.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          {range.comparison !== 'is_before' && <DatePointSelect label="From" point={range.from} on_change={(from) => update(range.id, { from })} />}
          {range.comparison === 'is_between' && 'and'}
          {range.comparison !== 'is_after' && <DatePointSelect label="To" point={range.to} on_change={(to) => update(range.id, { to })} />}
          {range.comparison === 'is_between' && (
            <select value={range.inclusivity} onChange={(event) => update(range.id, { inclusivity: event.currentTarget.value as Inclusivity })} aria-label="Ends">
              {RANGE_INCLUSIVITY_CHOICES.map(({ value, label }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          )}
          <select value={range.split} onChange={(event) => update(range.id, { split: event.currentTarget.value as DateRangeSplit })} aria-label="Headings">
            {RANGE_SPLIT_CHOICES.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <RowActions
            index={index}
            count={ranges.length}
            remove_label={`Remove ${range.name}`}
            on_move={(from, to) => on_change(moved(ranges, from, to))}
            on_remove={() => on_change(ranges.filter((each) => each.id !== range.id))}
          />
        </div>
      ))}

      <button className="fit-content" onClick={add}>
        Add range
      </button>
    </>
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

// Each section of a task's details with a switch to show it and buttons to move it up or down.
function DetailSectionsEditor({ order, hidden, tag_groups, on_change_order, on_change_hidden }: DetailSectionsEditorProps) {
  function set_shown(section: TaskDetailSection, is_shown: boolean): void {
    const others = hidden.filter((each) => each !== section)
    on_change_hidden(is_shown ? others : [...others, section])
  }

  return (
    <>
      {order.map((section, index) => {
        const name = detail_section_name(section, tag_groups)
        return (
          <div key={section} className="setting-row reschedule_option">
            <span className="detail_section_name">{name}</span>
            <Switch label={`Show ${name}`} checked={!hidden.includes(section)} on_change={(is_shown) => set_shown(section, is_shown)} />
            <RowActions index={index} count={order.length} remove_label="" on_move={(from, to) => on_change_order(moved(order, from, to))} />
          </div>
        )
      })}
    </>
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

  function move(from: number, to: number): void {
    on_change(moved(relationships, from, to))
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

  return (
    <>
      {relationships.map((relationship, index) => (
        <div key={relationship.id} className="setting-row reschedule_option">
          <div className="relationship_names">
            A
            <CommitInput
              value={relationship.name}
              on_commit={(event) => update(relationship.id, { name: event.currentTarget.value.trim() || relationship.name })}
              aria-label="Name"
            />
            B, and B
            <CommitInput
              value={relationship.inverse_name}
              on_commit={(event) => update(relationship.id, { inverse_name: event.currentTarget.value.trim() || relationship.inverse_name })}
              aria-label="Inverse name"
            />
            A
          </div>
          <select
            value={relationship.waiter}
            onChange={(event) => update(relationship.id, { waiter: event.currentTarget.value as TaskRelationship['waiter'] })}
            aria-label="Which task depends on the other"
          >
            <option value="none">Neither depends on the other</option>
            <option value="first">A depends on B</option>
            <option value="second">B depends on A</option>
          </select>
          <RowActions
            index={index}
            count={relationships.length}
            remove_label={`Remove ${relationship.name}`}
            on_move={move}
            on_remove={() => remove(relationship)}
          />
        </div>
      ))}

      <button className="fit-content" onClick={add}>
        Add relationship
      </button>
    </>
  )
}

// ============================================================================
// Tag colours
// ============================================================================

interface TagColorsEditorProps {
  colors: string[]
  on_change: (colors: string[]) => void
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

  function move(from: number, to: number): void {
    on_change(moved(colors, from, to))
  }

  return (
    <>
      {colors.map((color, index) => (
        <div key={`${index}-${color}`} className="setting-row reschedule_option">
          <input type="color" className="tag_color_custom" value={color} onChange={(event) => update(index, event.currentTarget)} aria-label="Colour" />
          <CommitInput
            className="tag_color_hex"
            value={color}
            on_commit={(event) => update(index, event.currentTarget)}
            aria-label="Colour code"
          />
          <RowActions
            index={index}
            count={colors.length}
            remove_label={`Remove ${color}`}
            on_move={move}
            on_remove={() => on_change(colors.filter((_each, at) => at !== index))}
          />
        </div>
      ))}

      <button className="fit-content" onClick={() => on_change([...colors, '#64748b'])}>
        Add colour
      </button>
    </>
  )
}

// ============================================================================
// Durations
// ============================================================================

interface DurationsEditorProps {
  durations: TaskDuration[]
  on_change: (durations: TaskDuration[]) => void
}

const DURATION_UNIT_SHORT_NAMES: Record<(typeof DURATION_UNITS)[number], string> = {
  months: 'mo',
  weeks: 'wk',
  days: 'd',
  hours: 'h',
  minutes: 'min'
}

// The gaps the Duration list in a task's details offers, in the order shown here.
function DurationsEditor({ durations, on_change }: DurationsEditorProps) {
  function update(id: string, change: Partial<TaskDuration>): void {
    on_change(durations.map((duration) => (duration.id === id ? { ...duration, ...change } : duration)))
  }

  function move(from: number, to: number): void {
    on_change(moved(durations, from, to))
  }

  function add(): void {
    on_change([...durations, task_duration(crypto.randomUUID(), { days: 1 })])
  }

  return (
    <>
      {durations.map((duration, index) => (
        <div key={duration.id} className="setting-row reschedule_option">
          {DURATION_UNITS.map((unit) => (
            <label key={unit} className="duration_amount">
              <CommitInput
                type="number"
                min="0"
                step="1"
                className="input-xs"
                value={duration[unit]}
                on_commit={(event) => update(duration.id, { [unit]: Math.max(0, Math.round(Number(event.currentTarget.value) || 0)) })}
                aria-label={unit}
              />
              <span>{DURATION_UNIT_SHORT_NAMES[unit]}</span>
            </label>
          ))}
          <span className="duration_preview">{duration_label(duration)}</span>
          <RowActions
            index={index}
            count={durations.length}
            remove_label={`Remove ${duration_label(duration)}`}
            on_move={move}
            on_remove={() => on_change(durations.filter((each) => each.id !== duration.id))}
          />
        </div>
      ))}

      <button className="fit-content" onClick={add}>
        Add duration
      </button>
    </>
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
        hint="Adds a section to the sidebar with its own tags: plain tags given by hand, such as Context, or rule tags that apply themselves, such as Overdue."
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
