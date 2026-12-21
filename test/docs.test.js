import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'

const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8')
const guide = readFileSync(new URL('../docs/tools.md', import.meta.url), 'utf8')
const examples = Object.fromEntries([...readme.matchAll(/^\[(\w+)\]: (https:\/\/no3d\.app\/\S+)/gm)].map(([,id,url]) => [id,url]))
const calls = [...guide.matchAll(/```json\n([\s\S]*?)\n```/g)].map(([,input]) => JSON.parse(input))

test('documented MCP calls reproduce the linked designs', async () => {
  const client = new Client({name:'no3d-documentation',version:'1'})
  const transport = process.env.NO3D_TEST_HOSTED === '1'
    ? new StreamableHTTPClientTransport(new URL('https://no3d.app/mcp'))
    : new StdioClientTransport({command:process.execPath, args:['bin/no3d-mcp.js']})
  await client.connect(transport)
  try {
    const {tools} = await client.listTools()
    const results = {}
    for (const call of calls) {
      const response = await client.callTool(call)
      assert.ok(!response.isError, response.content[0].text)
      results[call.name] = response.structuredContent
    }
    for (const tool of tools) assert.ok(results[tool.name], 'Missing example for ' + tool.name)
    assert.deepEqual(results.list_boards.boards.find(b => b.id === 'hud').pcbMm, [132,80.3,1.6])
    assert.ok(results.search_components.total > 0)
    for (const [tool, example] of Object.entries({
      create_enclosure:'lattice', update_design:'solid', create_bins:'drawer', inspect_design:'drawer',
    })) {
      const {url, warnings} = results[tool]
      assert.equal(url, examples[example])
      assert.ok(guide.includes('](' + url + ')'))
      assert.deepEqual(warnings, [])
    }
  } finally {
    await client.close()
  }
})
