import { describe, expect, it } from 'vitest'

import { fold_line, ical_local, ical_text, ical_utc, write_icalendar } from '../src/shared/transfer/icalendar.ts'

const context = { app: { id: 'x-tasks', name: 'X-Tasks', version: '1.2.0' }, now: new Date('2026-12-20T10:00:00Z') }

const task = (fields: Record<string, unknown>) => ({ id: 't1', title: 'Renew passport', notes: '', is_done: 0, done_at: null, start_at: null, due_at: null, recurrence: '', created_at: '2026-12-01T08:00:00.000Z', parent_id: null, ...fields })

const todos = (text: string): string[] => text.split('\r\n').join('\n').replace(/\n /g, '').split('\n')

describe('iCalendar values', () => {
  it('escapes text', () => {
    expect(ical_text('a\\b; c, d\ne')).toBe('a\\\\b\\; c\\, d\\ne')
  })

  it('writes a local date as a date and a local time as a floating time', () => {
    expect(ical_local('DUE', '2027-01-15')).toBe('DUE;VALUE=DATE:20270115')
    expect(ical_local('DUE', '2027-01-15T09:30')).toBe('DUE:20270115T093000')
    expect(ical_local('DUE', 'soon')).toBeNull()
    expect(ical_utc('2026-12-01T08:00:00.123Z')).toBe('20261201T080000Z')
    expect(ical_utc('never')).toBeNull()
  })

  it('folds a long line at 75 octets, counting bytes', () => {
    const folded = fold_line(`SUMMARY:${'é'.repeat(60)}`)
    for (const line of folded.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75)
    expect(folded.split('\r\n').map((line, index) => (index === 0 ? line : line.slice(1))).join('')).toBe(`SUMMARY:${'é'.repeat(60)}`)
  })
})

describe('write_icalendar', () => {
  it('writes each task as a VTODO with its dates, repeat, parent and tags', () => {
    const text = write_icalendar({
      tasks: [
        task({ notes: 'Two photos,\nform A', start_at: '2027-01-10', due_at: '2027-01-15', recurrence: 'FREQ=YEARLY' }),
        task({ id: 't2', title: 'Photos', parent_id: 't1', is_done: 1, done_at: '2026-12-19T17:00:00.000Z', start_at: '2027-01-10', due_at: '2027-01-12T09:30' })
      ],
      tags: [{ id: 'g1', name: 'Errands' }, { id: 'g2', name: 'Home, admin' }],
      task_tags: [{ task_id: 't1', tag_id: 'g1' }, { task_id: 't1', tag_id: 'g2' }, { task_id: 't2', tag_id: 'gone' }]
    }, context)
    expect(text.endsWith('\r\n')).toBe(true)
    expect(todos(text)).toEqual([
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//X-Tech Laboratories//X-Tasks 1.2.0//EN',
      'BEGIN:VTODO', 'UID:t1@x-tasks', 'DTSTAMP:20261220T100000Z', 'CREATED:20261201T080000Z', 'SUMMARY:Renew passport',
      'DESCRIPTION:Two photos\\,\\nform A', 'DTSTART;VALUE=DATE:20270110', 'DUE;VALUE=DATE:20270115', 'RRULE:FREQ=YEARLY',
      'STATUS:NEEDS-ACTION', 'CATEGORIES:Errands,Home\\, admin', 'END:VTODO',
      // A date start with a timed due is left out, as RFC 5545 asks both of one type.
      'BEGIN:VTODO', 'UID:t2@x-tasks', 'DTSTAMP:20261220T100000Z', 'CREATED:20261201T080000Z', 'SUMMARY:Photos',
      'DUE:20270112T093000', 'STATUS:COMPLETED', 'COMPLETED:20261219T170000Z', 'RELATED-TO;RELTYPE=PARENT:t1@x-tasks', 'END:VTODO',
      'END:VCALENDAR', ''
    ])
  })

  it('writes an empty calendar when there are no tasks', () => {
    expect(todos(write_icalendar({}, context))).toEqual(['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//X-Tech Laboratories//X-Tasks 1.2.0//EN', 'END:VCALENDAR', ''])
  })
})

describe('the iCalendar plugin in X-Tasks', () => {
  it('is a row of the tasks beside JSON and CSV, and exports the tasks', async () => {
    const { DatabaseSync } = await import('node:sqlite')
    const { app } = await import('../src/app.ts')
    const database = new DatabaseSync(':memory:')
    app.open_store(database)
    const calls = app.bind_methods(() => database, () => undefined)
    const tasks = (await calls.list_transfer_formats()).find((formats) => formats.catalogue === 'tasks')!
    expect(tasks.exports.map((format) => format.id)).toEqual(['json', 'csv', 'icalendar'])
    database.prepare("INSERT INTO tasks (id, title, created_at, due_at) VALUES ('t9', 'Water plants', '2026-12-01T08:00:00.000Z', '2027-01-02')").run()
    const file = await calls.export_catalogue('tasks', 'icalendar')
    expect(file).toMatchObject({ name: expect.stringMatching(/^x-tasks-tasks-.*\.ics$/), media_type: 'text/calendar' })
    expect(file.text).toContain('SUMMARY:Water plants\r\nDUE;VALUE=DATE:20270102\r\n')
  })
})
