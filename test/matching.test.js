import test from 'node:test'
import assert from 'node:assert/strict'
import { Client } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { candidate, candidates, rank, searchRows, start } from '../matching.js'
import { readAssembly } from '../assemblies.js'
import { expandLayout } from '../sharing.js'
import { readFileSync } from 'node:fs'
import shared from '../parts/assemblies/index.json' with {type:'json'}

const board='hud',holder='kicad-batteryholder-keystone-1058-1x2032',speaker='adafruit-3923'
const examples=await candidates(true)
const best=(goal,parts)=>rank(examples,{goal,board,parts})[0]
test('partial search, model numbers, exclusions, board alone and repeated requests',()=>{
  assert.equal(searchRows(examples,'battery speaker fan',board)[0].ref,'crowpanel-audio@1')
  assert.equal(searchRows(examples,'holder-speaker@1')[0].ref,'holder-speaker@1')
  assert.equal(best('CR2032 holder and speaker').pairs.length,2)
  assert.equal(best('audio without battery').pairs[0].slot.key,'speaker')
  assert.equal(best('speaker 9999'),undefined)
  assert.equal(best('hud'),undefined)
  assert.equal(best('fan sensor'),undefined)
  const repeat=best('speaker',[{component:speaker},{component:speaker}])
  assert.equal(repeat.pairs.length,1)
  assert.deepEqual(repeat.remaining,[speaker])
})
test('requested spacing and same-board geometry break ties, exact IDs outrank similar roles',async()=>{
  const tight=shared.find(r=>r.parts[1].at[0]===23.5)
  const record=await expandLayout(tight,(id,n)=>JSON.parse(readFileSync('parts/'+id+'/'+n+'.json')))
  const rows=[...examples,candidate(record)]
  const parts=[{component:holder},{component:speaker}]
  assert.equal(rank(rows,{board,parts,goal:'47 mm apart'})[0].row.summary.id,tight.id)
  assert.equal(rank(rows,{board,goal:'holder speaker 47mm apart'})[0].row.summary.id,tight.id)
  assert.equal(best('battery audio',parts).row.summary.id,'holder-speaker')
  const other={...record,board:'zero'}
  assert.equal(rank([candidate(other),...examples],{board,parts})[0].row.summary.id,'holder-speaker')
})
test('unavailable matches fall through and cannot leave half an assembly',async()=>{
  const dest={parts:[]},notes=[]
  const load=ref=>ref==='crowpanel-audio@1'?Promise.reject(Error('offline')):readAssembly(ref)
  const result=await start({board,goal:'speaker'},dest,load,()=>examples,notes)
  assert.equal(result.match.ref,'holder-speaker@1')
  assert.equal(dest.parts.length,1)
  assert.equal(notes.length,1)
  const unavailable=await start({board,goal:'speaker'},{parts:[]},load,()=>{throw Error()},[])
  assert.equal(unavailable.match.status,'none')
})
test('MCP creates just the matched subset, respects overrides and never rematches edits',async t=>{
  const client=new Client({name:'match',version:'1'})
  await client.connect(new StdioClientTransport({command:process.execPath,args:['bin/no3d-mcp.js']}))
  t.after(()=>client.close())
  const call=async(name,args)=>{
    const r=await client.callTool({name,arguments:args})
    assert.ok(!r.isError,r.content[0].text)
    return r.structuredContent
  }
  const create=args=>call('create_enclosure',{board,share:false,...args})
  const goal='battery, speaker, thermometer'
  const a=await create({goal})
  assert.equal(a.assemblyMatch.status,'partial')
  assert.deepEqual(a.assemblyMatch.remaining,['thermometer'])
  assert.equal(a.parameters.layout.wires.length,2)
  assert.equal(a.parameters.depth,26)
  assert.ok(!a.url.includes('thermometer'))
  assert.equal(a.parameters.goal,undefined)
  assert.equal(a.assemblyPublication.state,'private')
  const one=await create({goal:'speaker without battery',depth:24})
  assert.equal(one.parameters.depth,24)
  assert.equal(one.parameters.parts.length,1)
  assert.equal(one.parameters.layout.wires[0].to,'p1.0')
  const revised=await call('update_design',{url:one.url,changes:{share:false,parts:[{instance:'p1',at:[18,0,-9]}]}})
  assert.equal(revised.assemblyMatch,undefined)
  assert.deepEqual(revised.parameters.parts[0].at,[18,0,-9])
  const off=await create({autoMatch:false,goal})
  assert.equal(off.assemblyMatch,undefined)
  assert.equal(off.parameters.parts,undefined)
  const pinned=await create({goal:'speaker',assemblies:[{ref:'crowpanel-audio@1'}]})
  assert.equal(pinned.assemblyMatch,undefined)
  assert.equal(pinned.parameters.parts.length,2)
  const exact=await create({parts:[{component:speaker,revision:2,at:[17,2,-11],actions:['reference']},
    {component:holder,rot:[90,0,0]},{component:'din-912-m3x10',at:[0,28,-13]}]})
  assert.deepEqual(exact.assemblyMatch.remaining,['din-912-m3x10'])
  assert.equal(exact.parameters.parts.length,3)
  const placed=id=>exact.parameters.parts.find(p=>p.component.id===id)
  assert.deepEqual(placed(speaker).at,[17,2,-11])
  assert.deepEqual(placed(speaker).actions,['reference'])
  assert.deepEqual(placed(holder).rot,[90,0,0])
  assert.deepEqual(placed(holder).at,[-19,0,-10])
  const alt=await create({parts:[{component:'test-driver',profile:{name:'Driver',category:'speaker',sizeMm:[20,22,6]}}]})
  assert.equal(alt.parameters.parts[0].component.id,'test-driver')
  assert.equal(alt.assemblyMatch.positionsOnly.length,1)
  assert.equal(alt.parameters.layout?.wires?.length??0,0)
  const cross=await create({board:'pi4',goal:'battery speaker'})
  assert.equal(cross.parameters.layout.wires?.length??0,0)
})
