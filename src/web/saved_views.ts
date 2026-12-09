import type { SavedView, Settings, TableFilters, TableSortKey, TaskGrouping } from '../shared/settings.ts'
import type { View } from '../shared/tasks.ts'
import { view_key } from './grouping.ts'

// ============================================================================
// View state
// ============================================================================

// What a saved view keeps: how the table sorts and filters, and the headings tasks go under.
export interface ViewState {
  sort: TableSortKey[]
  filters: TableFilters
  grouping: TaskGrouping
}

export function state_of(saved: SavedView): ViewState {
  return { sort: saved.sort, filters: saved.filters, grouping: saved.grouping }
}

// Two states match when they sort, filter and group alike; a filter set back to Any counts as never set.
export function is_same_state(first: ViewState, second: ViewState): boolean {
  return first.grouping === second.grouping && JSON.stringify(first.sort) === JSON.stringify(second.sort) &&
    JSON.stringify(set_filters(first.filters)) === JSON.stringify(set_filters(second.filters))
}

// The filters with every unset choice left out and the rest in key order, so equal filters write out alike.
function set_filters(filters: TableFilters): Record<string, unknown> {
  const set_entries = (record: Record<string, string | undefined>) => Object.fromEntries(Object.entries(record).filter(([, value]) => value && value !== 'any').sort(([first], [second]) => first.localeCompare(second)))
  return {
    title: filters.title.trim(),
    dates: set_entries(filters.dates),
    duration: filters.duration,
    streak: filters.streak,
    marks: set_entries(filters.marks),
    group_tag_ids: set_entries(filters.group_tag_ids)
  }
}

// ============================================================================
// Saved views of a view
// ============================================================================

export function saved_views_of(settings: Settings, view: View): SavedView[] {
  return settings.saved_views[view_key(view)] ?? []
}

// The saved view this view shows, or null for its default, also when the one it named has been deleted since.
export function open_saved_view(settings: Settings, view: View): SavedView | null {
  const open_id = settings.open_saved_views[view_key(view)]
  return saved_views_of(settings, view).find((saved) => saved.id === open_id) ?? null
}

// Gives the view a new saved view at the end of its list, or replaces the one with the same id in place.
export function with_saved_view(settings: Settings, view: View, saved: SavedView): Record<string, SavedView[]> {
  const current = saved_views_of(settings, view)
  const replaced = current.some((each) => each.id === saved.id) ? current.map((each) => (each.id === saved.id ? saved : each)) : [...current, saved]
  return { ...settings.saved_views, [view_key(view)]: replaced }
}

// Takes one saved view from the view's list, leaving the key out once none are left.
export function without_saved_view(settings: Settings, view: View, saved_id: string): Record<string, SavedView[]> {
  const { [view_key(view)]: current = [], ...others } = settings.saved_views
  const kept = current.filter((each) => each.id !== saved_id)
  return kept.length > 0 ? { ...others, [view_key(view)]: kept } : others
}

// Opens a saved view in the view, or the default for null.
export function with_open_saved_view(settings: Settings, view: View, saved_id: string | null): Record<string, string> {
  const { [view_key(view)]: _, ...others } = settings.open_saved_views
  return saved_id === null ? others : { ...others, [view_key(view)]: saved_id }
}

// A name not yet taken in the view, such as "View 2" when "View 1" exists.
export function next_saved_view_name(saved_views: SavedView[]): string {
  const names = new Set(saved_views.map((saved) => saved.name))
  let number = saved_views.length + 1
  while (names.has(`View ${number}`)) number += 1
  return `View ${number}`
}
