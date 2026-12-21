import assert from 'node:assert/strict'
import {test} from 'node:test'
import {inflateRawSync} from 'node:zlib'
import {find,build,candidates} from '../index.js'
test('exact names beat variants and IDs are unique',()=>{
  assert.deepEqual(find('Feather RP2040').map(d=>d.id),['adafruit-4884'])
  assert.equal(find('QT PY RP2040')[0].id,'adafruit-4900')
  assert.equal(find('4884')[0].name,'Adafruit Feather RP2040')
  assert.ok(find('RP2040').length>1)
  assert.equal(new Set(candidates.map(c=>c.id)).size,candidates.length)
})
test('unknown ID never fetches arbitrary input',async()=>{
  await assert.rejects(build('../secret',()=>assert.fail()),/No matching/)
})
test('real STEP produces precise board geometry and a viewable mesh',async()=>{
  const p=await build('adafruit-4884')
  assert.deepEqual([p.w,p.d,p.t],[50.8,22.86,1.57])
  assert.equal(p.holes.length,4)
  assert.equal(p.bore,2.5)
  assert.ok(p.ports.some(c=>c[0]==='USB-C'))
  assert.equal(p.mesh.triangles*18,inflateRawSync(Buffer.from(p.mesh.data,'base64')).length)
  assert.ok(p.notice.includes('Adafruit Industries'))
})

import {partCandidates,buildPart,findParts} from '../index.js'
test('component IDs preserve variants and names',()=>{
  assert.equal(new Set(partCandidates.map(x=>x.id)).size,partCandidates.length)
  assert.ok(partCandidates.length>400)
  assert.equal(findParts('Mini oval speaker')[0].id,'adafruit-3923')
  assert.ok(findParts('rotary encoder').length>1)
  assert.ok(findParts('3346').length>1)
})
test('STEP envelope spans all solids in the assembly',async()=>{
  const result=await buildPart('adafruit-3923')
  const raw=inflateRawSync(Buffer.from(result.mesh.data,'base64'))
  const points=new Int16Array(raw.buffer,raw.byteOffset,raw.byteLength/2)
  assert.equal(points.length,result.mesh.triangles*9)
  for(let i=0;i<3;i++){
    const a=points.filter((_,k)=>k%3===i)
    assert.ok(Math.abs((Math.max(...a)-Math.min(...a))/100-result.sizeMm[i])<.011)
  }
  assert.equal(result.cad.provider,'adafruit')
})

import {measureStep} from '../index.js'
test('separately supplied STEP bytes need no provider ID or upload',async()=>{
  const p=await buildPart('adafruit-3923')
  const r=await fetch(p.source)
  assert.ok(r.ok)
  const separate=await measureStep(await r.arrayBuffer())
  assert.deepEqual(separate.sizeMm,p.sizeMm)
  assert.equal(separate.sha256,p.cad.sha256)
  assert.deepEqual(separate.mesh,p.mesh)
})
