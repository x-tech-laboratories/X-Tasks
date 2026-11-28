import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { keep_giving_notices } from '../src/daemon/notices'
import { open_task_database } from '../src/daemon/node_task_database'
import { add_task, close_task_database, get_pomodoro, set_setting, set_task_reminders, set_task_schedule, start_pomodoro, start_timer } from '../src/shared/task_database'

// ============================================================================
// Setup
// ============================================================================

// Every notification the daemon would put on the screen.
const shown = vi.hoisted(() => [] as { title: string; body: string; key: string; url?: string }[])

vi.mock('@x-tech-laboratories/x-libs/agent/desktop_notify', () => ({
  Notifier: class {
    show(frame: { title: string; body: string; key: string; url?: string }): Promise<void> {
      shown.push(frame)
      return Promise.resolve()
    }
    cancel_all(): void {}
  }
}))

let folder: string
let stop = (): void => {}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'Date'] })
  vi.setSystemTime(new Date(2026, 10, 19, 9, 0))
  shown.length = 0
  folder = mkdtempSync(join(tmpdir(), 'x-tasks-notices-'))
  open_task_database(join(folder, 'tasks.db'))
})

afterEach(() => {
  stop()
  stop = () => {}
  close_task_database()
  rmSync(folder, { recursive: true, force: true })
  vi.useRealTimers()
})

function start(announce_change = (): void => {}): void {
  stop = keep_giving_notices({ icon_path: '/icon.png', announce_change, on_error: (message) => console.error(message) })
}

// ============================================================================
// Reminders
// ============================================================================

it('reminds of a task when its time comes, linking to the task', async () => {
  const task = add_task('Call the dentist', null, [], null)
  set_task_schedule(task.id, { start_at: null, due_at: '2026-11-19T09:10', recurrence: '' })
  start()
  expect(shown).toEqual([])

  await vi.advanceTimersByTimeAsync(11 * 60_000)
  expect(shown).toEqual([expect.objectContaining({ title: 'Call the dentist', key: `due:${task.id}`, url: `x-tasks://task/${task.id}` })])
})

it('reminds at a time of the task its own', async () => {
  const task = add_task('Water the plants', null, [], null)
  set_task_reminders(task.id, ['2026-11-19T09:05'])
  start()

  await vi.advanceTimersByTimeAsync(6 * 60_000)
  expect(shown).toEqual([expect.objectContaining({ title: 'Water the plants', body: 'Reminder' })])
})

it('shows a reminder that fell while it was stopped, picking up from the last one shown', async () => {
  const first = add_task('Stretch', null, [], null)
  set_task_reminders(first.id, ['2026-11-19T09:05'])
  const task = add_task('Pay rent', null, [], null)
  set_task_schedule(task.id, { start_at: null, due_at: '2026-11-19T09:10', recurrence: '' })
  start()
  await vi.advanceTimersByTimeAsync(6 * 60_000)
  expect(shown.map((each) => each.title)).toEqual(['Stretch'])
  stop()
  stop = () => {}

  vi.setSystemTime(new Date(2026, 10, 19, 10, 0))
  start()
  expect(shown.map((each) => each.title)).toEqual(['Stretch', 'Pay rent'])

  await vi.advanceTimersByTimeAsync(60_000)
  expect(shown).toHaveLength(2)
})

it("leaves a task's date out when date reminders are off", async () => {
  set_setting('remind_due_tasks', false)
  const task = add_task('Quiet', null, [], null)
  set_task_schedule(task.id, { start_at: null, due_at: '2026-11-19T09:10', recurrence: '' })
  start()

  await vi.advanceTimersByTimeAsync(11 * 60_000)
  expect(shown).toEqual([])
})

// ============================================================================
// Breaks and Pomodoro
// ============================================================================

it('reminds of a break after the minutes of work set', async () => {
  set_setting('break_reminder_minutes', 30)
  const task = add_task('Write', null, [], null)
  start_timer(task.id, new Date().toISOString())
  start()

  await vi.advanceTimersByTimeAsync(31 * 60_000)
  expect(shown).toEqual([expect.objectContaining({ title: 'Time for a break', key: 'break' })])
})

it('ends a Pomodoro phase on time, telling every window and the user', async () => {
  const task = add_task('Write', null, [], null)
  start_pomodoro(task.id, new Date().toISOString())
  const announce_change = vi.fn()
  start(announce_change)

  await vi.advanceTimersByTimeAsync(25 * 60_000 + 2000)
  expect(get_pomodoro()?.phase).toBe('break')
  expect(announce_change).toHaveBeenCalled()
  expect(shown).toEqual([expect.objectContaining({ key: 'pomodoro' })])
})

it('stops showing notices once stopped', async () => {
  const task = add_task('Later', null, [], null)
  set_task_schedule(task.id, { start_at: null, due_at: '2026-11-19T09:10', recurrence: '' })
  start()
  stop()
  stop = () => {}

  await vi.advanceTimersByTimeAsync(11 * 60_000)
  expect(shown).toEqual([])
})
