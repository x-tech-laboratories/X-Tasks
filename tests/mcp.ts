import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

import type { FastifyInstance } from 'fastify'
import { build_server } from '@x-tech-laboratories/x-app/app/server'
import { AccountStore } from '@x-tech-laboratories/x-app/server/account_store'
import { EventStream } from '@x-tech-laboratories/x-app/server/events'
import { hash_password } from '@x-tech-laboratories/x-app/server/passwords'
import { file_sync_storage } from '@x-tech-laboratories/x-app/sync_file_storage'
import { create_sync_peer } from '@x-tech-laboratories/x-app/sync_peer'

import { app } from '../src/app.ts'
import { test_database } from './store.ts'

// ============================================================================
// The server for tests
// ============================================================================

// A made-up password for the throwaway admin these tests sign in as.
export const test_password = 'a long enough test password'

export interface TestServer {
  server: FastifyInstance
  changes: EventStream
  // The signed-in browser's cookie.
  cookie: string
  // One MCP request, as a signed-in client speaking the 2025 protocol makes it.
  mcp: (method: string, params?: unknown) => Promise<Record<string, unknown>>
  // One tool's answer, run through run_tool as a client of the search listing runs it, parsed, or its failure thrown.
  call_tool: (name: string, args?: Record<string, unknown>) => Promise<any>
}

// The base app's server on the open test database, with one admin signed in.
export async function start_test_server(web_folder = '/nonexistent'): Promise<TestServer> {
  const accounts = new AccountStore({ database: new DatabaseSync(':memory:'), app_name: 'X-Tasks', token_prefix: 'xtk', declared: new Map([['admin', hash_password(test_password)]]) })
  const sync = create_sync_peer({
    app: app.id,
    engine: app.sync_engine,
    database: test_database,
    storage: file_sync_storage({ file: join(mkdtempSync(join(tmpdir(), 'x-tasks-peers-')), 'sync-peers.json'), back_up_before_replace: async () => undefined }),
    device_name: 'X-Tasks test server'
  })
  const changes = new EventStream()
  const backup_methods = { list_backups: async () => [], create_backup: async () => ({ name: '', created_at: '', size: 0, is_automatic: false }), restore_backup: async () => undefined, remove_backup: async () => undefined, get_backup_schedule: () => ({ automatic: true, to_keep: 14 }), set_backup_schedule: () => undefined }
  const server = await build_server(app, { database: test_database, accounts, web_folder, sync, changes, backup_methods: backup_methods as never })
  const signed_in = await server.inject({ method: 'POST', url: '/api/login', payload: { name: 'admin', password: test_password } })
  const cookie = signed_in.cookies.map((each) => `${each.name}=${each.value}`).join('; ')

  async function mcp(method: string, params: unknown = {}): Promise<Record<string, unknown>> {
    const reply = await server.inject({
      method: 'POST',
      url: '/api/mcp',
      headers: { cookie, 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'mcp-protocol-version': '2025-06-18' },
      payload: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })
    })
    const data = /^data: (.+)$/m.exec(reply.body)?.[1] ?? reply.body
    return (JSON.parse(data) as { result: Record<string, unknown> }).result
  }

  async function call_tool(name: string, args: Record<string, unknown> = {}): Promise<any> {
    const result = (await mcp('tools/call', { name: 'run_tool', arguments: { name, arguments: args } })) as { isError?: boolean; content: { text: string }[] }
    const text = result.content[0]!.text
    if (result.isError) throw new Error(text)
    return text === 'done' ? undefined : JSON.parse(text)
  }

  await mcp('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'tests', version: '1' } })
  return { server, changes, cookie, mcp, call_tool }
}
