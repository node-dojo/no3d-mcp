import { design } from './recipe.js'
import { boards } from './boards.js'
import { insertAssembly, trimReferences } from './assembly.js'
import { readAssembly } from './assemblies.js'
import { start, candidates } from './matching.js'
import { pin } from './sourcing.js'

export async function enclosure(input, resolver, previous={}, replacement) {
  const {goal,autoMatch,parts:requested=[],assemblies=[],share=true,...config}=input
  const params={...previous,...config}
  const publications=[], warnings=[]
  if(!previous.board || params.board!==previous.board){
    delete params.profile
    const board=await resolver.board(params.board,share)
    if(board){
      const {publication,warnings:notes,...profile}=board
      params.profile=profile
      publications.push(publication)
      warnings.push(...notes)
    }
  }
  const layout=structuredClone({...previous.layout,parts:previous.parts||[]})
  const seed=previous.board?undefined:await start(input,layout,readAssembly,candidates,warnings)
  if(seed?.depth&&params.depth===undefined)params.depth=seed.depth
  const edits=seed?.edits??requested
  for(const request of assemblies){
    const record=await readAssembly(request.ref)
    insertAssembly(layout,record,request,params.board,warnings)
  }
  let parts=layout.parts
  let next=Math.max(layout.seq??1,1,...parts.map(p=>Number(p.instance.slice(1))+1))
  for(const edit of edits){
    let part=edit.instance&&parts.find(p=>p.instance===edit.instance)
    if(edit.instance&&!part)throw Error('No such instance '+edit.instance)
    if(edit.remove){
      if(!part)throw Error('Specify the instance to remove.')
      parts=parts.filter(p=>p!==part)
      continue
    }
    if(!part){
      if(!edit.component)throw Error('Supply a component ID for a new placement.')
      part={instance:'p'+next++, at:[0,0,-(params.depth??14)/2],rot:[0,0,0],actions:['clear']}
      parts.push(part)
    }
    if(edit.component){
      const found=replacement?.component.id===edit.component?replacement:
        await resolver.resolve({...edit,id:edit.component,share:share&&edit.share!==false})
      part.component=pin(found.component)
      if(part.size)part.size=part.component.sizeMm.slice()
      publications.push(found.publication)
    }
    if(edit.actions)delete part.zones
    for(const key of ['at','rot','actions'])if(edit[key])part[key]=edit[key]
  }
  layout.parts=parts
  if(parts.length&&(!share||edits.some(e=>e.share===false)))layout.private=true
  trimReferences(layout)
  delete layout.parts
  if(layout.seq)layout.seq=next
  if(layout.wires?.length){
    const count=params.board==='hud'||['es3c28p','es3n28p'].includes(params.board)?3:2
    for(const w of layout.wires){
      if([w.from,w.to].some(x=>x.startsWith('base.')&&Number(x.split('.')[1])>=count))
        warnings.push(w.id+' needs a matching port. The editor will omit the disconnected wire.')
    }
  }
  if(params.board!==previous.board && previous.board && parts.length)warnings.push('Board changed. Check the assembly and all board connections.')
  const dims=params.profile?.pcbMm??boards.find(b=>b.id===params.board)?.pcbMm
  for (const {instance,at,component,size,rot} of parts) {
    const c={sizeMm:size??component.sizeMm}
    if(rot.some(Boolean)){warnings.push(instance+' is rotated. Check the corners and connector clearance in the editor.');continue}
    if(dims && [0,1].some(i=>Math.abs(at[i])+c.sizeMm[i]/2>dims[i]/2))warnings.push(instance+' extends past the board outline. Check the side walls.')
    if(at[2]+c.sizeMm[2]/2>0 || (params.depth && at[2]-c.sizeMm[2]/2 < -params.depth))
      warnings.push(instance+' extends outside the rear cavity. Check fit.')
  }
  const recipe=design('enclosures',{...params,parts,layout})
  recipe.warnings.push(...warnings,...publications.flatMap(p=>p.warning?[p.warning]:[]))
  return {...recipe,publications,...(seed?{assemblyMatch:seed.match}:{})}
}
