import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { createServer } from 'node:net'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { start_daemon, type Daemon } from '@x-tech-laboratories/x-app/app/daemon'
import { call_daemon } from '@x-tech-laboratories/x-app/local_daemon'
import { migrate } from '@x-tech-laboratories/x-app/sql'

import { app } from '../src/app.ts'
import { move_older_settings } from '../src/daemon/older_settings.ts'
import { notice_services } from '../src/daemon/notices.ts'
import { task_migrations } from '../src/shared/task_database.ts'

vi.mock('@x-tech-laboratories/x-app/agent/desktop_notify', () => ({
  Notifier: class {
    show(): Promise<void> {
      return Promise.resolve()
    }
    cancel_all(): void {}
  }
}))

// ============================================================================
// Setup
// ============================================================================

let daemon: Daemon | null = null

afterEach(async () => {
  await daemon?.shut_down()
  daemon = null
})

// A free port from the system; the tests do not use the app's own peer port, which a running X-Tasks or the previous test's node may hold.
function free_port(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer()
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as { port: number }
      server.close(() => resolve(port))
    })
  })
}

// A database as the version before the base app left it, holding its desktop and MCP settings.
function older_database(folder: string, settings: Record<string, unknown>): string {
  const path = join(folder, 'tasks.db')
  const database = new DatabaseSync(path)
  migrate(database, task_migrations.slice(0, 31))
  for (const [key, value] of Object.entries(settings)) database.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run(key, JSON.stringify(value))
  database.close()
  return path
}

// ============================================================================
// The daemon
// ============================================================================

describe('the desktop daemon', () => {
  it('answers the page calls on its socket, and stops for good when asked', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'x-tasks-daemon-'))
    const socket_path = join(folder, 'daemon.sock')
    const stopped = vi.fn()
    daemon = await start_daemon(app, { database_path: join(folder, 'tasks.db'), socket_path, on_stopped: stopped, services: notice_services, icon_path: '/icon.png', default_peer_port: await free_port() })

    const added = (await call_daemon(socket_path, '/api/call/add_task', ['From the window', null, [], null])) as { id: string }
    expect(((await call_daemon(socket_path, '/api/call/list_tasks', [])) as { id: string }[]).map((task) => task.id)).toContain(added.id)

    await call_daemon(socket_path, '/api/daemon/stop_daemon', [])
    await vi.waitFor(() => expect(stopped).toHaveBeenCalled())
    daemon = null
  })

  it('stops a while after its last window when it is not to keep running in the background', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'x-tasks-daemon-'))
    writeFileSync(join(folder, 'desktop.json'), JSON.stringify({ keep_running_in_background: false }))
    const stopped = vi.fn()
    daemon = await start_daemon(app, { database_path: join(folder, 'tasks.db'), socket_path: join(folder, 'daemon.sock'), on_stopped: stopped, unused_exit_ms: 50, unused_check_ms: 10, default_peer_port: await free_port() })

    await vi.waitFor(() => expect(stopped).toHaveBeenCalled())
    daemon = null
  })

  it('leaves a second daemon on the same database to the first', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'x-tasks-daemon-'))
    const options = { database_path: join(folder, 'tasks.db'), socket_path: join(folder, 'daemon.sock'), on_stopped: () => undefined, default_peer_port: await free_port() }
    daemon = await start_daemon(app, options)

    expect(await start_daemon(app, options)).toBeNull()
  })
})

describe('settings an older version kept in the database', () => {
  it('move into the desktop and MCP settings files once', () => {
    const folder = mkdtempSync(join(tmpdir(), 'x-tasks-older-'))
    const path = older_database(folder, { show_tray_icon: false, start_at_login: false, mcp_enabled: true, mcp_port: 4000, theme: 'dark' })

    move_older_settings(path)

    expect(JSON.parse(readFileSync(join(folder, 'desktop.json'), 'utf8'))).toEqual({ show_tray_icon: false, start_at_login: false })
    expect(JSON.parse(readFileSync(join(folder, 'mcp.json'), 'utf8'))).toEqual({ enabled: true, port: 4000 })

    writeFileSync(join(folder, 'desktop.json'), JSON.stringify({ show_tray_icon: true }))
    move_older_settings(path)
    expect(JSON.parse(readFileSync(join(folder, 'desktop.json'), 'utf8'))).toEqual({ show_tray_icon: true })
  })

  it('write nothing for a database that held none of them, or none at all', () => {
    const folder = mkdtempSync(join(tmpdir(), 'x-tasks-older-'))
    move_older_settings(join(folder, 'missing.db'))
    move_older_settings(older_database(folder, {}))

    expect(existsSync(join(folder, 'desktop.json'))).toBe(false)
    expect(existsSync(join(folder, 'mcp.json'))).toBe(false)
  })
})
