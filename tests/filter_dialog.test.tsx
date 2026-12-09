// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'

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
