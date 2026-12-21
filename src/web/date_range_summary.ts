// The choices a date range is edited with, and the one line that sums a range up in the Date ranges table.

import { date_point_label, type DateComparison, type Inclusivity } from '@x-tech-laboratories/x-app/date_ranges'

import type { DateRange, DateRangeSplit } from '../shared/settings.ts'

export const RANGE_COMPARISON_CHOICES: { value: DateComparison; label: string }[] = [
  { value: 'is_before', label: 'Before' },
  { value: 'is_between', label: 'Between' },
  { value: 'is_after', label: 'After' }
]

export const RANGE_INCLUSIVITY_CHOICES: { value: Inclusivity; label: string }[] = [
  { value: '[]', label: 'Both ends' },
  { value: '[)', label: 'Start only' },
  { value: '(]', label: 'End only' },
  { value: '()', label: 'Neither end' }
]

export const RANGE_SPLIT_CHOICES: { value: DateRangeSplit; label: string }[] = [
  { value: 'none', label: 'One heading' },
  { value: 'day', label: 'By day' },
  { value: 'week', label: 'By week' },
  { value: 'month', label: 'By month' }
]

const label_of = <Value extends string>(choices: { value: Value; label: string }[], value: Value): string => (choices.find((choice) => choice.value === value)?.label ?? value).toLowerCase()

// A range as one sentence, such as "Between start of today and end of today, both ends, one heading" or "After start of today, by month".
export function date_range_summary(range: DateRange): string {
  const from = date_point_label(range.from).toLowerCase()
  const to = date_point_label(range.to).toLowerCase()
  const headings = label_of(RANGE_SPLIT_CHOICES, range.split)
  if (range.comparison === 'is_before') return `Before ${to}, ${headings}`
  if (range.comparison === 'is_after') return `After ${from}, ${headings}`
  return `Between ${from} and ${to}, ${label_of(RANGE_INCLUSIVITY_CHOICES, range.inclusivity)}, ${headings}`
}
