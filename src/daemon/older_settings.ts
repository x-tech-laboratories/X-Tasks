import { existsSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

// ============================================================================
// Settings an older version kept in the database
// ============================================================================

// The desktop app's switches and its MCP endpoint were settings rows of this device's own; the base app keeps them in
// desktop.json and mcp.json beside the database, so they move there once, before the daemon opens the database.

function stored_settings(database_path: string): Map<string, unknown> {
  const database = new DatabaseSync(database_path, { readOnly: true })
  try {
    const has_settings = database.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'settings'").get() !== undefined
    if (!has_settings) return new Map()
    const rows = database.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[]
    return new Map(rows.map((row) => [row.key, JSON.parse(row.value) as unknown]))
  } finally {
    database.close()
  }
}

// Writes each file only where it is missing and the database held one of its settings.
export function move_older_settings(database_path: string): void {
  if (!existsSync(database_path)) return
  const folder = dirname(database_path)
  const desktop_file = join(folder, 'desktop.json')
  const mcp_file = join(folder, 'mcp.json')
  if (existsSync(desktop_file) && existsSync(mcp_file)) return

  const stored = stored_settings(database_path)
  const flag = (key: string): boolean | undefined => (typeof stored.get(key) === 'boolean' ? (stored.get(key) as boolean) : undefined)
  const desktop = Object.fromEntries(['show_tray_icon', 'keep_running_in_background', 'start_at_login'].flatMap((key) => (flag(key) === undefined ? [] : [[key, flag(key)]])))
  if (!existsSync(desktop_file) && Object.keys(desktop).length > 0) writeFileSync(desktop_file, JSON.stringify(desktop, null, 2))

  const port = stored.get('mcp_port')
  if (!existsSync(mcp_file) && (flag('mcp_enabled') !== undefined || typeof port === 'number')) {
    writeFileSync(mcp_file, JSON.stringify({ enabled: flag('mcp_enabled') ?? false, ...(typeof port === 'number' ? { port } : {}) }, null, 2))
  }
}
