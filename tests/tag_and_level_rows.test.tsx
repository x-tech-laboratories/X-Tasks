// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'

import type { RuleCondition, TagHolder } from '../src/shared/tasks.ts'
import { FilterDialog } from '../src/web/FilterDialog.tsx'
import { CONDITION_CHOICES, default_condition } from '../src/web/rules.ts'
import { make_group, make_tag, make_task } from './fixtures.ts'

afterEach(cleanup)

// jsdom has no modal dialogs, so opening one only marks it open.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true }
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false }

// ============================================================================
// The dialog on one condition
// ============================================================================

const GROUPS = [make_group({ id: 'filters', is_rule: true }), make_group({ id: 'area' }), make_group({ id: 'context' })]
const TAGS = [
  make_tag({ id: 'ruled', group_id: 'filters', rule: { match: 'all', conditions: [] } }),
  make_tag({ id: 'work', group_id: 'area' }),
  make_tag({ id: 'phone', group_id: 'context' })
]

function open_dialog(condition: RuleCondition) {
  const on_save = vi.fn()
  render(
    <FilterDialog
      heading="Edit rule tag"
      name="Filter"
      rule={{ match: 'all', conditions: [condition] }}
      color={null}
      icon={null}
      shows_on_rows
      swatches={[]}
      tag_id={null}
      tags={TAGS}
      groups={GROUPS}
      tasks={[make_task({ id: 'task' })]}
      relationships={[]}
      on_save={on_save}
      on_close={() => {}}
    />
  )
  return on_save
}

function choose(name: string, value: string): void {
  fireEvent.change(screen.getByRole('combobox', { name }), { target: { value } })
}

// The text of each drop-down in the condition's row, in order.
function row_choices(): (string | undefined)[] {
  const selects = document.querySelectorAll<HTMLSelectElement>('.rule_condition select')
  return [...selects].map((select) => select.selectedOptions[0]?.textContent)
}

function choice_labels(name: string): (string | null)[] {
  return [...screen.getByRole('combobox', { name }).querySelectorAll('option')].map((option) => option.textContent)
}

function saved_condition(on_save: ReturnType<typeof vi.fn>): unknown {
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  return on_save.mock.calls[0]![1].conditions[0]
}

test('the condition list offers one Tag and one Level', () => {
  expect(CONDITION_CHOICES.map((choice) => choice.label)).toEqual([
    'Status', 'Tag', 'Date', 'Repeats', 'Level', 'Title contains', 'Relationship', 'Rule filter', 'Condition group'
  ])
})

// ============================================================================
// Tag
// ============================================================================

const HOLDERS: [TagHolder | undefined, string][] = [
  [undefined, 'on the task or one above it'],
  ['task_or_above', 'on the task or one above it'],
  ['task', 'on the task itself'],
  ['above', 'on a task above it']
]

describe('the tag row', () => {
  const held = (condition: RuleCondition, held_by: TagHolder | undefined): RuleCondition => (held_by === undefined ? condition : ({ ...condition, held_by } as RuleCondition))

  describe.each(HOLDERS)('held by %s', (held_by, holder_label) => {
    test.each<[RuleCondition, string[]]>([
      [{ kind: 'tagged', is_tagged: true }, ['has', 'any tag']],
      [{ kind: 'tagged', is_tagged: false }, ['does not have', 'any tag']],
      [{ kind: 'group', group_id: 'context', has_tag: true }, ['has', 'any tag from a filter group', 'context']],
      [{ kind: 'group', group_id: 'context', has_tag: false }, ['does not have', 'any tag from a filter group', 'context']],
      [{ kind: 'tag', tag_id: 'phone', has_tag: true }, ['has', 'one tag', 'phone']],
      [{ kind: 'tag', tag_id: 'phone', has_tag: false }, ['does not have', 'one tag', 'phone']]
    ])('%j opens as %j and saves unchanged', (plain_condition, labels) => {
      const condition = held(plain_condition, held_by)
      const on_save = open_dialog(condition)
      expect(row_choices()).toEqual(['Tag', ...labels, holder_label])
      expect(saved_condition(on_save)).toStrictEqual(condition)
    })
  })

  test('a new one has the first plain tag', () => {
    expect(default_condition('tag', TAGS, GROUPS)).toStrictEqual({ kind: 'tag', tag_id: 'work', has_tag: true })
  })

  test.each<[string, string, RuleCondition]>([
    ['Has tag', 'no', { kind: 'tag', tag_id: 'work', has_tag: false }],
    ['Which tag', 'tagged', { kind: 'tagged', is_tagged: true }],
    ['Which tag', 'group', { kind: 'group', group_id: 'area', has_tag: true }],
    ['Tag', 'phone', { kind: 'tag', tag_id: 'phone', has_tag: true }],
    ['Held by', 'task', { kind: 'tag', tag_id: 'work', has_tag: true, held_by: 'task' }],
    ['Held by', 'above', { kind: 'tag', tag_id: 'work', has_tag: true, held_by: 'above' }]
  ])('choosing %s %s writes %j', (name, value, expected) => {
    const on_save = open_dialog({ kind: 'tag', tag_id: 'work', has_tag: true })
    choose(name, value)
    expect(saved_condition(on_save)).toStrictEqual(expected)
  })

  test.each([true, false])('switching which tag keeps has %s and where', (has_tag) => {
    const on_save = open_dialog({ kind: 'tag', tag_id: 'phone', has_tag, held_by: 'above' })
    const labels = [has_tag ? 'has' : 'does not have', 'on a task above it']
    choose('Which tag', 'group')
    expect(row_choices()).toEqual(['Tag', labels[0], 'any tag from a filter group', 'area', labels[1]])
    choose('Filter group', 'context')
    choose('Which tag', 'tagged')
    expect(row_choices()).toEqual(['Tag', labels[0], 'any tag', labels[1]])
    choose('Which tag', 'tag')
    expect(row_choices()).toEqual(['Tag', labels[0], 'one tag', 'work', labels[1]])
    expect(saved_condition(on_save)).toStrictEqual({ kind: 'tag', tag_id: 'work', has_tag, held_by: 'above' })
  })

  test.each<RuleCondition>([
    { kind: 'tagged', is_tagged: true, held_by: 'task' },
    { kind: 'group', group_id: 'context', has_tag: true, held_by: 'task' }
  ])('turning %j round or moving it keeps the rest', (condition) => {
    const on_save = open_dialog(condition)
    choose('Has tag', 'no')
    choose('Held by', 'above')
    const turned = condition.kind === 'tagged' ? { is_tagged: false } : { has_tag: false }
    expect(saved_condition(on_save)).toStrictEqual({ ...condition, ...turned, held_by: 'above' })
  })

  test('a deleted tag or group shows as deleted, and rule tags and their groups are left out', () => {
    const on_save = open_dialog({ kind: 'tag', tag_id: 'gone', has_tag: true })
    expect(choice_labels('Tag')).toEqual(['Deleted tag', 'work', 'phone'])
    expect(saved_condition(on_save)).toStrictEqual({ kind: 'tag', tag_id: 'gone', has_tag: true })
    cleanup()

    open_dialog({ kind: 'group', group_id: 'gone', has_tag: true })
    expect(choice_labels('Filter group')).toEqual(['Deleted group', 'area', 'context'])
  })
})

