import { useEffect, useRef, useState, type PointerEvent } from 'react'

import { format_local, is_overdue, relative_day_label } from '@x-tech-laboratories/x-app/dates'
import { format_clock } from '@x-tech-laboratories/x-app/durations'
import { Markdown } from '@x-tech-laboratories/x-app/web/react/markdown'
import { use_now } from '@x-tech-laboratories/x-app/web/react/time'

import { pomodoro_label, type PomodoroState } from '../shared/pomodoro.ts'
import { due_reminders } from '../shared/reminders.ts'
import { task_date_of } from '../shared/schedule.ts'
import type { TaskDateField } from '../shared/settings.ts'
import type { Tag, Task, View } from '../shared/tasks.ts'
import { entry_seconds, type TimeEntry } from '../shared/time_tracking.ts'
import { glass_actions, glass_cards, glass_input_of_key, glass_input_of_swipe, step_index, step_list, type GlassAction, type GlassInput } from './glass_deck.ts'
import { use_pomodoro_countdown } from './TimeTracking.tsx'
import { tag_path } from './views.ts'

import './glass.css'

// ============================================================================
// Glass view
// ============================================================================

// How long a ticked task waits, showing Undo, before it is really marked done.
const UNDO_MS = 3000
// After this long without input the deck goes back to the home card, so a woken display opens on it.
const IDLE_HOME_MS = 60_000
// How often the page looks for reminders that have fallen due.
const REMINDER_CHECK_MS = 30_000
// How far one step scrolls a task's notes, as a share of the card's height.
const NOTES_STEP = 0.8

const ACTION_LABELS: Record<GlassAction, string> = {
  done: 'Done',
  timer: 'Start timer',
  tomorrow: 'Tomorrow',
  subtasks: 'Subtasks',
  notes: 'Notes'
}

interface GlassViewProps {
  list: View['kind']
  list_title: string
  on_select_list: (kind: View['kind']) => void
  // The tasks in the list, and every task, for subtasks and the home card's counts.
  view_tasks: Task[]
  tasks: Task[]
  tags: Tag[]
  date_field: TaskDateField
  running_entries: TimeEntry[]
  pomodoro: PomodoroState | null
  phase_seconds: number
  is_timing: (task: Task) => boolean
  // Whether reminders for timed dates come as well as a task's own, and how many minutes ahead.
  reminds_of_dates: boolean
  lead_minutes: number
  on_done: (task: Task) => void
  on_start_timer: (task: Task) => void
  on_stop_timer: (task: Task) => void
  on_tomorrow: (task: Task) => void
}

// Where the reader is: the list's cards, a task's actions, its subtasks as cards of their own, or its notes.
type Layer =
  | { kind: 'deck' }
  | { kind: 'actions'; task_id: string; index: number }
  | { kind: 'subtasks'; task_id: string; index: number }
  | { kind: 'notes'; task_id: string }

// A tick waiting out its Undo.
interface PendingDone {
  task: Task
  ends_at: number
}

