import type { GanttScale } from '../shared/settings.ts'

// ============================================================================
// Gantt scales
// ============================================================================

// Kept apart from the chart, so the toolbar can offer them before the chart's library loads.
export const GANTT_SCALE_CHOICES: { value: GanttScale; label: string; mode: string }[] = [
  { value: 'day', label: 'Days', mode: 'Day' },
  { value: 'week', label: 'Weeks', mode: 'Week' },
  { value: 'month', label: 'Months', mode: 'Month' }
]
