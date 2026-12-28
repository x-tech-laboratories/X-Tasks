// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'

import type { RuleCondition } from '../src/shared/tasks.ts'
import { FilterDialog } from '../src/web/FilterDialog.tsx'
import { make_task } from './fixtures.ts'

afterEach(cleanup)

// jsdom has no modal dialogs, so opening one only marks it open.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true }
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false }

describe('the level condition', () => {
  const tasks = [make_task({ id: 'project' }), make_task({ id: 'phase', parent_id: 'project' }), make_task({ id: 'step', parent_id: 'phase' })]

  function open_dialog(on_save = vi.fn()) {
    render(
      <FilterDialog
        heading="New rule tag"
        name="Deep"
        rule={{ match: 'all', conditions: [] }}
        color={null}
        icon={null}
        shows_on_rows
        swatches={[]}
        tag_id={null}
        tags={[]}
        groups={[]}
        tasks={tasks}
        relationships={[]}
        on_save={on_save}
        on_close={() => {}}
      />
    )
    fireEvent.click(screen.getByRole('button', { name: 'Add condition' }))
    fireEvent.change(screen.getByRole('combobox', { name: 'Condition' }), { target: { value: 'level' } })
    return on_save
  }

  test('starts on the top level, with no level to type', () => {
    open_dialog()
    expect(screen.getByRole('combobox', { name: 'Level condition' })).toHaveProperty('value', 'top')
    expect(screen.queryByRole('spinbutton', { name: 'Level' })).toBeNull()
    expect(screen.getByText('1 task matches')).toBeTruthy()
  })

  test('a chosen level counts the tasks on it and is saved with the rule', () => {
    const on_save = open_dialog()
    fireEvent.change(screen.getByRole('combobox', { name: 'Level condition' }), { target: { value: 'at_least' } })
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Level' }), { target: { value: '2' } })
    expect(screen.getByText('2 tasks match')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(on_save).toHaveBeenCalledWith('Deep', { match: 'all', conditions: [{ kind: 'level', when: 'at_least', level: 2 }] }, null, null, true)
  })

  test('a leaf takes no level', () => {
    open_dialog()
    fireEvent.change(screen.getByRole('combobox', { name: 'Level condition' }), { target: { value: 'leaf' } })
    expect(screen.queryByRole('spinbutton', { name: 'Level' })).toBeNull()
    expect(screen.getByText('1 task matches')).toBeTruthy()
  })
})

describe('the date and repeats conditions', () => {
  const tasks = [make_task({ id: 'far', due_at: '2999-01-01' }), make_task({ id: 'late', due_at: '2020-01-01', recurrence: 'FREQ=WEEKLY;INTERVAL=2' })]

  function open_dialog(conditions: RuleCondition[] = []) {
    const on_save = vi.fn()
    render(
      <FilterDialog
        heading="Edit rule tag"
        name="Dated"
        rule={{ match: 'all', conditions }}
        color={null}
        icon={null}
        shows_on_rows
        swatches={[]}
        tag_id={null}
        tags={[]}
        groups={[]}
        tasks={tasks}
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

  function type_number(name: string, value: string): void {
    fireEvent.blur(screen.getByRole('textbox', { name }), { target: { value } })
  }

  function choice_labels(name: string): (string | null)[] {
    return [...screen.getByRole('combobox', { name }).querySelectorAll('option')].map((option) => option.textContent)
  }

  function saved_conditions(on_save: ReturnType<typeof vi.fn>): unknown {
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    return on_save.mock.calls[0]![1].conditions
  }

  test('a new date condition starts on a due date that has passed, with no length', () => {
    open_dialog()
    fireEvent.click(screen.getByRole('button', { name: 'Add condition' }))
    choose('Condition', 'date')
    expect(screen.getByRole('combobox', { name: 'Date' })).toHaveProperty('value', 'due')
    expect(screen.getByRole('combobox', { name: 'Date test' })).toHaveProperty('value', 'passed')
    expect(screen.queryByRole('textbox', { name: 'Length' })).toBeNull()
    expect(screen.getByText('1 task matches')).toBeTruthy()
  })

  test('a length and its unit are saved with the rule', () => {
    const on_save = open_dialog([{ kind: 'date', field: 'due', when: 'passed', count: 7, unit: 'days' }])
    choose('Date test', 'within_next')
    expect(screen.getByText('0 tasks match')).toBeTruthy()
    type_number('Length', '1200')
    choose('Length in', 'years')
    expect(screen.getByText('1 task matches')).toBeTruthy()
    expect(saved_conditions(on_save)).toEqual([{ kind: 'date', field: 'due', when: 'within_next', count: 1200, unit: 'years' }])
  })

  test.each([['', 1], ['0', 1], ['2.4', 2], ['123456', 9999]])('a length typed as "%s" becomes %i', (typed, count) => {
    const on_save = open_dialog([{ kind: 'date', field: 'due', when: 'within_past', count: 7, unit: 'weeks' }])
    type_number('Length', typed)
    expect(saved_conditions(on_save)).toEqual([{ kind: 'date', field: 'due', when: 'within_past', count, unit: 'weeks' }])
  })

  test('switching to the completed date falls back to within the past', () => {
    open_dialog([{ kind: 'date', field: 'start', when: 'not_set', count: 7, unit: 'days' }])
    choose('Date', 'completed')
    expect(screen.getByRole('combobox', { name: 'Date test' })).toHaveProperty('value', 'within_past')
    expect(choice_labels('Date test')).toEqual(['is today', 'is within the past'])
  })

  test('repeats every starts with any number of weeks', () => {
    const on_save = open_dialog([{ kind: 'repeats', when: 'no' }])
    expect(choice_labels('Repeats')).toEqual(['yes', 'no', 'every'])
    expect(screen.queryByRole('textbox', { name: 'Interval' })).toBeNull()
    choose('Repeats', 'every')
    expect(screen.getByRole('textbox', { name: 'Interval' })).toMatchObject({ value: '', placeholder: 'any' })
    expect(screen.getByText('1 task matches')).toBeTruthy()
    expect(saved_conditions(on_save)).toEqual([{ kind: 'repeats', when: 'every', count: null, unit: 'weeks' }])
  })

  test('a repeat number is matched, and emptied again means any', () => {
    const on_save = open_dialog([{ kind: 'repeats', when: 'every', count: null, unit: 'weeks' }])
    type_number('Interval', '3')
    expect(screen.getByText('0 tasks match')).toBeTruthy()
    type_number('Interval', '2')
    expect(screen.getByText('1 task matches')).toBeTruthy()
    type_number('Interval', '')
    expect(screen.getByRole('textbox', { name: 'Interval' })).toMatchObject({ value: '', placeholder: 'any' })
    fireEvent.click(screen.getByRole('button', { name: 'More interval' }))
    choose('Interval in', 'months')
    expect(saved_conditions(on_save)).toEqual([{ kind: 'repeats', when: 'every', count: 1, unit: 'months' }])
  })

  // Types as a person does: into the focused box, then leaving it or pressing Enter.
  function enter_number(name: string, value: string, leave_by: 'blur' | 'enter'): void {
    const input = screen.getByRole('textbox', { name })
    act(() => input.focus())
    fireEvent.input(input, { target: { value } })
    if (leave_by === 'enter') fireEvent.keyDown(input, { key: 'Enter' })
    else act(() => input.blur())
  }

  describe.each(['blur', 'enter'] as const)('leaving the number by %s', (leave_by) => {
    test.each(['', 'abc', '0', '-4', '1.2'])('a length typed as "%s" over 1 shows the saved 1 again', (typed) => {
      const on_save = open_dialog([{ kind: 'date', field: 'due', when: 'within_next', count: 1, unit: 'days' }])
      enter_number('Length', typed, leave_by)
      expect(screen.getByRole('textbox', { name: 'Length' })).toHaveProperty('value', '1')
      expect(saved_conditions(on_save)).toEqual([{ kind: 'date', field: 'due', when: 'within_next', count: 1, unit: 'days' }])
    })

    test.each(['0', '0.3', 'x', '-1'])('an interval typed as "%s" over any number shows any again', (typed) => {
      const on_save = open_dialog([{ kind: 'repeats', when: 'every', count: null, unit: 'weeks' }])
      enter_number('Interval', typed, leave_by)
      expect(screen.getByRole('textbox', { name: 'Interval' })).toMatchObject({ value: '', placeholder: 'any' })
      expect(saved_conditions(on_save)).toEqual([{ kind: 'repeats', when: 'every', count: null, unit: 'weeks' }])
    })

    test('a new number is shown and saved', () => {
      const on_save = open_dialog([{ kind: 'repeats', when: 'every', count: null, unit: 'weeks' }])
      enter_number('Interval', '3', leave_by)
      expect(screen.getByRole('textbox', { name: 'Interval' })).toHaveProperty('value', '3')
      expect(saved_conditions(on_save)).toEqual([{ kind: 'repeats', when: 'every', count: 3, unit: 'weeks' }])
    })
  })
})
