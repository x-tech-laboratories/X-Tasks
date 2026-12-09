import { describe, expect, test } from 'vitest'

import { DEFAULT_SETTINGS, type SavedView, type Settings } from '../src/shared/settings.ts'
import type { View } from '../src/shared/tasks.ts'
import { EMPTY_TABLE_FILTERS } from '../src/web/table.ts'
import {
  is_same_state, next_saved_view_name, open_saved_view, saved_views_of, state_of, with_open_saved_view, with_saved_view, without_saved_view
} from '../src/web/saved_views.ts'

// ============================================================================
// Setup
// ============================================================================

const work_view: View = { kind: 'tag', tag_ids: ['work', 'home'] }
const same_tags: View = { kind: 'tag', tag_ids: ['home', 'work'] }

function saved(id: string, change: Partial<SavedView> = {}): SavedView {
  return { id, name: id, sort: [], filters: EMPTY_TABLE_FILTERS, grouping: 'none', ...change }
}

function settings_with(change: Partial<Settings>): Settings {
  return { ...DEFAULT_SETTINGS, ...change }
}

// ============================================================================
// Saved views of a view
// ============================================================================

describe('saved views', () => {
  test('belong to a tag selection whatever order its tags were picked in', () => {
    const settings = settings_with({ saved_views: with_saved_view(DEFAULT_SETTINGS, work_view, saved('a')) })
    expect(saved_views_of(settings, same_tags).map((each) => each.id)).toEqual(['a'])
    expect(saved_views_of(settings, { kind: 'all' })).toEqual([])
  })

  test('are added at the end and replaced in place', () => {
    let settings = settings_with({})
    for (const each of [saved('a'), saved('b'), saved('a', { name: 'Renamed' })]) settings = settings_with({ saved_views: with_saved_view(settings, work_view, each) })
    expect(saved_views_of(settings, work_view).map((each) => each.name)).toEqual(['Renamed', 'b'])
  })

  test('leave no key behind once the last is deleted', () => {
    const settings = settings_with({ saved_views: { my_day: [saved('a')], all: [saved('b'), saved('c')] } })
    expect(without_saved_view(settings, { kind: 'my_day' }, 'a')).toEqual({ all: [saved('b'), saved('c')] })
    expect(without_saved_view(settings, { kind: 'all' }, 'b')).toEqual({ my_day: [saved('a')], all: [saved('c')] })
  })

  test('open by id, and fall back to the default when the open one is gone', () => {
    const settings = settings_with({ saved_views: { all: [saved('a'), saved('b')] }, open_saved_views: { all: 'b', my_day: 'gone' } })
    expect(open_saved_view(settings, { kind: 'all' })?.id).toBe('b')
    expect(open_saved_view(settings, { kind: 'my_day' })).toBeNull()
    expect(with_open_saved_view(settings, { kind: 'all' }, null)).toEqual({ my_day: 'gone' })
    expect(with_open_saved_view(settings, { kind: 'upcoming' }, 'c')).toEqual({ all: 'b', my_day: 'gone', upcoming: 'c' })
  })

  test('are named with the next free number', () => {
    expect(next_saved_view_name([])).toBe('View 1')
    expect(next_saved_view_name([saved('a', { name: 'View 2' })])).toBe('View 3')
    expect(next_saved_view_name([saved('a', { name: 'View 1' }), saved('b', { name: 'Mine' })])).toBe('View 3')
  })
})

// ============================================================================
// View state
// ============================================================================

describe('view state', () => {
  const base = state_of(saved('a', { sort: [{ column: 'date', is_descending: false }], grouping: 'date' }))

  test('matches when filters set back to Any were never set', () => {
    const reset = { ...base, filters: { ...EMPTY_TABLE_FILTERS, title: ' ', dates: { due: 'any' as const }, marks: { notes: 'any' as const }, group_tag_ids: { area: '' } } }
    expect(is_same_state(base, reset)).toBe(true)
  })

  test('matches filters set in another order', () => {
    const first = { ...base, filters: { ...EMPTY_TABLE_FILTERS, group_tag_ids: { area: 'work', priority: 'high' } } }
    const second = { ...base, filters: { ...EMPTY_TABLE_FILTERS, group_tag_ids: { priority: 'high', area: 'work' } } }
    expect(is_same_state(first, second)).toBe(true)
  })

  test('differs by sort, grouping or a filter', () => {
    expect(is_same_state(base, { ...base, sort: [{ column: 'date', is_descending: true }] })).toBe(false)
    expect(is_same_state(base, { ...base, grouping: 'none' })).toBe(false)
    expect(is_same_state(base, { ...base, filters: { ...EMPTY_TABLE_FILTERS, streak: 'active' } })).toBe(false)
  })
})
