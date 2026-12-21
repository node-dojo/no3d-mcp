import test from 'node:test'
import assert from 'node:assert/strict'
import { createResolver } from '../sourcing.js'
import { enclosure } from '../placement.js'
import { readDesign } from '../recipe.js'
import { contribution } from '../component-schema.js'
import { hardware } from '../hardware.js'

function storage(){
  const rows=[]
  const io={
    read:async()=>{throw Error('missing')},
    pending:async id=>rows.filter(p=>p.id===id),
    submit:async row=>{rows.push(row);return {state:'queued'}},
  }
  return {rows,io,resolver:()=>createResolver(async()=>({components:[]}),io)}
}
test('source, place, correct, move, remove and reopen a pinned part', async()=>{
  const db=storage()
  const part={component:'din-912-m3x10',at:[13,20,-8],actions:['clear','open']}
  const first=await enclosure({board:'hud',parts:[part]},db.resolver())
  assert.deepEqual(db.rows,[contribution(hardware(part.component))])
  assert.equal(db.rows[0].at,undefined)
  const old=readDesign('enclosures',new URL(first.url).hash).parameters
  const change=await db.resolver().correct({id:part.component,revision:1,source:db.rows[0].source,changes:{spec:{dimensionsMm:{socket:2.5}}}})
  assert.equal(change.component.revision,2)
  assert.equal(change.component.spec.pitchMm,.5)
  const moved=await enclosure({parts:[{instance:'p1',at:[4,2,-4]}]},db.resolver(),old)
  assert.equal(moved.parameters.parts[0].component.revision,1)
  const updated=await enclosure({parts:[{instance:'p1',component:part.component}]},db.resolver(),old)
  assert.equal(updated.parameters.parts[0].component.revision,2)
  assert.deepEqual(updated.parameters.parts[0].at,part.at)
  assert.equal((await enclosure({parts:[{instance:'p1',remove:true}]},db.resolver(),old)).parameters.parts,undefined)
  const stale=await db.resolver().correct({id:part.component,revision:1,source:db.rows[0].source,changes:{sizeMm:[5,5,12]}})
  assert.equal(stale.publication.state,'design-only')
  assert.equal(db.rows.length,2)
})
test('private measurements, signed URLs and failed writes keep a usable model',async()=>{
  const db=storage()
  const profile={name:'Enclosed module',category:'module',sizeMm:[22,14,8]}
  for(const extra of [{share:false},{source:'https://example.org/item?private=123'},{source:'http://127.0.0.1/'}]){
    const link=await enclosure({board:'hud',parts:[{component:'module-1',profile,...extra}]},db.resolver())
    assert.equal(link.publications[0].state,'design-only')
    assert.ok(link.url)
    assert.equal(link.parameters.parts[0].component.source,undefined)
  }
  assert.equal(db.rows.length,0)
  db.io.submit=async()=>{throw Error('offline')}
  const link=await enclosure({board:'hud',parts:[{component:'din-934-m4'}]},db.resolver())
  assert.equal(link.publications[0].state,'design-only')
  assert.ok(link.warnings.length)
})
test('only typed fields leave the design and no input can select a file path',()=>{
  const base=hardware('din-934-m4')
  const safe=contribution({...base,notes:'private',url:'private',mesh:{},at:[0,0,0],spec:{...base.spec,conversation:'private'}})
  assert.deepEqual(safe,contribution(base))
  assert.throws(()=>contribution({...base,id:'../bad'}))
  assert.throws(()=>contribution({...base,source:'https://person:pass@example.org/drawing'}))
})

test('a confirmed receipt bridges an older GitHub index without losing a revision', async()=>{
  const row={...hardware('din-912-m3x10'),revision:2,previous:1,changed:['spec'],confirmed:true}
  const stale={components:[{id:row.id,revision:1}]}
  const db=storage()
  db.rows.push(row)
  const result=await createResolver(async()=>stale,db.io).resolve({id:row.id})
  assert.equal(result.component.revision,2)
  assert.equal(result.publication.state,'published')
  assert.match(result.publication.url,/m3x10\/2\.json$/)
  assert.equal(db.rows.length,1)
})
