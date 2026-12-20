// Tasks as iCalendar to-dos (RFC 5545 VTODO), which calendars and other task apps read: an export plugin X-Tasks ships
// built in, so every device can hand its tasks to Thunderbird, a CalDAV server or another to-do app.

// ============================================================================
// Imports
// ============================================================================

import type { CatalogueRow, CatalogueTables, FormatContext } from '@x-tech-laboratories/x-app/catalogues'
import { define_transfer_plugin } from '@x-tech-laboratories/x-app/transfer_plugins'

// ============================================================================
// Text
// ============================================================================

// A text value with its backslashes, semicolons, commas and line breaks escaped.
export function ical_text(text: string): string {
  return text.replaceAll('\\', '\\\\').replaceAll(';', '\\;').replaceAll(',', '\\,').replace(/\r\n?|\n/g, '\\n')
}

// One content line folded at 75 octets, each further line starting with a space.
export function fold_line(line: string): string {
  const bytes = new TextEncoder()
  const parts: string[] = []
  let current = ''
  for (const char of line) {
    const limit = parts.length === 0 ? 75 : 74
    if (bytes.encode(current + char).length > limit) {
      parts.push(current)
      current = ''
    }
    current += char
  }
  parts.push(current)
  return parts.join('\r\n ')
}

// ============================================================================
// Dates
// ============================================================================

// A task's local date or time, "2027-01-15" or "2027-01-15T09:30", as a property: a date, or a floating local time.
export function ical_local(name: string, value: string): string | null {
  const date = /^(\d{4})-(\d\d)-(\d\d)$/.exec(value)
  if (date) return `${name};VALUE=DATE:${date[1]}${date[2]}${date[3]}`
  const time = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)/.exec(value)
  return time ? `${name}:${time[1]}${time[2]}${time[3]}T${time[4]}${time[5]}00` : null
}

// An instant, such as a created_at in ISO form, in UTC.
export function ical_utc(value: string | Date): string | null {
  const instant = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(instant.getTime())) return null
  return instant.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
}

// ============================================================================
// Writing
// ============================================================================

const text = (value: unknown): string => (typeof value === 'string' ? value : '')

// One VTODO's lines; DTSTART is left out when it is a date and DUE a time or the other way, which RFC 5545 forbids.
function todo_lines(task: CatalogueRow, categories: string[], stamp: string, uid_domain: string): string[] {
  const start = text(task.start_at) ? ical_local('DTSTART', text(task.start_at)) : null
  const due = text(task.due_at) ? ical_local('DUE', text(task.due_at)) : null
  const same_type = !start || !due || start.includes('VALUE=DATE') === due.includes('VALUE=DATE')
  const done = Number(task.is_done) === 1 || task.is_done === true
  const completed = done && text(task.done_at) ? ical_utc(text(task.done_at)) : null
  const created = text(task.created_at) ? ical_utc(text(task.created_at)) : null
  return [
    'BEGIN:VTODO',
    `UID:${String(task.id)}@${uid_domain}`,
    `DTSTAMP:${stamp}`,
    ...(created ? [`CREATED:${created}`] : []),
    `SUMMARY:${ical_text(text(task.title))}`,
    ...(text(task.notes) ? [`DESCRIPTION:${ical_text(text(task.notes))}`] : []),
    ...(start && same_type ? [start] : []),
    ...(due ? [due] : []),
    ...(text(task.recurrence) ? [`RRULE:${text(task.recurrence).replace(/^RRULE:/i, '')}`] : []),
    `STATUS:${done ? 'COMPLETED' : 'NEEDS-ACTION'}`,
    ...(completed ? [`COMPLETED:${completed}`] : []),
    ...(text(task.parent_id) ? [`RELATED-TO;RELTYPE=PARENT:${text(task.parent_id)}@${uid_domain}`] : []),
    ...(categories.length > 0 ? [`CATEGORIES:${categories.map(ical_text).join(',')}`] : []),
    'END:VTODO'
  ]
}

// Every task as a VTODO, its tags as categories, in one calendar.
export function write_icalendar(tables: CatalogueTables, context: Pick<FormatContext, 'app' | 'now'>): string {
  const tag_names = new Map((tables.tags ?? []).map((tag) => [String(tag.id), text(tag.name)]))
  const categories = new Map<string, string[]>()
  for (const link of tables.task_tags ?? []) {
    const name = tag_names.get(String(link.tag_id))
    if (!name) continue
    const list = categories.get(String(link.task_id)) ?? []
    list.push(name)
    categories.set(String(link.task_id), list)
  }
  const stamp = ical_utc(context.now)!
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:-//X-Tech Laboratories//${context.app.name} ${context.app.version}//EN`,
    ...(tables.tasks ?? []).flatMap((task) => todo_lines(task, categories.get(String(task.id)) ?? [], stamp, context.app.id)),
    'END:VCALENDAR'
  ]
  return lines.map(fold_line).join('\r\n') + '\r\n'
}

// ============================================================================
// Plugin
// ============================================================================

export const icalendar_plugin = define_transfer_plugin({
  id: 'x-tasks.icalendar',
  name: 'iCalendar',
  version: '1.0.0',
  kind: 'export',
  description: 'Exports tasks as iCalendar to-dos, which calendars, CalDAV servers and other task apps read.',
  start (context) {
    context.provide('export_format', 'icalendar', {
      catalogue: 'tasks',
      label: 'iCalendar',
      description: 'Tasks as to-dos a calendar or another task app reads, with their dates, repeats, subtasks and tags.',
      extension: 'ics',
      media_type: 'text/calendar',
      write: (tables, format_context) => write_icalendar(tables, format_context)
    })
  }
})
