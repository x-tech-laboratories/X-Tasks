import { describe, expect, it, vi } from 'vitest'

import { timer_rows, tray_rows, type TrayTimer } from '../src/main/tray_menu.ts'
import { make_task } from './fixtures.ts'

// ============================================================================
// Tray menu
// ============================================================================

const actions = () => ({ open_task: vi.fn(), stop_timers: vi.fn() })
const labels = (timers: TrayTimer[]) => timer_rows(timers, actions()).rows.map((row) => (row.kind === 'separator' ? '—' : row.label))

describe('the tray menu', () => {
  it('adds no rows of its own while no timer runs', () => {
    expect(labels([])).toEqual([])
    expect(timer_rows([], actions()).tooltip).toBe('X-Tasks')
  })

  it('lists each running timer with its time, opening its task, then stops them', () => {
    const timers = [{ task_id: 'report', title: 'Write report', seconds: 754 }, { task_id: 'mail', title: 'Answer mail', seconds: 3725 }]
    const done = actions()

    const view = timer_rows(timers, done)
    const first = view.rows[0]!
    if (first.kind === 'item') first.run()

    expect(labels(timers)).toEqual(['Write report — 12:34', 'Answer mail — 1:02:05', 'Stop every timer'])
    expect(done.open_task).toHaveBeenCalledWith('report')
    expect(view.tooltip).toBe('X-Tasks\nWrite report — 12:34\nAnswer mail — 1:02:05')
  })

  it('says Stop timer for a single timer', () => {
    expect(labels([{ task_id: 'report', title: 'Write report', seconds: 5 }])).toContain('Stop timer')
  })

  it("reads the timers from the daemon the window works on, a row opening its task's link and Stop stopping every timer", async () => {
    const started_at = new Date(Date.now() - 60_000).toISOString()
    const call = vi.fn(async (method: string) => {
      if (method === 'list_tasks') return [make_task({ id: 'report', title: 'Write report' })]
      if (method === 'list_time_entries') return [{ id: 'e1', task_id: 'report', started_at, ended_at: null }]
      if (method === 'get_settings') return { allow_several_timers: false }
      return undefined
    })
    const open = vi.fn()

    const view = await tray_rows({ call, open })
    const [timer, stop] = view.rows
    if (timer?.kind === 'item') timer.run()
    if (stop?.kind === 'item') await stop.run()

    expect(open).toHaveBeenCalledWith('#/task/report')
    expect(call).toHaveBeenCalledWith('stop_timer', [expect.any(String), null])
  })
})
