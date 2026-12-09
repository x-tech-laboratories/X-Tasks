import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { start_test_server, test_password, type TestServer } from './mcp.ts'
import { close_test_database, open_test_database } from './store.ts'

// ============================================================================
// Setup
// ============================================================================

let test_server: TestServer
let device: { authorization: string }
let reader: { authorization: string }

beforeAll(async () => {
  const web_folder = join(mkdtempSync(join(tmpdir(), 'x-tasks-server-')), 'web')
  mkdirSync(web_folder, { recursive: true })
  writeFileSync(join(web_folder, 'index.html'), '<!doctype html><title>X-Tasks</title>')
  open_test_database()
  test_server = await start_test_server(web_folder)
  const signed_in = await test_server.server.inject({ method: 'POST', url: '/api/login', payload: { name: 'admin', password: test_password, device: 'tests' } })
  device = { authorization: `Bearer ${signed_in.json().token}` }
  const made = await test_server.server.inject({ method: 'POST', url: '/api/account/tokens', headers: { cookie: test_server.cookie }, payload: { name: 'reader', read_only: true } })
  reader = { authorization: `Bearer ${made.json().token}` }
})

afterAll(async () => {
  await test_server.server.close()
  close_test_database()
})

function post(headers: Record<string, string>, method: string, args: unknown = []) {
  return test_server.server.inject({ method: 'POST', url: `/api/call/${method}`, headers: { ...headers, 'content-type': 'application/json' }, payload: JSON.stringify(args) })
}

// ============================================================================
// Calls
// ============================================================================

describe('the server', () => {
  it('serves the page without a session and refuses a call without one', async () => {
    expect((await test_server.server.inject({ method: 'GET', url: '/' })).body).toContain('X-Tasks')
    expect((await post({}, 'list_tasks')).statusCode).toBe(401)
  })

  it("gives tokens X-Tasks's own prefix", () => {
    expect(device.authorization.startsWith('Bearer xtk_')).toBe(true)
  })

  it('runs the page calls with a device token, by list or by name', async () => {
    const added = await post(device, 'add_task', ['Water the plants', null, [], null])
    expect(added.json()).toMatchObject({ title: 'Water the plants' })
    const named = await post(device, 'set_task_title', { task_id: added.json().id, title: 'Water the ferns' })
    expect(named.statusCode).toBe(204)
    expect((await post(device, 'list_tasks')).json().map((task: { title: string }) => task.title)).toContain('Water the ferns')
  })

  it('answers the item calls to a read-only token and refuses it a change', async () => {
    const added = (await post(device, 'add_task', ['Read the item calls', null, [], null])).json()
    await post(device, 'set_task_notes', [added.id, 'The **whole** notes'])

    const [found] = (await post(reader, 'search_items', ['item calls'])).json()
    expect(found).toMatchObject({ kind: 'task', title: 'Read the item calls', link: `x-tasks://task/${found.id}` })
    expect((await post(reader, 'get_item_texts', [[found.id]])).json()).toMatchObject([{ id: found.id, text: 'The **whole** notes', format: 'markdown' }])
    expect((await post(reader, 'add_task', ['Not allowed', null, [], null])).statusCode).toBe(403)
  })
})

// ============================================================================
// MCP
// ============================================================================

describe('the MCP endpoint at /api/mcp', () => {
  function rpc(headers: Record<string, string>, method: string, params: Record<string, unknown> = {}) {
    return test_server.server.inject({
      method: 'POST',
      url: '/api/mcp',
      headers: { ...headers, 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'mcp-protocol-version': '2025-06-18' },
      payload: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })
    })
  }

  it('refuses a call without a token', async () => {
    expect((await rpc({}, 'tools/list')).statusCode).toBe(401)
  })

  // Clients see three tools and find X-Tasks's own through search_tools, so their schemas stay out of every conversation.
  it("lists the search tools, and finds X-Tasks's tools, not the page's calls, with a signed-in token", async () => {
    const result_of = (body: string) => (JSON.parse(/^data: (.+)$/m.exec(body)?.[1] ?? body) as { result: Record<string, any> }).result
    const listed = result_of((await rpc(device, 'tools/list')).body).tools.map((tool: { name: string }) => tool.name)
    expect(listed.sort()).toEqual(['run_read_tool', 'run_tool', 'search_tools'])

    const searched = result_of((await rpc(device, 'tools/call', { name: 'search_tools', arguments: {} })).body)
    const names = JSON.parse(searched.content[0].text).tools.map((tool: { name: string }) => tool.name)
    expect(names).toEqual(expect.arrayContaining(['list_tasks', 'add_task', 'update_task', 'complete_task', 'get_item_texts']))
    expect(names).not.toContain('set_task_title')
  })

  it('runs a tool against the server database', async () => {
    expect(await test_server.call_tool('add_task', { title: 'Added through MCP', due_at: '2026-12-01' })).toMatchObject({ title: 'Added through MCP', due_at: '2026-12-01' })
    expect((await post(device, 'list_tasks')).json().map((task: { title: string }) => task.title)).toContain('Added through MCP')
  })

  it('lets a read-only token run the tools that only read', async () => {
    const read = await rpc(reader, 'tools/call', { name: 'run_read_tool', arguments: { name: 'list_timers', arguments: {} } })
    expect(read.statusCode).toBe(200)
    expect(read.body).not.toContain('"isError":true')
    const refused = await rpc(reader, 'tools/call', { name: 'run_tool', arguments: { name: 'add_task', arguments: { title: 'No' } } })
    expect(refused.body).toContain('This token can only read.')
  })
})
