import test from 'node:test'
import assert from 'node:assert/strict'
import { archiveStep, extractStep, isKiCad, loadStep, publicAddress, verifyStep } from '../step.js'
import { stepSource } from '../component-schema.js'
import { createResolver } from '../sourcing.js'
import { enclosure } from '../placement.js'
import { readDesign } from '../recipe.js'

const url='https://gitlab.com/kicad/libraries/kicad-packages3D/-/raw/706ebf838bc436fbfd8ff19ad9da44e89574bc11/Battery.3dshapes/BatteryHolder_Keystone_1058_1x2032.step'
test('pinned KiCad original matches the geometry used in the assembly',async()=>{
  const part=await loadStep('keystone-1058',{url})
  assert.equal(part.cad.sha256,'bfe25e361483fb1350eca3a79dfde5a35766b9210d5ce48235baba3f37bc2579')
  assert.deepEqual(part.sizeMm,[31.86,16,5.08])
  assert.ok(part.mesh.triangles>1000)
  const original=await archiveStep(part.cad)
  assert.ok(original.length>100000)
  assert.throws(()=>verifyStep(original,'0'.repeat(64)),/changed/)
  for(const alt of [url.replace('gitlab.com','example.org'),url.replace('/raw/','/raw/../'),url+'?x',url.replace('.step','.html')]){
    assert.equal(isKiCad(alt),false)
    assert.equal(await archiveStep({...part.cad,url:alt}),undefined)
  }
})
test('fetches are restricted to public HTTPS origins and public DNS answers',async()=>{
  for(const alt of ['file:///tmp/part.step','https://localhost/a','http://example.org/x','https://u@example.org/x','https://example.org/a?b=c','https://example.org:444/x','https://192.168.0.1/a'])
    assert.equal(stepSource(alt),false)
  const ok={address:'1.1.1.1',family:4}
  for(const address of ['169.254.169.254','127.0.0.1','10.0.0.1','100.64.0.1','::1','::ffff:127.0.0.1','fc00::1','fe80::1'])
    await assert.rejects(publicAddress('example.org',async()=>[ok,{address}]),/public address/)
  assert.deepEqual(await publicAddress('example.org',async()=>[ok]),ok)
})
test('ZIP selects exactly the requested model without extracting other files',async()=>{
  const archive=Buffer.from('UEsDBBQAAAAIAICBlV0mkR0GHQAAACUAAAAFAAAAYS5zdHDzDPbXNTQwNjDWNTK05krUKy4p4HL1c9H1RBYHAFBLAwQUAAAACACAgZVdYbOWOB4AAAAmAAAABgAAAGIuc3RlcPMM9tc1NDA2MNY1MrTmStIrLkkt4HL1c9H1RJYAAFBLAwQUAAAACACAgZVdvj0nlx4AAAAmAAAABgAAAFJFQURNRfMM9tc1NDA2MNY1MrTmCnJ1dPF15XL1c9H1RJYAAFBLAQIUAxQAAAAIAICBlV0mkR0GHQAAACUAAAAFAAAAAAAAAAAAAACAAQAAAABhLnN0cFBLAQIUAxQAAAAIAICBlV1hs5Y4HgAAACYAAAAGAAAAAAAAAAAAAACAAUAAAABiLnN0ZXBQSwECFAMUAAAACACAgZVdvj0nlx4AAAAmAAAABgAAAAAAAAAAAAAAgAGCAAAAUkVBRE1FUEsFBgAAAAADAAMAmwAAAMQAAAAAAA==','base64')
  await assert.rejects(extractStep(archive),/a.stp.*b.step/)
  await assert.rejects(extractStep(archive,'wrong.step'),/member/)
  const file=await extractStep(archive,'b.step')
  assert.equal(file.member,'b.step')
  assert.ok(file.bytes.toString().includes('b.step'))
  await assert.rejects(extractStep(Buffer.from('<html>')),/Expected a STEP/)
})
test('add CAD to an existing envelope, reuse by ID and append an independent corrected file',async()=>{
  const id='vendor-part'
  const rows=[]
  const resolver=()=>createResolver(async()=>({components:[]}),{
    pending:async()=>rows,submit:async r=>{rows.push(r);return {state:'queued'}},
    loadStep:async(id,{url})=>({sizeMm:[10,12,2],mesh:{data:'private'},cad:{provider:'step',id,url,sha256:(url.endsWith('a.step')?'a':'b').repeat(64)}})
  })
  const source='https://example.org/part'
  const step={url:source+'/a.step'}
  await resolver().resolve({id,profile:{name:'Module',category:'module',sizeMm:[10,12,1]},source})
  const result=await enclosure({board:'hud',parts:[{component:id,at:[7,8,-4],step}]},resolver())
  const pinned=readDesign('enclosures',new URL(result.url).hash).parameters.parts[0].component
  assert.equal(pinned.revision,2)
  assert.deepEqual(pinned.step,step)
  assert.equal(pinned.digest,'a'.repeat(64))
  assert.deepEqual(pinned.sizeMm,[10,12,2])
  assert.equal(rows[1].mesh,undefined)
  assert.equal(rows[1].at,undefined)
  const newer={url:source+'/b.step'}
  const corrected=await resolver().correct({id,revision:2,step:newer})
  assert.equal(corrected.component.revision,3)
  assert.equal(corrected.component.cad.sha256,'b'.repeat(64))
  const again=await enclosure({board:'hud',parts:[{component:id},{component:id,revision:2}]},resolver())
  assert.deepEqual(again.parameters.parts.map(p=>p.component.step),[newer,step])
  assert.equal(rows[1].cad.url,step.url)
  assert.equal(rows.length,3)
  await resolver().correct({id,revision:3,step,share:false})
  assert.equal(rows.length,3)
})
