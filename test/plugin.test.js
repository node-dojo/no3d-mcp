import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import config from '../plugin/mcp.json' with { type:'json' }
import { readDesign } from '../recipe.js'

test('the phone skill examples work without tools and revise through MCP', async () => {
  const skill = readFileSync(new URL('../plugin/skills/no3d-design/SKILL.md', import.meta.url), 'utf8')
  const links = [...skill.matchAll(/\((https:\/\/no3d\.app\/(enclosures|bins)\/#no3d=1&[^)]+)\)/g)]
  assert.deepEqual(links.map(([, , kind]) => kind), ['enclosures', 'bins'])
  const {type, url} = config.mcpServers.no3d
  assert.equal(type, 'streamable-http')
  assert.equal(url, 'https://no3d.app/mcp')
  const client = new Client({name:'no3d-plugin-check',version:'1'})
  const transport = process.env.NO3D_TEST_HOSTED === '1'
    ? new StreamableHTTPClientTransport(new URL(url))
    : new StdioClientTransport({command:process.execPath, args:['bin/no3d-mcp.js']})
  await client.connect(transport)
  try {
    for (const [, link, kind] of links) {
      const draft = readDesign(kind, new URL(link).hash)
      assert.equal(draft.url, link)
      const enclosure = kind === 'enclosures'
      const changes = enclosure ? {back:'solid'} : {height:42}
      const response = await client.callTool({name:'update_design', arguments:{
        url:link, changes:enclosure ? {...changes,share:false} : changes,
      }})
      assert.ok(!response.isError, response.content[0].text)
      const revised = readDesign(kind, new URL(response.structuredContent.url).hash)
      assert.deepEqual(revised.parameters, {...draft.parameters,...changes})
    }
  } finally {
    await client.close()
  }
})
