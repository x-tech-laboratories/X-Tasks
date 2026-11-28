import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import type { FastifyInstance } from 'fastify'

import { create_mcp_server } from '../daemon/mcp_server'

// ============================================================================
// MCP route
// ============================================================================

// Serves the desktop app's MCP tools at <prefix>/mcp, behind the server's sign-in, so assistants elsewhere reach them with a token.
// The sign-in refuses a read-only token here, since every MCP message is a POST and a tool may change tasks.
// Each request gets its own server and transport, so no session state is kept between calls.
export function register_mcp_route(api: FastifyInstance, on_change: () => void): void {
  api.all('/mcp', async (request, reply) => {
    reply.hijack()
    const server = create_mcp_server(on_change)
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })
    reply.raw.on('close', () => {
      void transport.close()
      void server.close()
    })
    await server.connect(transport)
    await transport.handleRequest(request.raw, reply.raw, request.body)
  })
}
