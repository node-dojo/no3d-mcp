import { design } from './recipe.js'
import { boards } from './boards.js'
import { insertAssembly, trimReferences } from './assembly.js'
import { readAssembly } from './assemblies.js'
import { start, candidates } from './matching.js'
import { pin } from './sourcing.js'
import { nativeParts } from './component-schema.js'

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
  // Measured/native parts describe an exact layout request. Reuse an example
  // only when requested, so adding a speaker cannot bring along demo settings.
  const native=requested.some(p=>p.kind||p.size)
  const seed=previous.board||native&&!autoMatch?undefined:await start(input,layout,readAssembly,candidates,warnings)
  if(seed?.depth&&params.depth===undefined)params.depth=seed.depth
  const edits=seed?.edits??requested
  for(const request of assemblies){
    const record=await readAssembly(request.ref)
    insertAssembly(layout,record,request,params.board,warnings)
  }
  const preset=boards.find(b=>b.id===params.board)?.pcbMm
  const dims=params.board==='custom'?[params.pcbWidth??preset[0],params.pcbDepth??preset[1]]:params.profile?.pcbMm??preset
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
    const fresh=!part
    if(fresh){
      if(!edit.component&&!edit.kind&&!edit.size)throw Error('Supply a component ID, native kind or size for a new placement.')
      part={instance:'p'+next++, at:[0,0,-(params.depth??14)/2],rot:[0,0,0],actions:['clear']}
      parts.push(part)
    }
    if(!edit.component&&(edit.kind||edit.size)){
      const kind=edit.kind??part.kind??'box'
      const spec=nativeParts[kind]
      if(fresh||part.component||(edit.kind&&edit.kind!==part.kind)){
        delete part.component
        part.actions=spec.actions.slice()
        part.size=spec.size.slice()
      }
      part.kind=kind
      if(edit.size)part.size=edit.size.slice()
      if(kind==='speaker')part.size[1]=part.size[0]
      delete part.zones
    }
    if(edit.component){
      const found=replacement?.component.id===edit.component?replacement:
        await resolver.resolve({...edit,id:edit.component,share:share&&edit.share!==false})
      if(part.kind&&part.kind!=='box')delete part.zones
      delete part.kind
      part.component=pin(found.component)
      if(part.size)part.size=part.component.sizeMm.slice()
      publications.push(found.publication)
    }
    if(fresh&&!edit.at&&native){
      // Leave an editable seed in the board frame. The editor knows the
      // actual posts, ports and wall thickness and can refine this placement.
      part.autoPlace=true
      if(dims){
        const i=parts.length-1
        const columns=Math.min(requested.length,Math.ceil(Math.sqrt(requested.length*dims[0]/dims[1])))
        const rows=Math.ceil(requested.length/columns)
        const span=(n,k,t)=>+(n*((k+.5)/t-.5)).toFixed(3)
        part.at=[span(dims[0],i%columns,columns),span(dims[1],Math.floor(i/columns)%rows,rows),part.at[2]]
      }
    }
    if(edit.at||edit.rot)delete part.autoPlace
    if(edit.actions)delete part.zones
    for(const key of ['at','rot','actions'])if(edit[key])part[key]=edit[key]
  }
  layout.parts=parts
  if(parts.length&&(!share||edits.some(e=>e.share===false)))layout.private=true
  trimReferences(layout)
  delete layout.parts
  if(layout.seq)layout.seq=next
  if(layout.wires?.length){
    const count=['hud','es3c28p','es3n28p','es3c35p','esp32'].includes(params.board)?3:2
    for(const w of layout.wires){
      if([w.from,w.to].some(x=>x.startsWith('base.')&&Number(x.split('.')[1])>=count))
        warnings.push(w.id+' needs a matching port. The editor will omit the disconnected wire.')
    }
  }
  if(params.board!==previous.board && previous.board && parts.length)warnings.push('Board changed. Check the assembly and all board connections.')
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
