import { design } from './recipe.js'
import { boards } from './boards.js'
import { pin } from './sourcing.js'

export async function enclosure(input, resolver, previous={}, replacement) {
  const {parts:edits=[],share=true,...config}=input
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
  let parts=structuredClone(previous.parts||[])
  let next=Math.max(0,...parts.map(p=>Number(p.instance.slice(1))))+1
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
      publications.push(found.publication)
    }
    for(const key of ['at','rot','actions'])if(edit[key])part[key]=edit[key]
  }
  const dims=params.profile?.pcbMm??boards.find(b=>b.id===params.board)?.pcbMm
  for (const {instance,at,component:c,rot} of parts) {
    if(rot.some(Boolean)){warnings.push(instance+' is rotated. Check the corners and connector clearance in the editor.');continue}
    if(dims && [0,1].some(i=>Math.abs(at[i])+c.sizeMm[i]/2>dims[i]/2))warnings.push(instance+' extends past the board outline. Check the side walls.')
    if(at[2]+c.sizeMm[2]/2>0 || (params.depth && at[2]-c.sizeMm[2]/2 < -params.depth))
      warnings.push(instance+' extends outside the rear cavity. Check fit.')
  }
  const recipe=design('enclosures',{...params,parts})
  recipe.warnings.push(...warnings,...publications.flatMap(p=>p.warning?[p.warning]:[]))
  return {...recipe,publications}
}
