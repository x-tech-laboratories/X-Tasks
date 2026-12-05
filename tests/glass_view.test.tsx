// @vitest-environment jsdom
import '@x-tech-laboratories/x-app/web/react/test_stubs'

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { format_local } from '@x-tech-laboratories/x-app/dates'

import { AppView } from '@x-tech-laboratories/x-app/app/web/app_page'

import { app_pages } from '../src/web/pages.tsx'
import { install_fake_bridge } from './fake_bridge.ts'
import { make_task } from './fixtures.ts'

beforeEach(() => window.history.replaceState(null, '', '/?glass'))
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  window.history.replaceState(null, '', '/')
  delete document.documentElement.dataset.theme
})

// ============================================================================
// Setup
// ============================================================================

const today = format_local(new Date(), false)
const tasks = [
  make_task({ id: 'passport', title: 'Renew passport', notes: 'Form at the post office', position: 1, my_day_on: today }),
  make_task({ id: 'photo', title: 'Get a photo', parent_id: 'passport', position: 1 }),
  make_task({ id: 'call', title: 'Call the bank', position: 2, my_day_on: today }),
  make_task({ id: 'someday', title: 'Paint the shed', position: 3 })
]

async function show_glass() {
  const bridge = install_fake_bridge({ tasks: tasks.map((task) => ({ ...task })), tags: [], tag_groups: [], settings: {} })
  render(<AppView pages={app_pages} />)
  await screen.findByRole('article', { name: 'Home' })
  // The home card can show before the tasks arrive; wait for My Day's two so the first key has cards to step to.
  await screen.findByText('2 open')
  return bridge
}

function press(key: string): void {
  fireEvent.keyDown(window, { key })
}

// ============================================================================
// Glass view
// ============================================================================

describe('the Glass view', () => {
  test('opens on the home card for My Day, dark, with nothing of the full app', async () => {
    await show_glass()

    expect(screen.getByText('My Day')).toBeTruthy()
    expect(screen.getByText('2 open')).toBeTruthy()
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(screen.queryByRole('tree', { name: 'Tags' })).toBeNull()
  })

  test('swiping on steps through one task per card', async () => {
    await show_glass()

    press('ArrowRight')
    expect(screen.getByRole('heading', { name: 'Renew passport' })).toBeTruthy()
    expect(screen.getByText('1 / 2')).toBeTruthy()
    press('ArrowRight')
    expect(screen.getByRole('heading', { name: 'Call the bank' })).toBeTruthy()
    press('ArrowDown')
    expect(screen.getByRole('article', { name: 'Home' })).toBeTruthy()
  })

  test('Done waits out its undo before marking the task done', async () => {
    const { tasks_api } = await show_glass()
    vi.useFakeTimers()

    press('ArrowRight')
    press('ArrowRight')
    press('Enter')
    expect(screen.getByText('Done')).toBeTruthy()
    press('Enter')
    expect(screen.getByText('Tap to undo')).toBeTruthy()
    expect(tasks_api.set_task_done).not.toHaveBeenCalled()

    await act(async () => vi.advanceTimersByTime(3100))
    expect(tasks_api.set_task_done).toHaveBeenCalledWith('call', true, expect.any(String), expect.anything())
  })

  test('a tap during the undo takes the tick back', async () => {
    const { tasks_api } = await show_glass()
    vi.useFakeTimers()

    press('ArrowRight')
    press('Enter')
    press('Enter')
    press('Enter')
    await act(async () => vi.advanceTimersByTime(5000))
    expect(tasks_api.set_task_done).not.toHaveBeenCalled()
  })

  test('the actions reach the timer, subtasks and notes', async () => {
    const { tasks_api } = await show_glass()

    press('ArrowRight')
    press('Enter')
    press('ArrowRight')
    expect(screen.getByText('Start timer')).toBeTruthy()
    press('ArrowRight')
    press('ArrowRight')
    expect(screen.getByText('Subtasks (1)')).toBeTruthy()
    press('Enter')
    expect(screen.getByRole('heading', { name: 'Get a photo' })).toBeTruthy()
    press('ArrowDown')
    press('ArrowRight')
    press('ArrowRight')
    press('ArrowRight')
    press('ArrowRight')
    press('Enter')
    expect(screen.getByText('Form at the post office', { selector: '.glass_notes *' })).toBeTruthy()
    press('ArrowDown')
    press('ArrowRight')
    press('Enter')
    expect(tasks_api.start_timer).toHaveBeenCalledWith('passport', expect.any(String))
  })

  test('two-finger swipes change list', async () => {
    await show_glass()

    press('PageDown')
    expect(screen.getByText('Upcoming')).toBeTruthy()
    press('PageDown')
    expect(screen.getByText('Active')).toBeTruthy()
    expect(screen.getByText('3 open')).toBeTruthy()
  })
})
