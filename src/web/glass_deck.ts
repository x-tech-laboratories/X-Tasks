import { task_date_of } from '../shared/schedule.ts'
import type { TaskDateField } from '../shared/settings.ts'
import type { Task, View } from '../shared/tasks.ts'

// ============================================================================
// Lists
// ============================================================================

// The lists a two-finger swipe steps through, in order.
export const GLASS_LISTS: View['kind'][] = ['my_day', 'upcoming', 'active']

// The list a step away from this one, wrapping around at either end.
export function step_list(kind: View['kind'], delta: number): View['kind'] {
  const index = Math.max(0, GLASS_LISTS.indexOf(kind))
  return GLASS_LISTS[(index + delta + GLASS_LISTS.length) % GLASS_LISTS.length] ?? 'my_day'
}

// ============================================================================
// Cards
// ============================================================================

// One card per open task at the top of the list, its subtasks left for the task's own deck; timed and dated tasks come
// first, soonest first, then the rest in the list's order.
export function glass_cards(view_tasks: Task[], date_field: TaskDateField): Task[] {
  const view_ids = new Set(view_tasks.map((task) => task.id))
  const tops = view_tasks.filter((task) => !task.is_done && (task.parent_id === null || !view_ids.has(task.parent_id)))
  const dated = tops.filter((task) => task_date_of(task, date_field) !== null)
  const undated = tops.filter((task) => task_date_of(task, date_field) === null)
  dated.sort((first, second) => (task_date_of(first, date_field) ?? '').localeCompare(task_date_of(second, date_field) ?? ''))
  return [...dated, ...undated]
}

// A card index moved by a step, kept within the deck; the home card is index 0 where a deck has one.
export function step_index(index: number, count: number, delta: number): number {
  return Math.min(Math.max(0, index + delta), Math.max(0, count - 1))
}

// ============================================================================
// Actions
// ============================================================================

export type GlassAction = 'done' | 'timer' | 'tomorrow' | 'subtasks' | 'notes'

// What a task's card offers on a tap, Done first; Subtasks and Notes only when it has some.
export function glass_actions(task: Task, open_subtask_count: number): GlassAction[] {
  return ['done', 'timer', 'tomorrow', ...(open_subtask_count > 0 ? ['subtasks' as const] : []), ...(task.notes.trim() ? ['notes' as const] : [])]
}

// ============================================================================
// Input
// ============================================================================

// Everything the deck understands, whatever device sends it: the Glass touchpad and head tilt arrive as these keys.
export type GlassInput = 'next' | 'previous' | 'select' | 'back' | 'next_list' | 'previous_list' | 'home'

// The keys the Glass side sends for its gestures, which a keyboard works the same way.
const INPUT_BY_KEY: Record<string, GlassInput> = {
  ArrowRight: 'next',
  ArrowLeft: 'previous',
  Enter: 'select',
  ' ': 'select',
  ArrowDown: 'back',
  Escape: 'back',
  Backspace: 'back',
  PageDown: 'next_list',
  PageUp: 'previous_list',
  Home: 'home',
  ArrowUp: 'home'
}

export function glass_input_of_key(key: string): GlassInput | null {
  return INPUT_BY_KEY[key] ?? null
}

// A drag shorter than this, in CSS pixels, is a tap.
export const SWIPE_THRESHOLD_PX = 30

// A pointer drag read as a gesture: a tap, a sideways swipe (left goes on, as a carousel does), or a swipe down to go back;
// with two fingers a sideways swipe changes list.
export function glass_input_of_swipe(dx: number, dy: number, fingers: number): GlassInput | null {
  const across = Math.abs(dx)
  const down = Math.abs(dy)
  if (across < SWIPE_THRESHOLD_PX && down < SWIPE_THRESHOLD_PX) return fingers > 1 ? null : 'select'
  if (down > across) return dy > 0 ? 'back' : 'home'
  if (fingers > 1) return dx < 0 ? 'next_list' : 'previous_list'
  return dx < 0 ? 'next' : 'previous'
}