// ============================================================================
// Level
// ============================================================================

describe('the level row', () => {
  test.each<[RuleCondition, string, string | null]>([
    [{ kind: 'level', when: 'top', level: 1 }, 'is top level', null],
    [{ kind: 'subtask', is_subtask: false }, 'is top level', null],
    [{ kind: 'subtask', is_subtask: true }, 'is a subtask', null],
    [{ kind: 'level', when: 'at', level: 3 }, 'is at level', '3'],
    [{ kind: 'level', when: 'at_least', level: 3 }, 'is at level or deeper', '3'],
    [{ kind: 'level', when: 'at_most', level: 3 }, 'is at level or higher', '3'],
    [{ kind: 'level', when: 'branch', level: 1 }, 'has subtasks', null],
    [{ kind: 'level', when: 'leaf', level: 1 }, 'has no subtasks', null],
    [{ kind: 'open_subtasks', has_open: true }, 'has open subtasks', null],
    [{ kind: 'open_subtasks', has_open: false }, 'has no open subtasks', null]
  ])('%j opens as "%s" and saves unchanged', (condition, label, level) => {
    const on_save = open_dialog(condition)
    expect(row_choices()).toEqual(['Level', label])
    expect(screen.queryByRole<HTMLInputElement>('spinbutton', { name: 'Level' })?.value ?? null).toBe(level)
    expect(saved_condition(on_save)).toStrictEqual(condition)
  })

  test('the choices are offered in one list', () => {
    open_dialog(default_condition('level', TAGS, GROUPS))
    expect(choice_labels('Level condition')).toEqual([
      'is top level', 'is a subtask', 'is at level', 'is at level or deeper', 'is at level or higher', 'has subtasks', 'has no subtasks', 'has open subtasks', 'has no open subtasks'
    ])
  })

  const choices: [string, RuleCondition][] = [
    ['top', { kind: 'level', when: 'top', level: 1 }],
    ['subtask', { kind: 'subtask', is_subtask: true }],
    ['at', { kind: 'level', when: 'at', level: 1 }],
    ['at_least', { kind: 'level', when: 'at_least', level: 1 }],
    ['at_most', { kind: 'level', when: 'at_most', level: 1 }],
    ['branch', { kind: 'level', when: 'branch', level: 1 }],
    ['leaf', { kind: 'level', when: 'leaf', level: 1 }],
    ['open_subtasks', { kind: 'open_subtasks', has_open: true }],
    ['no_open_subtasks', { kind: 'open_subtasks', has_open: false }]
  ]

  test.each(choices)('choosing %s writes %j from every stored kind', (value, expected) => {
    const starts: RuleCondition[] = [{ kind: 'level', when: value === 'at' ? 'top' : 'at', level: 1 }, { kind: 'subtask', is_subtask: value !== 'subtask' }, { kind: 'open_subtasks', has_open: value !== 'open_subtasks' }]
    for (const start of starts) {
      const on_save = open_dialog(start)
      if ((screen.getByRole('combobox', { name: 'Level condition' }) as HTMLSelectElement).value !== value) {
        choose('Level condition', value)
        expect(saved_condition(on_save)).toStrictEqual(expected)
      }
      cleanup()
    }
  })

  test('switching between the tests that take a level keeps it', () => {
    const on_save = open_dialog({ kind: 'level', when: 'at', level: 4 })
    choose('Level condition', 'at_least')
    choose('Level condition', 'at_most')
    expect(saved_condition(on_save)).toStrictEqual({ kind: 'level', when: 'at_most', level: 4 })
  })
})

// ============================================================================
// Changing the kind
// ============================================================================

test.each([
  ['tag', { kind: 'tag', tag_id: 'work', has_tag: true }],
  ['level', { kind: 'level', when: 'top', level: 1 }]
])('picking %s in the condition list starts its row', (kind, expected) => {
  const on_save = open_dialog({ kind: 'status', is_done: true })
  choose('Condition', kind)
  expect(saved_condition(on_save)).toStrictEqual(expected)
})
