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
