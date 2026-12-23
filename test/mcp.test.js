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
    assert.equal(tools.length, 13)
    const call = async (name, args = {}) => {
      const data = await client.callTool({name,arguments:args})
      assert.ok(!data.isError, data.content[0].text)
      return data.structuredContent
    }
    const {boards} = await call('list_boards')
    assert.ok(boards.some(b => b.id === 'hud'))
    const board = 'es3c35p'
    assert.deepEqual(boards.find(b => b.id === board)?.pcbMm, [54.5,101.5,1.6])
    const lcd = await call('create_enclosure', {board})
    assert.deepEqual(lcd.warnings, [])
    assert.deepEqual(readDesign('enclosures', new URL(lcd.url).hash).settings, {board})
    const bezel = await call('update_design', {url:lcd.url, changes:{front:'bezel'}})
    assert.deepEqual((await call('inspect_design', {url:bezel.url})).parameters, {board,front:'bezel'})
    assert.equal((await call('search_components',{query:'din-912-m3x8'})).items[0].spec.pitchMm, 0.5)
    assert.equal((await call('search_components',{query:'adafruit-3923'})).items[0].revision >= 2, true)
    const custom={board:'custom',pcbWidth:135,pcbDepth:101.5,front:'lid',depth:27}
    const parts=[{kind:'module'}, {kind:'speaker',at:[29,0,-12]}, {size:[11,8,4]},
      {kind:'module'}, {component:'din-912-m3x8',at:[56,31,-12]}]
    const mix=await call('create_enclosure',{...custom,parts,share:false})
    assert.equal(mix.assemblyMatch,undefined)
    assert.deepEqual(mix.parameters.parts.map(p=>p.kind??p.component.id),['module','speaker','box','module','din-912-m3x8'])
    assert.equal(new Set(mix.parameters.parts.map(p=>p.instance)).size,5)
    assert.deepEqual(mix.parameters.parts[1].at,parts[1].at)
    assert.deepEqual(mix.parameters.parts[2].size,parts[2].size)
    assert.deepEqual((await call('inspect_design',{url:mix.url})).parameters,mix.parameters)
    const changed=await call('update_design',{url:mix.url,changes:{parts:[{instance:'p1',remove:true},{instance:'p4',size:[18,9,4]}],share:false}})
    assert.deepEqual(changed.parameters.parts.map(p=>p.instance),['p2','p3','p4','p5'])
    assert.deepEqual(changed.parameters.parts[2].size,[18,9,4])
    assert.equal(changed.parameters.pcbDepth,101.5)
    assert.equal(changed.parameters.pcbWidth,135)
    assert.equal(changed.parameters.front,'lid')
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

test('hosted library picks up new revisions and keeps its cache when GitHub is down', async () => {
  const {hostedLibrary} = await import('../library.js')
  let time = 1000, calls = 0, revision = 1
  const library = hostedLibrary(async url => {
    calls++
    if (!revision) throw Error('offline')
    const items = url.endsWith('/parts/index.json')
      ? [{id:'test-part',name:'Test',revision,category:'hardware',sizeMm:[12,4,8]}] : []
    return Response.json({schema:1,items})
  }, () => time)
  const [first, other] = await Promise.all([library(), library()])
  assert.equal(calls,2)
  assert.equal(first,other)
  assert.equal(first.source,'github')
  assert.equal(first.components.find(c => c.id === 'test-part').revision,1)
  revision++
  time += 300001
  const updated = await library()
  assert.equal(updated.components.find(c => c.id === 'test-part').revision,2)
  revision = 0
  time += 300001
  const stale = await library()
  assert.equal(stale.source,'cached')
  assert.equal(stale.components,updated.components)
  const cold = hostedLibrary(async () => { throw Error('offline') })
  assert.equal((await cold()).source,'bundled')
})
