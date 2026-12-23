import { DatabaseSync } from 'node:sqlite'
import { describe, expect, it } from 'vitest'

import { migrate } from '@x-tech-laboratories/x-app/sql'
import { app } from '../src/app.ts'
import { task_migrations } from '../src/shared/task_database.ts'

// ============================================================================
// Helpers
// ============================================================================

// The steps the last version before the base app ran, counted in user_version.
const released_steps = 31

// A database as that version left it.
function older_database(settings: Record<string, unknown> = {}): DatabaseSync {
  const database = new DatabaseSync(':memory:')
  migrate(database, task_migrations.slice(0, released_steps))
  database.prepare("INSERT INTO tasks (id, title, created_at) VALUES ('t1', 'Kept', '2026-11-01T00:00:00Z')").run()
  for (const [key, value] of Object.entries(settings)) database.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run(key, JSON.stringify(value))
  return database
}

function versions(database: DatabaseSync): Record<string, number> {
  return Object.fromEntries((database.prepare('SELECT owner, version FROM schema_versions').all() as { owner: string; version: number }[]).map((row) => [row.owner, row.version]))
}

// ============================================================================
// The app
// ============================================================================

describe('the app', () => {
  it('keeps its ports, token prefix, link scheme and MCP port', () => {
    expect(app).toMatchObject({ id: 'x-tasks', ports: { server: 3918, peer: 23928 }, token_prefix: 'xtk', link_scheme: 'x-tasks', local_mcp: { default_port: 3917 }, database_file: 'tasks.db' })
  })

  it('offers its own tools over MCP, and the page its own calls', () => {
    expect(Object.keys(app.mcp.api)).toEqual(expect.arrayContaining(['list_tasks', 'complete_task', 'update_task', 'list_timers', 'search_items']))
    expect(app.method_names).toEqual(expect.arrayContaining(['list_tasks', 'set_task_done', 'get_settings', 'set_setting']))
    expect(app.method_names).not.toContain('complete_task')
  })

  it('makes a new database with the preset tag groups', () => {
    const database = new DatabaseSync(':memory:')
    app.open_store(database)
    const methods = app.bind_methods(() => database, () => undefined)

    expect(methods.list_tag_groups().map((group) => group.id)).toEqual(expect.arrayContaining(['area', 'priority', 'type', 'filters']))
    expect(versions(database)).toEqual(expect.objectContaining({ settings: 1, tasks: task_migrations.length }))
  })
})

describe('an older database', () => {
  it('moves its step count onto the base and runs only the new steps, keeping its tasks', () => {
    const database = older_database()
    expect(app.needs_upgrade(database)).toBe(true)
    app.open_store(database)

    expect(versions(database)).toEqual(expect.objectContaining({ settings: 1, tasks: task_migrations.length }))
    expect(app.bind_methods(() => database, () => undefined).list_tasks().map((task) => task.title)).toEqual(['Kept'])
    expect(app.needs_upgrade(database)).toBe(false)
  })

  it("moves this device's backup schedule into the base's setting", () => {
    const database = older_database({ auto_backup: false, auto_backups_to_keep: 5 })
    app.open_store(database)

    expect(app.read_backup_schedule(database)).toEqual({ automatic: false, to_keep: 5 })
  })

  it('keeps every version while pruning was off, and the days set while it was on', () => {
    const off = older_database({ prune_history: false, history_days: 30 })
    app.open_store(off)
    expect(app.bind_methods(() => off, () => undefined).get_settings().history_days).toBe(0)

    const on = older_database({ prune_history: true, history_days: 30 })
    app.open_store(on)
    expect(app.bind_methods(() => on, () => undefined).get_settings().history_days).toBe(30)

    const never_set = older_database()
    app.open_store(never_set)
    expect(app.bind_methods(() => never_set, () => undefined).get_settings().history_days).toBe(0)
  })

  it('keeps the history of a task changed after the move', () => {
    const database = older_database()
    app.open_store(database)
    const methods = app.bind_methods(() => database, () => undefined)
    methods.set_task_title('t1', 'Renamed')

    expect(methods.list_task_versions('t1').map((version) => version.snapshot.title)).toEqual(['Renamed', 'Kept'])
  })
})