// X-Tasks for a head-worn display such as Google Glass: one card at a time on black, which the prism shows as clear,
// worked by swipes and taps that arrive as keys or pointer drags.
export function GlassView(props: GlassViewProps) {
  const { tasks, date_field } = props
  const cards = glass_cards(props.view_tasks, date_field)
  const running = props.running_entries[0] ?? null
  // The clock ticks each second only while there is a timer to count, to spare the battery.
  const now = use_now(running || props.pomodoro ? 1000 : 30_000)
  const countdown = use_pomodoro_countdown(props.pomodoro, props.phase_seconds)

  // Card 0 is the home card; task cards follow.
  const [index, set_index] = useState(0)
  const [layer, set_layer] = useState<Layer>({ kind: 'deck' })
  const [pending, set_pending] = useState<PendingDone | null>(null)
  const [reminder_id, set_reminder_id] = useState<string | null>(null)
  const notes_ref = useRef<HTMLDivElement>(null)
  const last_input = useRef(Date.now())

  const task_of = (task_id: string): Task | undefined => tasks.find((task) => task.id === task_id)
  const open_subtasks_of = (task_id: string): Task[] => tasks.filter((task) => task.parent_id === task_id && !task.is_done)
  const shown_index = Math.min(index, cards.length)
  const current_task = shown_index > 0 ? cards[shown_index - 1] : undefined

  // The prism shows black as clear, so the page is always dark here, whatever theme the app is on elsewhere; the base app
  // applies the saved theme after this view opens, so the dark one is put back whenever it does.
  useEffect(() => {
    const root = document.documentElement
    const before = root.dataset.theme
    root.dataset.theme = 'dark'
    const keeper = new MutationObserver(() => {
      if (root.dataset.theme !== 'dark') root.dataset.theme = 'dark'
    })
    keeper.observe(root, { attributes: true, attributeFilter: ['data-theme'] })
    return () => {
      keeper.disconnect()
      if (before === undefined) delete root.dataset.theme
      else root.dataset.theme = before
    }
  }, [])

  // A tick is saved once its Undo runs out.
  useEffect(() => {
    if (!pending) return
    const timer = setTimeout(() => finish_pending(pending), Math.max(0, pending.ends_at - Date.now()))
    return () => clearTimeout(timer)
  }, [pending])

  // Left alone, the deck goes back to the home card and lets go of any reminder.
  useEffect(() => {
    const timer = setInterval(() => {
      if (Date.now() - last_input.current < IDLE_HOME_MS || pending) return
      go_home()
    }, 5000)
    return () => clearInterval(timer)
  }, [pending])

  // A reminder falling due puts its task's card up in front, whatever was showing.
  const tasks_ref = useRef(tasks)
  tasks_ref.current = tasks
  useEffect(() => {
    let checked_until = Date.now()
    const check = (): void => {
      const until = Date.now()
      const found = due_reminders(tasks_ref.current, date_field, checked_until, until, props.lead_minutes, props.reminds_of_dates)
      checked_until = until
      const latest = found.at(-1)
      if (latest) {
        set_reminder_id(latest.task.id)
        set_layer({ kind: 'deck' })
      }
    }
    const timer = setInterval(check, REMINDER_CHECK_MS)
    return () => clearInterval(timer)
  }, [date_field, props.lead_minutes, props.reminds_of_dates])

  function go_home(): void {
    set_layer({ kind: 'deck' })
    set_reminder_id(null)
    set_index(0)
  }

  function finish_pending(done: PendingDone): void {
    set_pending(null)
    props.on_done(done.task)
  }

  function tick(task: Task): void {
    set_pending({ task, ends_at: Date.now() + UNDO_MS })
  }

  function run_action(task: Task, action: GlassAction): void {
    if (action === 'done') {
      set_layer({ kind: 'deck' })
      return tick(task)
    }
    if (action === 'timer') {
      if (props.is_timing(task)) props.on_stop_timer(task)
      else props.on_start_timer(task)
      return set_layer({ kind: 'deck' })
    }
    if (action === 'tomorrow') {
      props.on_tomorrow(task)
      return set_layer({ kind: 'deck' })
    }
    if (action === 'subtasks') return set_layer({ kind: 'subtasks', task_id: task.id, index: 0 })
    set_layer({ kind: 'notes', task_id: task.id })
  }

  function handle(input: GlassInput): void {
    last_input.current = Date.now()

    // While a tick waits, a tap takes it back and anything else lets it go through now.
    if (pending) {
      if (input === 'select') set_pending(null)
      else finish_pending(pending)
      return
    }

    if (input === 'home') return go_home()

    const reminded = reminder_id ? task_of(reminder_id) : undefined
    if (reminded && layer.kind === 'deck') {
      if (input === 'select') return set_layer({ kind: 'actions', task_id: reminded.id, index: 0 })
      set_reminder_id(null)
      return
    }

    if (layer.kind === 'deck') {
      if (input === 'next') return set_index(step_index(shown_index, cards.length + 1, 1))
      if (input === 'previous') return set_index(step_index(shown_index, cards.length + 1, -1))
      if (input === 'select' && current_task) return set_layer({ kind: 'actions', task_id: current_task.id, index: 0 })
      if (input === 'next_list' || input === 'previous_list') {
        props.on_select_list(step_list(props.list, input === 'next_list' ? 1 : -1))
        return set_index(0)
      }
      if (input === 'back') return set_index(0)
      return
    }

    const task = task_of(layer.task_id)
    if (!task) return set_layer({ kind: 'deck' })

    if (layer.kind === 'actions') {
      const actions = glass_actions(task, open_subtasks_of(task.id).length)
      if (input === 'next') return set_layer({ ...layer, index: step_index(layer.index, actions.length, 1) })
      if (input === 'previous') return set_layer({ ...layer, index: step_index(layer.index, actions.length, -1) })
      const action = actions[layer.index]
      if (input === 'select' && action) return run_action(task, action)
      if (input === 'back') {
        set_reminder_id(null)
        return set_layer({ kind: 'deck' })
      }
      return
    }

    if (layer.kind === 'subtasks') {
      const subtasks = open_subtasks_of(task.id)
      if (input === 'next') return set_layer({ ...layer, index: step_index(layer.index, subtasks.length, 1) })
      if (input === 'previous') return set_layer({ ...layer, index: step_index(layer.index, subtasks.length, -1) })
      const subtask = subtasks[Math.min(layer.index, subtasks.length - 1)]
      if (input === 'select' && subtask) return tick(subtask)
      if (input === 'back') return set_layer({ kind: 'actions', task_id: task.id, index: 0 })
      return
    }

    // Notes scroll a step at a time, forward and back.
    const notes = notes_ref.current
    if (input === 'next' && notes) return notes.scrollBy({ top: notes.clientHeight * NOTES_STEP, behavior: 'smooth' })
    if (input === 'previous' && notes) return notes.scrollBy({ top: -notes.clientHeight * NOTES_STEP, behavior: 'smooth' })
    if (input === 'back') set_layer({ kind: 'actions', task_id: task.id, index: 0 })
  }

  // The Glass touchpad and head tilt arrive as keys, so a keyboard works the deck the same way.
  const handle_ref = useRef(handle)
  handle_ref.current = handle
  useEffect(() => {
    const on_key = (event: KeyboardEvent): void => {
      if (event.altKey || event.ctrlKey || event.metaKey) return
      const input = glass_input_of_key(event.key)
      if (!input) return
      event.preventDefault()
      handle_ref.current(input)
    }
    window.addEventListener('keydown', on_key)
    return () => window.removeEventListener('keydown', on_key)
  }, [])

  // A touchscreen or mouse works it by dragging: a short press taps, a drag swipes, two fingers change list.
  const drag = useRef<{ x: number; y: number; fingers: number } | null>(null)
  const active_pointers = useRef(new Set<number>())
  function on_pointer_down(event: PointerEvent): void {
    active_pointers.current.add(event.pointerId)
    if (!drag.current) drag.current = { x: event.clientX, y: event.clientY, fingers: 1 }
    drag.current.fingers = Math.max(drag.current.fingers, active_pointers.current.size)
  }
  function on_pointer_up(event: PointerEvent): void {
    active_pointers.current.delete(event.pointerId)
    const start = drag.current
    if (!start || active_pointers.current.size > 0) return
    drag.current = null
    const input = glass_input_of_swipe(event.clientX - start.x, event.clientY - start.y, start.fingers)
    if (input) handle(input)
  }
  function on_pointer_cancel(event: PointerEvent): void {
    active_pointers.current.delete(event.pointerId)
    if (active_pointers.current.size === 0) drag.current = null
  }

  // ==========================================================================
  // Drawing
  // ==========================================================================

  const reminded = reminder_id ? task_of(reminder_id) : undefined
  const date_line = (task: Task): string[] => {
    const date = task_date_of(task, date_field)
    const subtask_count = tasks.filter((each) => each.parent_id === task.id).length
    const done_count = tasks.filter((each) => each.parent_id === task.id && each.is_done).length
    return [date ? relative_day_label(date, now) : '', subtask_count > 0 ? `${done_count}/${subtask_count}` : ''].filter(Boolean)
  }
  const path_of = (task: Task): string => {
    const parent_titles: string[] = []
    for (let parent = task.parent_id ? task_of(task.parent_id) : undefined; parent; parent = parent.parent_id ? task_of(parent.parent_id) : undefined) parent_titles.unshift(parent.title)
    const tag = props.tags.find((each) => task.tag_ids.includes(each.id))
    return [...(tag ? [tag_path(tag, props.tags)] : []), ...parent_titles].join(' › ')
  }

  function task_card(task: Task, label: string | null) {
    const date = task_date_of(task, date_field)
    const is_late = date !== null && is_overdue(date, now)
    const path = path_of(task)
    const facts = date_line(task)
    return (
      <article className="glass_card" aria-label={task.title}>
        <header className="glass_top">
          <span className="glass_caps">{label}</span>
          {props.is_timing(task) && <span className="glass_caps glass_accent">● Timing</span>}
        </header>
        <h1 className="glass_title">{task.title || 'Untitled'}</h1>
        {task.notes.trim() && <p className="glass_excerpt">{task.notes.trim().split('\n')[0]}</p>}
        <footer className="glass_facts">
          {facts.map((fact, at) => (
            <span key={fact} className={at === 0 && is_late ? 'glass_late' : undefined}>
              {fact}
            </span>
          ))}
          {path && <span className="glass_path">{path}</span>}
        </footer>
      </article>
    )
  }

  function home_card() {
    const today = format_local(now, false)
    const open = cards
    const due_today = open.filter((task) => task_date_of(task, date_field)?.startsWith(today)).length
    const late = open.filter((task) => {
      const date = task_date_of(task, date_field)
      return date !== null && is_overdue(date, now)
    }).length
    const timed_task = running ? task_of(running.task_id) : undefined
    return (
      <article className="glass_card glass_home" aria-label="Home">
        <header className="glass_top">
          <span className="glass_caps">{props.list_title}</span>
          <span className="glass_caps">{open.length} open</span>
        </header>
        <p className="glass_clock">{now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
        {timed_task ? (
          <p className="glass_now">
            <span className="glass_caps glass_accent">Now</span> {timed_task.title}
          </p>
        ) : (
          cards[0] && (
            <p className="glass_now">
              <span className="glass_caps">Next</span> {cards[0].title}
            </p>
          )
        )}
        <footer className="glass_facts">
          <span>{due_today} due today</span>
          {late > 0 && <span className="glass_late">{late} overdue</span>}
        </footer>
      </article>
    )
  }

  function actions_card(task: Task, action_index: number) {
    const actions = glass_actions(task, open_subtasks_of(task.id).length)
    const action = actions[Math.min(action_index, actions.length - 1)] ?? 'done'
    const label = action === 'timer' && props.is_timing(task) ? 'Stop timer' : action === 'subtasks' ? `Subtasks (${open_subtasks_of(task.id).length})` : ACTION_LABELS[action]
    return (
      <article className="glass_card glass_actions" aria-label={`Actions for ${task.title}`}>
        <header className="glass_top">
          <span className="glass_caps glass_clip">{task.title}</span>
        </header>
        <p className="glass_action" aria-live="polite">
          <span className="glass_arrow" aria-hidden="true">{action_index > 0 ? '‹' : ''}</span>
          <span>{label}</span>
          <span className="glass_arrow" aria-hidden="true">{action_index < actions.length - 1 ? '›' : ''}</span>
        </p>
        <Dots count={actions.length} index={action_index} />
      </article>
    )
  }

  function subtasks_card(task: Task, subtask_index: number) {
    const subtasks = open_subtasks_of(task.id)
    const subtask = subtasks[Math.min(subtask_index, subtasks.length - 1)]
    if (!subtask) {
      return (
        <article className="glass_card" aria-label="Subtasks">
          <h1 className="glass_title">All subtasks done</h1>
        </article>
      )
    }
    return task_card(subtask, `${Math.min(subtask_index, subtasks.length - 1) + 1} / ${subtasks.length} · ${task.title}`)
  }

  function notes_card(task: Task) {
    return (
      <article className="glass_card glass_notes_card" aria-label={`Notes for ${task.title}`}>
        <header className="glass_top">
          <span className="glass_caps glass_clip">{task.title}</span>
        </header>
        <div ref={notes_ref} className="glass_notes">
          <Markdown text={task.notes} />
        </div>
      </article>
    )
  }

  function pending_card(done: PendingDone) {
    return (
      <article className="glass_card glass_pending" aria-label="Done">
        <p className="glass_action">
          <span className="glass_check" aria-hidden="true">✓</span> Done
        </p>
        <p className="glass_excerpt glass_clip">{done.task.title}</p>
        <footer className="glass_facts">
          <span>Tap to undo</span>
        </footer>
        <div className="glass_undo" style={{ animationDuration: `${UNDO_MS}ms` }} />
      </article>
    )
  }

  let shown
  if (pending) shown = pending_card(pending)
  else if (reminded && layer.kind === 'deck') shown = task_card(reminded, 'Reminder')
  else if (layer.kind === 'deck') shown = current_task ? task_card(current_task, `${shown_index} / ${cards.length}`) : home_card()
  else {
    const task = task_of(layer.task_id)
    if (!task) shown = home_card()
    else if (layer.kind === 'actions') shown = actions_card(task, layer.index)
    else if (layer.kind === 'subtasks') shown = subtasks_card(task, layer.index)
    else shown = notes_card(task)
  }

  const timed_task = running ? task_of(running.task_id) : undefined
  const strip = props.pomodoro && countdown
    ? { label: pomodoro_label(props.pomodoro), time: format_clock(countdown.remaining * 1000), share: countdown.total ? (countdown.total - countdown.remaining) / countdown.total : 0 }
    : running
      ? { label: timed_task?.title ?? 'Timer', time: format_clock(entry_seconds(running, now) * 1000), share: null }
      : null

  return (
    <main
      className="glass_view"
      onPointerDown={on_pointer_down}
      onPointerUp={on_pointer_up}
      onPointerCancel={on_pointer_cancel}
    >
      <div className="glass_stage">
        {shown}
        {strip && (
          <div className="glass_strip" role="status" aria-label="Timer">
            <span className="glass_clip">{strip.label}</span>
            <span className="glass_strip_time">{strip.time}</span>
            {strip.share !== null && <div className="glass_strip_bar" style={{ width: `${Math.round(strip.share * 100)}%` }} />}
          </div>
        )}
      </div>
    </main>
  )
}

function Dots({ count, index }: { count: number; index: number }) {
  return (
    <div className="glass_dots" aria-hidden="true">
      {Array.from({ length: count }, (_, at) => (
        <span key={at} className={at === index ? 'is_current' : undefined} />
      ))}
    </div>
  )
}
