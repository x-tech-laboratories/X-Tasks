// @vitest-environment jsdom
import '@x-tech-laboratories/x-app/web/react/test_stubs'

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'

import { DEFAULT_SETTINGS, type DateRange } from '../src/shared/settings.ts'
import { date_range_summary } from '../src/web/date_range_summary.ts'
import { DateRangesEditor } from '../src/web/SettingsPage.tsx'

afterEach(cleanup)

const RANGE: DateRange = { id: 'r', name: 'R', comparison: 'is_between', from: 'start_of_this_day', to: 'end_of_this_day', inclusivity: '[]', split: 'none' }

// ============================================================================
// Summary
// ============================================================================

describe('date_range_summary', () => {
  test('a range between two points names both, which ends it holds and its headings', () => {
    expect(date_range_summary(RANGE)).toBe('Between start of today and end of today, both ends, one heading')
    expect(date_range_summary({ ...RANGE, from: 'now', to: 'end_of_next_week', inclusivity: '()', split: 'day' })).toBe('Between now and end of next week, neither end, by day')
  })

  test('a range before a point names only that point and its headings', () => {
    expect(date_range_summary({ ...RANGE, comparison: 'is_before', to: 'start_of_this_week', split: 'week' })).toBe('Before start of this week, by week')
  })

  test('a range after a point names only that point and its headings', () => {
    expect(date_range_summary({ ...RANGE, comparison: 'is_after', split: 'month' })).toBe('After start of today, by month')
  })
})

// ============================================================================
// Editor
// ============================================================================

describe('DateRangesEditor', () => {
  test('each row shows a range by name and summary', () => {
    render(<DateRangesEditor ranges={DEFAULT_SETTINGS.date_ranges} on_change={() => {}} />)

    const later = screen.getByText('Later').closest('tr') as HTMLElement
    expect(within(later).getByText('After start of today, by month')).toBeTruthy()
  })

  test('Edit opens the range in a dialog showing only the points its comparison uses, and Save keeps the change', () => {
    const on_change = vi.fn()
    render(<DateRangesEditor ranges={DEFAULT_SETTINGS.date_ranges} on_change={on_change} />)

    fireEvent.click(screen.getByRole('button', { name: 'Edit Today' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('combobox', { name: 'From' })).toHaveProperty('value', 'start_of_this_day')
    expect(within(dialog).getByRole('combobox', { name: 'Ends' })).toHaveProperty('value', '[]')

    fireEvent.click(within(within(dialog).getByRole('radiogroup', { name: 'Comparison' })).getByRole('radio', { name: 'Before' }))
    expect(within(dialog).queryByRole('combobox', { name: 'From' })).toBeNull()
    expect(within(dialog).queryByRole('combobox', { name: 'Ends' })).toBeNull()
    expect(on_change).not.toHaveBeenCalled()

    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    expect(on_change.mock.calls[0]![0][1]).toMatchObject({ id: 'today', comparison: 'is_before', to: 'end_of_this_day' })
  })

  test('Add range adds a range only once its dialog is saved', () => {
    const on_change = vi.fn()
    render(<DateRangesEditor ranges={DEFAULT_SETTINGS.date_ranges} on_change={on_change} />)

    fireEvent.click(screen.getByRole('button', { name: 'Add range' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }))
    expect(on_change).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Add range' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Save' }))
    expect(on_change.mock.calls[0]![0]).toHaveLength(DEFAULT_SETTINGS.date_ranges.length + 1)
  })

  test('a range moves by its grip and is taken out by its Remove button', () => {
    const on_change = vi.fn()
    render(<DateRangesEditor ranges={DEFAULT_SETTINGS.date_ranges} on_change={on_change} />)

    fireEvent.keyDown(screen.getByRole('button', { name: 'Move Today' }), { key: 'ArrowDown' })
    expect(on_change.mock.calls[0]![0].map((range: { id: string }) => range.id).indexOf('today')).toBe(2)

    fireEvent.click(screen.getByRole('button', { name: 'Remove Today' }))
    expect(on_change.mock.calls[1]![0].some((range: { id: string }) => range.id === 'today')).toBe(false)
  })
})
