import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { shareLayout, verifyLayout, expandLayout } from '../sharing.js'
import { Client } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { enclosure } from '../placement.js'
import { readDesign } from '../recipe.js'
import { assemblyLink, saveAssembly, readAssembly } from '../assemblies.js'
import { fromEditor } from '../assembly.js'

const resolver={board:async()=>undefined,resolve:()=>assert.fail('a saved part must not be looked up or republished')}
const url='https://no3d.app/enclosures/#no3d=1&board=hud&depth=26&assembly=crowpanel-audio@1'
test('save, edit, reuse a pinned subassembly and keep previous link independent',async()=>{
  const client=new Client({name:'assembly-check',version:'1'})
  await client.connect(new StdioClientTransport({command:process.execPath,args:['bin/no3d-mcp.js']}))
  const call=async(name,args)=>{
    const r=await client.callTool({name,arguments:args})
    assert.ok(!r.isError,r.content[0].text)
    return r.structuredContent
  }
  try{
    const {items}=await call('search_assemblies',{query:'audio'})
    assert.equal(items[0].ref,'crowpanel-audio@1')
    const saved=await call('save_assembly',{id:'battery-speaker',url})
    const edit=await call('update_design',{url:saved.url,changes:{parts:[{instance:'p2',at:[31,0,-12]}]}})
    const latest=await call('save_assembly',{url:edit.url})
    assert.equal(latest.assembly.revision,2)
    const first=await call('get_assembly',{ref:saved.ref})
    assert.deepEqual(first.assembly.parts[1].at,[42,12,-13])
    const joined=await call('create_enclosure',{board:'hud',depth:26,assemblies:[
      {ref:latest.ref,offset:[-2,0,0]},{ref:saved.ref,instances:['p2'],offset:[0,-25,0]}]})
    assert.deepEqual(joined.parameters.parts.map(p=>p.at),[[-27.5,4,-13],[29,0,-12],[42,-13,-13]])
    const {wires,uses}=joined.parameters.layout
    assert.equal(wires.length,3)
    assert.equal(new Set(wires.map(w=>w.id)).size,3)
    assert.deepEqual(wires[0].via[0],[20,-15,-14])
    assert.equal(wires[2].to,joined.parameters.parts[2].instance+'.0')
    assert.equal(wires[2].from,'base.1')
    assert.deepEqual(uses.map(u=>u.revision),[2,1])
    const removed=await call('update_design',{url:joined.url,changes:{parts:[{instance:'p2',remove:true}]}})
    assert.equal(removed.parameters.layout.wires.length,2)
    assert.deepEqual(removed.parameters.layout.uses[0].instances,['p1'])
    assert.deepEqual(removed.publications,[])
  }finally{await client.close()}
})
test('no external part resolution when reusing a STEP assembly twice',async()=>{
  const request={ref:'holder-speaker@1'}
  const made=await enclosure({board:'hud',assemblies:[request,request]},resolver)
  const data=readDesign('enclosures',new URL(made.url).hash).parameters
  assert.deepEqual(data.parts.map(p=>p.instance),['p1','p2','p3','p4'])
  assert.equal(data.parts[0].component.digest.length,64)
  assert.deepEqual(data.parts[0].component,data.parts[2].component)
  const selected=saveAssembly({id:'holder',url:made.url,instances:['p3']})
  assert.deepEqual(selected.assembly.parts.map(p=>p.instance),['p3'])
  assert.equal(selected.visibility,'link-only')
})
test('manual zones and native sizes survive a link without exporting private paths, meshes or notes',async()=>{
  const a={seq:6,wires:[],bypass:true,notes:'private',parts:[{
    id:'p5',kind:'box',size:[32,15,8],at:[3,4,-5],rot:[90,0,0],locked:true,
    component:{id:'jack',name:'Jack',revision:3,category:'connector',sizeMm:[32,15,6],shape:'box',file:'private',mesh:{data:'private'}},
    zones:[{on:true,type:'Access',action:'open',at:[0,0,-2],size:[6,8,9],shape:'round',direction:'-Z'}]
  }]}
  const record=fromEditor({board:'hud',z:24},a,'jacks','Jacks')
  assert.ok(!JSON.stringify(record).includes('private'))
  const loaded=await readAssembly(assemblyLink(record).url)
  assert.deepEqual(loaded.parts[0].zones,a.parts[0].zones)
  assert.deepEqual(loaded.parts[0].size,[32,15,8])
  assert.equal(loaded.parts[0].locked,true)
  assert.equal(loaded.layout.bypass,true)
  const other=await enclosure({board:'custom',assemblies:[{ref:assemblyLink(record).url}]},resolver)
  assert.ok(other.warnings.some(w=>w.includes('board clearances')))
})

test('only verified public parts contribute a relative layout, never private data or a design name',async()=>{
  const a=await readAssembly('holder-speaker@1')
  const rows=[],read=[]
  const io={
    index:async()=>JSON.parse(readFileSync('parts/index.json')),pending:async()=>[],
    record:async(id,n)=>{read.push(id);return JSON.parse(readFileSync('parts/'+id+'/'+n+'.json'))},
    submit:async row=>{rows.push(row);return {state:'queued'}}
  }
  a.name='private project'
  a.layout.wires=[
    {id:'w4',from:'p1.0',to:'p2.0',via:[[9,4,-8]],color:'Power',diameter:2.2},
    {id:'w5',from:'base.1',to:'p2.1',via:[[21,8,-12]],color:'Audio',diameter:1.6}]
  const receipt=await shareLayout(a,io)
  assert.equal(receipt.state,'queued')
  assert.equal(rows[0].wires.length,1)
  assert.deepEqual(rows[0].parts[0].at,[-25.5,-6,1])
  assert.deepEqual(rows[0].wires[0].via,[[2.5,-2,3]])
  assert.doesNotMatch(JSON.stringify(rows[0]),/private|board|sizeMm|diameter|https:\/\/gitlab|sha256|sourceComponent|base\./)
  const r=await expandLayout(rows[0],io.record)
  assert.equal(r.parts[0].component.digest,a.parts[0].component.digest)
  assert.equal(r.parts[1].component.revision,2)
  assert.equal((await shareLayout(r,io)).ref,receipt.ref)
  const changed=structuredClone(r);changed.parts[1].at[0]+=1
  assert.notEqual((await shareLayout(changed,io)).ref,receipt.ref)
  const tampered=structuredClone(rows[0]);tampered.parts[0].at[0]=4
  await assert.rejects(verifyLayout(tampered))
  for(const mutate of [
    p=>p.layout.private=true,
    p=>p.parts[0].component.visibility='local',
    p=>p.parts[0].component.sizeMm[0]+=2,
    p=>p.parts[0].size=[1,2,3],
    p=>p.parts[0].component.id='private-id',
    p=>delete p.parts[0].component,
    p=>p.parts[0].component.digest='f'.repeat(64),
  ]){
    const p=structuredClone(a);mutate(p)
    assert.equal((await shareLayout(p,io)).state,'private')
  }
  assert.equal(rows.length,3)
  assert.ok(!read.includes('private-id'))
})
