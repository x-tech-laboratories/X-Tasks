import type { AppTrayRows } from '@x-tech-laboratories/x-app/app/desktop'
import { format_clock } from '@x-tech-laboratories/x-app/durations'
import type { TrayRow } from '@x-tech-laboratories/x-app/electron/tray'

import type { Settings } from '../shared/settings.ts'
import type { Task } from '../shared/tasks.ts'
import { entry_seconds, running_entries, type TimeEntry } from '../shared/time_tracking.ts'

// ============================================================================
// Tray menu
// ============================================================================

// A running timer as the tray shows it.
export interface TrayTimer {
  task_id: string
  title: string
  seconds: number
}

function timer_label(timer: TrayTimer): string {
  return `${timer.title} — ${format_clock(timer.seconds * 1000)}`
}

// Each running timer with its time, opening its task, then Stop when any runs; the tooltip names the timed tasks and their times.
export function timer_rows(timers: TrayTimer[], actions: { open_task: (task_id: string) => void; stop_timers: () => unknown }): { tooltip: string; rows: TrayRow[] } {
  const rows = timers.map((timer): TrayRow => ({ kind: 'item', label: timer_label(timer), run: () => actions.open_task(timer.task_id) }))
  if (timers.length > 0) rows.push({ kind: 'item', label: timers.length === 1 ? 'Stop timer' : 'Stop every timer', run: actions.stop_timers })
  return { tooltip: ['X-Tasks', ...timers.map(timer_label)].join('\n'), rows }
}

// The tray's own rows, read from the daemon the window works on; a timer's row opens its task.
export const tray_rows: AppTrayRows = async ({ call, open }) => {
  const [tasks, entries, settings] = (await Promise.all([call('list_tasks'), call('list_time_entries'), call('get_settings')])) as [Task[], TimeEntry[], Settings]
  const now = new Date()
  const timers = running_entries(entries, settings.allow_several_timers === true).map((entry) => ({
    task_id: entry.task_id,
    title: tasks.find((task) => task.id === entry.task_id)?.title ?? 'Removed task',
    seconds: entry_seconds(entry, now)
  }))
  return timer_rows(timers, { open_task: (task_id) => open(`#/task/${task_id}`), stop_timers: () => call('stop_timer', [new Date().toISOString(), null]) })
}
