import { useState, type FocusEvent, type FormEvent } from 'react'

import { ColorPicker, NumberField, TreePicker } from '@x-tech-laboratories/x-app/web/react/controls'
import { Dialog } from '@x-tech-laboratories/x-app/web/react/dialog'
import { EmojiField } from '@x-tech-laboratories/x-app/web/react/emoji_picker'

import { EMPTY_RULE, type CalendarUnit, type DateCondition, type DateTest, type LinkDirection, type LinkTarget, type RepeatsCondition, type RuleCondition, type RuleDateField, type Tag, type TagGroup, type TagHolder, type TagRule, type Task } from '../shared/tasks.ts'
import type { TaskRelationship } from '../shared/settings.ts'
import {
  CONDITION_CHOICES, DATE_FIELD_CHOICES, date_test_choices, default_condition, has_tag_of, LEVEL_CHOICES, level_test_of, offered_kind, rule_matches, rule_refers_to,
  TAG_CHOICES, TAG_HOLDER_CHOICES, with_date_field, with_has_tag, with_level_test, with_tag_kind, type LevelRowCondition, type LevelTest, type OfferedKind, type TagCondition
} from './rules.ts'
import { subtree_ids } from '@x-tech-laboratories/x-app/web/tree'
import { chain_tag_ids_of, tag_path } from './views.ts'

// ============================================================================
// Choices
// ============================================================================

const REPEAT_CHOICES = ['yes', 'no', 'every'] as const

const CALENDAR_UNITS: CalendarUnit[] = ['days', 'weeks', 'months', 'years']

// The most units a condition can count.
const MOST_UNITS = 9999

// ============================================================================
// Condition row
// ============================================================================

// What every condition row reads its choices from.
interface ConditionChoices {
  tags: Tag[]
  groups: TagGroup[]
  tasks: Task[]
  relationships: TaskRelationship[]
  // The rule filters a rule filter condition may name: never the one being edited, nor one that names it back.
  rule_filters: Tag[]
}

interface ConditionRowProps extends ConditionChoices {
  condition: RuleCondition
  on_change: (condition: RuleCondition) => void
  on_remove: () => void
}

// A yes-or-no condition shown as a two-way choice.
function TwoWaySelect({ value, labels, label, on_change }: { value: boolean; labels: [string, string]; label?: string; on_change: (value: boolean) => void }) {
  return (
    <select value={value ? 'yes' : 'no'} onChange={(event) => on_change(event.currentTarget.value === 'yes')} aria-label={label}>
      <option value="yes">{labels[0]}</option>
      <option value="no">{labels[1]}</option>
    </select>
  )
}

