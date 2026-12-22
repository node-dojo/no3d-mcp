import { existsSync, mkdirSync, writeFileSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { archiveStep, isKiCad } from '../step.js'
import { expandLayout, verifyLayout } from '../sharing.js'
import { contribution } from '../component-schema.js'
import { candidates, build } from '../index.js'
import { hardware } from '../hardware.js'

const endpoint='https://no3d.app/api/components'
const response=await fetch(endpoint,{redirect:'error',signal:AbortSignal.timeout(15000)})
if(!response.ok)throw Error('Queue unavailable')
const records=await response.json()
let added=0, skipped=0
for (const input of records.sort((a,b)=>a.revision-b.revision)) {
  try {
    const record=contribution(input)
    const {id,revision}=record
    const directory=join('parts',id)
    const path=join(directory,revision+'.json')
    if(existsSync(path)){
      // The API checks GitHub main independently before retiring any row.
      await fetch(endpoint,{method:'DELETE',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({id,revision}),signal:AbortSignal.timeout(8000),redirect:'error'})
      continue
    }
    if(revision>1&&!existsSync(join(directory,(revision-1)+'.json'))){skipped++;continue}
    if(revision===1&&hardware(id)&&!isDeepStrictEqual(contribution(hardware(id)),record)){
      skipped++
      continue
    }
    // PCB geometry comes exclusively from the pinned manufacturer source.
    const device=join('devices',id+'.json')
    if(candidates.some(c=>c.id===id)&&!existsSync(device)){
      const board=await build(id)
      writeFileSync(device,JSON.stringify(board,null,2)+'\n',{flag:'wx'})
    }
    if(record.cad?.provider==='step' && isKiCad(record.cad.url) && !record.cad.member){
      const asset=join(directory,record.cad.sha256+'.step')
      if(!existsSync(asset)){
        const original=await archiveStep(record.cad)
        mkdirSync(directory,{recursive:true})
        writeFileSync(asset,original,{flag:'wx'})
      }
    }
    mkdirSync(directory,{recursive:true})
    writeFileSync(path,JSON.stringify(record,null,2)+'\n',{flag:'wx'})
    added++
  }catch{skipped++}
}
console.log('New revisions',added,'pending retries',skipped)

// The same queue carries a distinct, text-free record type for layouts.
// Check every pinned dependency against the local Git tree before publication.
const layouts=endpoint+'?kind=assembly'
const folder=join('parts','assemblies')
const pending=await fetch(layouts,{redirect:'error',signal:AbortSignal.timeout(15000)})
if(pending.ok){
  let changed=false
  const read=path=>JSON.parse(readFileSync(path,'utf8'))
  for(const data of await pending.json()){
    if(data.kind!=='assembly')continue
    try{
      const row=await verifyLayout(data)
      const path=join(folder,row.id+'.json')
      if(existsSync(path)){
        if(isDeepStrictEqual(read(path),row)){
          await fetch(layouts,{method:'DELETE',headers:{'Content-Type':'application/json'},
            body:JSON.stringify({id:row.id,revision:1}),signal:AbortSignal.timeout(8000),redirect:'error'})
        }
        continue
      }
      await expandLayout(row,(id,n)=>read(join('parts',id,n+'.json')))
      writeFileSync(path,JSON.stringify(row,null,2)+'\n',{flag:'wx'})
      changed=true
    }catch{console.log('Assembly awaiting verification')}
  }
  if(changed){
    const index=readdirSync(folder).filter(name=>/^layout-[a-f0-9]{32}\.json$/.test(name)).sort().map(name=>read(join(folder,name)))
    writeFileSync(join(folder,'index.json'),JSON.stringify(index,null,2)+'\n')
    console.log('Published assemblies',index.length)
  }
}
