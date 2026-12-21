import { NodeStreamableHTTPServerTransport } from '@modelcontextprotocol/node'
import { createServer } from './mcp.js'
import { hostedLibrary } from './library.js'

const library = hostedLibrary()
const origins = new Set(['https://no3d.app', 'https://chatgpt.com', 'https://claude.ai'])

export default async function handleMcp(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.headers.origin && !origins.has(req.headers.origin)) {
    res.writeHead(403).end()
    return
  }
  if (req.method !== 'POST') {
    res.writeHead(405, { Allow: 'POST', 'Content-Type': 'text/plain; charset=utf-8' })
    res.end('NO3D MCP uses Streamable HTTP. See https://no3d.app/agents for setup.')
    return
  }
  const transport = new NodeStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  })
  const server = createServer(library)
  res.once('close', () => { void server.close() })
  await server.connect(transport)
  await transport.handleRequest(req, res, req.body)
}