// Whose tags a tag condition reads; one saved without a choice reads the task's and those above it.
function TagHolderSelect({ value, on_change }: { value: TagHolder | undefined; on_change: (held_by: TagHolder) => void }) {
  return (
    <select value={value ?? 'task_or_above'} onChange={(event) => on_change(event.currentTarget.value as TagHolder)} aria-label="Held by">
      {TAG_HOLDER_CHOICES.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
    </select>
  )
}

// Whether a tag is there, which tag it is, and on which task.
function TagControls({ condition, on_change, tags, groups }: { condition: TagCondition; on_change: (condition: TagCondition) => void; tags: Tag[]; groups: TagGroup[] }) {
  const plain_tags = tags.filter((tag) => !tag.rule)
  const plain_groups = groups.filter((group) => !group.is_rule)

  return (
    <>
      <TwoWaySelect value={has_tag_of(condition)} labels={['has', 'does not have']} label="Has tag" on_change={(has_tag) => on_change(with_has_tag(condition, has_tag))} />
      <select value={condition.kind} onChange={(event) => on_change(with_tag_kind(condition, event.currentTarget.value as TagCondition['kind'], tags, groups))} aria-label="Which tag">
        {TAG_CHOICES.map(({ kind, label }) => <option key={kind} value={kind}>{label}</option>)}
      </select>
      {condition.kind === 'group' && (
        <select value={condition.group_id} onChange={(event) => on_change({ ...condition, group_id: event.currentTarget.value })} aria-label="Filter group">
          {!plain_groups.some((group) => group.id === condition.group_id) && <option value={condition.group_id}>Deleted group</option>}
          {plain_groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
        </select>
      )}
      {condition.kind === 'tag' && (
        <select value={condition.tag_id} onChange={(event) => on_change({ ...condition, tag_id: event.currentTarget.value })} aria-label="Tag">
          {!plain_tags.some((tag) => tag.id === condition.tag_id) && <option value={condition.tag_id}>Deleted tag</option>}
          {plain_tags.map((tag) => <option key={tag.id} value={tag.id}>{tag_path(tag, tags)}</option>)}
        </select>
      )}
      <TagHolderSelect value={condition.held_by} on_change={(held_by) => on_change({ ...condition, held_by })} />
    </>
  )
}

// Where a task sits in the tree, with a number for the tests that compare its level.
function LevelControls({ condition, on_change }: { condition: LevelRowCondition; on_change: (condition: LevelRowCondition) => void }) {
  const takes_level = condition.kind === 'level' && ['at', 'at_least', 'at_most'].includes(condition.when)

  return (
    <>
      <select value={level_test_of(condition)} onChange={(event) => on_change(with_level_test(condition, event.currentTarget.value as LevelTest))} aria-label="Level condition">
        {LEVEL_CHOICES.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
      </select>
      {takes_level && (
        <>
          <input
            className="input-xs"
            type="number"
            min="1"
            value={condition.level}
            onChange={(event) => on_change({ ...condition, level: Math.max(1, Math.floor(Number(event.currentTarget.value)) || 1) })}
            aria-label="Level"
          />
          <span className="rule_unit">(1 is top level)</span>
        </>
      )}
    </>
  )
}

// A number of days, weeks, months or years; where any number will do, an empty or zero one is null.
function LengthField({ label, count, unit, allow_any = false, on_change }: {
  label: string
  count: number | null
  unit: CalendarUnit
  allow_any?: boolean
  on_change: (count: number | null, unit: CalendarUnit) => void
}) {
  // NumberField takes no placeholder of its own and remakes its input for each value, so the input is given one after every render.
  function set_placeholder(holder: HTMLSpanElement | null): void {
    if (holder && allow_any) holder.querySelector('input')!.placeholder = 'any'
  }

  // NumberField remakes its input only for a new value, so an entry that leaves the value as it was is put back here.
  function show_saved_count(event: FocusEvent<HTMLSpanElement>): void {
    if (event.target instanceof HTMLInputElement) event.target.value = String(count ?? '')
  }

  return (
    <span ref={set_placeholder} onBlur={show_saved_count}>
      <NumberField
        label={label}
        bare
        value={count}
        min={allow_any ? 0 : 1}
        max={MOST_UNITS}
        unit={unit}
        units={CALENDAR_UNITS}
        on_change={(typed) => on_change(Math.round(typed ?? 0) || (allow_any ? null : 1), unit)}
        on_unit_change={(chosen) => on_change(count, chosen as CalendarUnit)}
      />
    </span>
  )
}

// Which date, which test, and for a test within so many units, how many of which.
function DateControls({ condition, on_change }: { condition: DateCondition; on_change: (condition: DateCondition) => void }) {
  const takes_length = condition.when === 'within_next' || condition.when === 'within_past'

  return (
    <>
      <select value={condition.field} onChange={(event) => on_change(with_date_field(condition, event.currentTarget.value as RuleDateField))} aria-label="Date">
        {DATE_FIELD_CHOICES.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
      </select>
      <select value={condition.when} onChange={(event) => on_change({ ...condition, when: event.currentTarget.value as DateTest })} aria-label="Date test">
        {date_test_choices(condition.field).map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
      </select>
      {takes_length && <LengthField label="Length" count={condition.count} unit={condition.unit} on_change={(count, unit) => on_change({ ...condition, count: count ?? 1, unit })} />}
    </>
  )
}

function RepeatsControls({ condition, on_change }: { condition: RepeatsCondition; on_change: (condition: RepeatsCondition) => void }) {
  function choose(when: RepeatsCondition['when']): void {
    on_change(when === 'every' ? { kind: 'repeats', when, count: null, unit: 'weeks' } : { kind: 'repeats', when })
  }

  return (
    <>
      <select value={condition.when} onChange={(event) => choose(event.currentTarget.value as RepeatsCondition['when'])} aria-label="Repeats">
        {REPEAT_CHOICES.map((value) => <option key={value} value={value}>{value}</option>)}
      </select>
      {condition.when === 'every' && <LengthField label="Interval" count={condition.count} unit={condition.unit} allow_any on_change={(count, unit) => on_change({ ...condition, count, unit })} />}
    </>
  )
}

// Each relationship read either way, or once when both its names are the same.
function link_side_choices(relationships: TaskRelationship[]): { value: string; label: string }[] {
  return relationships.flatMap((relationship) =>
    relationship.name === relationship.inverse_name
      ? [{ value: `${relationship.id}:either`, label: relationship.name }]
      : [
          { value: `${relationship.id}:forward`, label: relationship.name },
          { value: `${relationship.id}:inverse`, label: relationship.inverse_name }
        ]
  )
}

function MatchSelect({ value, on_change }: { value: TagRule['match']; on_change: (match: TagRule['match']) => void }) {
  return (
    <select value={value} onChange={(event) => on_change(event.currentTarget.value as TagRule['match'])} aria-label="Match">
      <option value="all">all</option>
      <option value="any">any</option>
    </select>
  )
}

function ConditionRow({ condition, on_change, on_remove, ...choices }: ConditionRowProps) {
  const { tags, groups, tasks, relationships, rule_filters } = choices
  function controls() {
    switch (condition.kind) {
      case 'status':
        return <TwoWaySelect value={condition.is_done} labels={['is done', 'is not done']} on_change={(is_done) => on_change({ ...condition, is_done })} />
      case 'tag':
      case 'group':
      case 'tagged':
        return <TagControls condition={condition} on_change={on_change} tags={tags} groups={groups} />
      case 'date':
        return <DateControls condition={condition} on_change={on_change} />
      case 'repeats':
        return <RepeatsControls condition={condition} on_change={on_change} />
      case 'filter':
        return (
          <>
            <TwoWaySelect value={condition.is_match} labels={['matches', 'does not match']} on_change={(is_match) => on_change({ ...condition, is_match })} />
            <select value={condition.tag_id} onChange={(event) => on_change({ ...condition, tag_id: event.currentTarget.value })} aria-label="Rule filter">
              {!rule_filters.some((tag) => tag.id === condition.tag_id) && <option value={condition.tag_id}>{condition.tag_id === '' ? 'No rule filters yet' : 'Deleted or looping filter'}</option>}
              {rule_filters.map((tag) => (
                <option key={tag.id} value={tag.id}>
                  {tag_path(tag, tags)}
                </option>
              ))}
            </select>
          </>
        )
      case 'level':
      case 'subtask':
      case 'open_subtasks':
        return <LevelControls condition={condition} on_change={on_change} />
      case 'link': {
        const link_condition = condition
        const side = condition.relationship_id === '' ? '' : `${condition.relationship_id}:${condition.direction}`
        const side_choices = link_side_choices(relationships)

        function choose_side(value: string): void {
          const [relationship_id = '', direction = 'either'] = value.split(':')
          on_change({ ...link_condition, relationship_id, direction: direction as LinkDirection })
        }

        return (
          <>
            <TwoWaySelect value={condition.has_link} labels={['has', 'has no']} on_change={(has_link) => on_change({ ...condition, has_link })} />
            <select value={side} onChange={(event) => choose_side(event.currentTarget.value)} aria-label="Relationship">
              <option value="">any relationship</option>
              {side !== '' && !side_choices.some((choice) => choice.value === side) && <option value={side}>Deleted relationship</option>}
              {side_choices.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
            </select>
            <select value={condition.target} onChange={(event) => on_change({ ...condition, target: event.currentTarget.value as LinkTarget, task_id: '' })} aria-label="Linked task">
              <option value="any">any task</option>
              <option value="open">an open task</option>
              <option value="task">a chosen task</option>
            </select>
            {condition.target === 'task' && (
              <TreePicker
                label="Task"
                items={tasks}
                name_of={(task) => task.title}
                value={condition.task_id}
                placeholder={condition.task_id === '' ? 'Choose a task…' : 'Deleted task'}
                on_change={(task_id) => on_change({ ...condition, task_id })}
              />
            )}
          </>
        )
      }
      case 'title':
        return (
          <input
            className="rule_text"
            value={condition.text}
            onChange={(event) => on_change({ ...condition, text: event.currentTarget.value })}
            placeholder="Text"
            aria-label="Title text"
          />
        )
      case 'nested':
        return (
          <>
            <span className="rule_unit">matching</span>
            <MatchSelect value={condition.match} on_change={(match) => on_change({ ...condition, match })} />
            <span className="rule_unit">of</span>
          </>
        )
    }
  }

  return (
    <li className="rule_condition">
      <div className="rule_controls">
        <select
          value={offered_kind(condition.kind)}
          onChange={(event) => on_change(default_condition(event.currentTarget.value as OfferedKind, tags, groups, rule_filters))}
          aria-label="Condition"
        >
          {CONDITION_CHOICES.map(({ kind, label }) => <option key={kind} value={kind}>{label}</option>)}
        </select>
        {controls()}
      </div>
      <button type="button" className="icon remove" onClick={on_remove} aria-label="Remove condition">
        ×
      </button>
      {condition.kind === 'nested' && (
        <div className="rule_nested">
          <ConditionList rule={condition} on_change={(rule) => on_change({ ...condition, ...rule })} {...choices} />
        </div>
      )}
    </li>
  )
}

// ============================================================================
// Condition list
// ============================================================================

interface ConditionListProps extends ConditionChoices {
  rule: TagRule
  on_change: (rule: TagRule) => void
}

// A rule's conditions, each a row, with buttons to add a condition or a nested group of them.
function ConditionList({ rule, on_change, ...choices }: ConditionListProps) {
  function change_condition(index: number, condition: RuleCondition): void {
    on_change({ match: rule.match, conditions: rule.conditions.map((each, at) => (at === index ? condition : each)) })
  }

  function remove_condition(index: number): void {
    on_change({ match: rule.match, conditions: rule.conditions.filter((_each, at) => at !== index) })
  }

  function add_condition(kind: OfferedKind): void {
    on_change({ match: rule.match, conditions: [...rule.conditions, default_condition(kind, choices.tags, choices.groups, choices.rule_filters)] })
  }

  return (
    <>
      <ul className="rule_conditions">
        {rule.conditions.map((condition, index) => (
          <ConditionRow
            key={index}
            condition={condition}
            on_change={(changed) => change_condition(index, changed)}
            on_remove={() => remove_condition(index)}
            {...choices}
          />
        ))}
      </ul>
      {rule.conditions.length === 0 && <p className="setting-hint">With no conditions, every task matches.</p>}

      <div className="rule_add">
        <button type="button" onClick={() => add_condition('status')}>Add condition</button>
        <button type="button" onClick={() => add_condition('nested')}>Add group</button>
      </div>
    </>
  )
}

// ============================================================================
// Filter dialog
// ============================================================================

const FORM_ID = 'filter_dialog_form'

interface FilterDialogProps {
  heading: string
  name: string
  // The tag's rule, or null for a plain tag, which is only named here.
  rule: TagRule | null
  color: string | null
  icon: string | null
  shows_on_rows: boolean
  // The preset colours offered as swatches.
  swatches: string[]
  // The tag being edited, or null for a new one.
  tag_id: string | null
  tags: Tag[]
  groups: TagGroup[]
  tasks: Task[]
  relationships: TaskRelationship[]
  on_save: (name: string, rule: TagRule | null, color: string | null, icon: string | null, shows_on_rows: boolean) => void
  on_close: () => void
}

// Names a tag, gives it a colour and an icon and, for a rule tag, lists the conditions a task must meet to carry it, with a live count of the tasks it covers.
export function FilterDialog({ heading, name, rule, color, icon, shows_on_rows, swatches, tag_id, tags, groups, tasks, relationships, on_save, on_close }: FilterDialogProps) {
  const [name_draft, set_name_draft] = useState(name)
  const [color_draft, set_color_draft] = useState(color)
  const [icon_draft, set_icon_draft] = useState(icon)
  const [shows_on_rows_draft, set_shows_on_rows_draft] = useState(shows_on_rows)
  const [rule_draft, set_rule_draft] = useState(rule ?? EMPTY_RULE)


  const is_rule = rule !== null
  // A rule cannot test for its own tag or the tags below it.
  const own_ids = tag_id ? subtree_ids(tag_id, tags) : new Set<string>()
  const condition_tags = tags.filter((tag) => !own_ids.has(tag.id))
  const rule_filters = tags.filter((tag) => tag.rule && tag.id !== tag_id && !(tag_id && rule_refers_to(tag.rule, tag_id, tags)))
  const hand_count = tag_id ? tasks.filter((task) => task.tag_ids.includes(tag_id)).length : 0
  const match_count = tasks.filter((task) => rule_matches(rule_draft, task, tasks, chain_tag_ids_of(task, tasks), tags)).length

  function save(event: FormEvent): void {
    event.preventDefault()
    const trimmed_name = name_draft.trim()
    if (!trimmed_name) return
    on_save(trimmed_name, is_rule ? rule_draft : null, color_draft, icon_draft, shows_on_rows_draft)
    on_close()
  }

  function count_text(): string | null {
    if (is_rule) return match_count === 1 ? '1 task matches' : `${match_count} tasks match`
    if (!tag_id) return null
    return hand_count === 1 ? '1 task has this tag' : `${hand_count} tasks have this tag`
  }

  return (
    <Dialog
      title={heading}
      on_close={on_close}
      class_name={is_rule ? 'rule_dialog' : undefined}
      buttons={
        <>
          <span className="muted dialog_count">{count_text()}</span>
          <button type="button" onClick={on_close}>Cancel</button>
          <button type="submit" form={FORM_ID} className="accent solid" disabled={!name_draft.trim()}>Save</button>
        </>
      }
    >
      <form id={FORM_ID} className="dialog_form" onSubmit={save}>
        <label className="field">
          <span className="field-label">Name</span>
          <input value={name_draft} onChange={(event) => set_name_draft(event.currentTarget.value)} placeholder="Completed routines" autoFocus />
        </label>

        <div className="field">
          <span className="field-label">Colour</span>
          <ColorPicker label="Colour" value={color_draft} swatches={swatches} on_change={set_color_draft} />
        </div>

        <div className="field">
          <span className="field-label">Icon</span>
          <EmojiField label="Icon" value={icon_draft} on_change={set_icon_draft} />
        </div>

        <label className="check">
          <input type="checkbox" checked={shows_on_rows_draft} onChange={(event) => set_shows_on_rows_draft(event.currentTarget.checked)} />
          Show on task rows
        </label>

        {is_rule && (
          <>
            <div className="rule_match">
              Tasks matching
              <MatchSelect value={rule_draft.match} on_change={(match) => set_rule_draft({ ...rule_draft, match })} />
              of these conditions
            </div>

            <ConditionList rule={rule_draft} on_change={set_rule_draft} tags={condition_tags} groups={groups} tasks={tasks} relationships={relationships} rule_filters={rule_filters} />
          </>
        )}
      </form>
    </Dialog>
  )
}
