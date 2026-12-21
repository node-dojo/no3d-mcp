import {build} from '../index.js'
import {writeFileSync,existsSync} from 'node:fs'
const id=process.argv[2]
if(!/^adafruit-\d+$/.test(id)) throw Error('Expected a product ID like adafruit-4884')
const out=new URL('../devices/'+id+'.json',import.meta.url)
if(!existsSync(out)){
  const device=await build(id)
  writeFileSync(out,JSON.stringify(device,null,2)+'\n',{flag:'wx'})
  console.log(device.name,device.w,device.d,device.t,'mm',device.mesh.triangles,'triangles')
}
