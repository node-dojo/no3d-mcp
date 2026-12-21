import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import handle from '../http.js'
import { readDesign } from '../recipe.js'

async function verify(transport) {
  const client = new Client({ name: 'smoke', version: '1' })
  await client.connect(transport)
  try {
    const {tools} = await client.listTools()
    assert.equal(tools.length, 6)
    const call = async (name, args = {}) => {
      const data = await client.callTool({name,arguments:args})
      assert.ok(!data.isError, data.content[0].text)
      return data.structuredContent
    }
    assert.ok((await call('list_boards')).boards.some(b => b.id === 'hud'))
    assert.equal((await call('search_components',{query:'din-912-m3x8'})).items[0].spec.pitchMm, 0.5)
    assert.equal((await call('search_components',{query:'adafruit-3923'})).items[0].revision >= 2, true)
    const input = {board:'hud', placement:'desk', stand:false, back:'lattice', seed:44}
    const {url} = await call('create_enclosure', input)
    const {settings} = readDesign('enclosures', new URL(url).hash)
    assert.deepEqual(settings, {...input, back:'web'})
    const revised = await call('update_design',{url, changes:{back:'solid', wall:3}})
    assert.deepEqual(revised.parameters,{...input,back:'solid',wall:3})
    assert.deepEqual((await call('inspect_design',{url})).parameters,input)
    const bins = await call('create_bins',{width:210, depth:126, height:30, seed:0, maxMult:8})
    assert.equal(bins.warnings.length,1)
    assert.deepEqual(readDesign('bins', new URL(bins.url).hash).settings,{W:210,D:126,H:30,seed:0,maxMult:6})
    const bad = await client.callTool({name:'inspect_design',arguments:{url:'https://invalid.example/bins/#no3d=1'}})
    assert.equal(bad.isError,true)
  } finally {
    await client.close()
  }
}
test('stdio editor round trip', () =>
  verify(new StdioClientTransport({command:process.execPath, args:['bin/no3d-mcp.js']})))
test('stateless HTTP editor round trip', async t => {
  const app = createServer(handle)
  await new Promise(resolve => app.listen(0,'127.0.0.1',resolve))
  t.after(() => app.close())
  const url = new URL('http://127.0.0.1:' + app.address().port + '/mcp')
  await verify(new StreamableHTTPClientTransport(url))
  assert.equal((await fetch(url)).status,405)
  assert.equal((await fetch(url,{method:'POST',headers:{origin:'https://invalid.example'}})).status,403)
})
