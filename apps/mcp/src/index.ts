import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { createApi } from './api'
import { createMcpServer } from './tools'

/**
 * The Notecyclopedia MCP server over stdio, started by Claude Desktop, Claude Code or another MCP client. It reads the
 * app at NC_API_URL (default http://localhost:3001) with the personal access token in NC_TOKEN (Profile → Access
 * tokens). Links it gives point at NC_APP_URL (default: NC_API_URL; set it when the app opens at another address,
 * such as the Vite dev server). Nothing may be written to stdout but the protocol, so messages go to stderr.
 */
const token = process.env.NC_TOKEN?.trim()
if (!token) {
  console.error('Set NC_TOKEN to a Notecyclopedia access token (Profile → Access tokens).')
  process.exit(1)
}
const baseUrl = process.env.NC_API_URL?.trim() || 'http://localhost:3001'
const appUrl = process.env.NC_APP_URL?.trim() || baseUrl

await createMcpServer(createApi({ baseUrl, token }), { appUrl }).connect(new StdioServerTransport())
console.error(`Notecyclopedia MCP server reading ${baseUrl}`)
