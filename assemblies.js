import {sharedIndex, sharedRecord, layoutID} from './sharing.js'
import catalog from './assemblies/catalog.json' with { type:'json' }
import { assembly, asParameters, savedAssembly, trimReferences } from './assembly.js'
import { design, readDesign } from './recipe.js'

export function describe(record) {
  const {id,revision,name,board,parts,layout}=record
  return {id,revision,name,board,parts:parts.length,wires:layout?.wires?.length??0,
    components:parts.map(p=>p.component?.id??p.kind)}
}
export function searchAssemblies(query=''){
  const words=query.toLowerCase().split(/\s+/)
  return catalog.map(record=>({...describe(record),ref:record.id+'@'+record.revision}))
    .filter(item=>words.every(w=>[item.id,item.name,item.board,...item.components].join(' ').toLowerCase().includes(w)))
}
export async function discover(query=''){
  const rows=await sharedIndex()
  const words=query.toLowerCase().split(/\s+/)
  const items=rows.filter(r=>words.every(w=>[r.id,...r.parts.map(p=>p.id)].join(' ').includes(w))).map(r=>({
    id:r.id,revision:1,ref:r.id+'@1',name:r.parts.map(p=>p.id).join(' + ').slice(0,128),components:r.parts.map(p=>p.id),
    parts:r.parts.length,wires:r.wires.length,placement:'Relative to the group centre at [0,0,-13] mm. Supply an offset to position it.'}))
  return [...searchAssemblies(query),...items]
}
export function fromURL(ref){
  const target=new URL(ref)
  const recipe=target.origin==='https://no3d.app' && target.pathname==='/enclosures/' && readDesign('enclosures',target.hash)
  if(!recipe)throw Error('Use a full NO3D enclosure link, including its fragment.')
  return recipe.parameters
}
export async function readAssembly(ref){
  if(ref.startsWith('https://')){
    const p=fromURL(ref)
    const saved=p.layout?.saved
    return savedAssembly(p,saved?.id??'linked-layout',saved?.name??'Linked layout',saved?.revision??1)
  }
  const key=ref.replace(/@1$/,'')
  if(layoutID.safeParse(key).success)return assembly.parse(await sharedRecord(key))
  const record=catalog.filter(c=>c.id===ref||c.id+'@'+c.revision===ref).sort((a,b)=>b.revision-a.revision)[0]
  if(!record)throw Error('No such assembly. Use search_assemblies or pass the full saved enclosure link for a private layout.')
  return assembly.parse(record)
}
export function assemblyLink(record){
  const {url,warnings}=design('enclosures',asParameters(record))
  return {assembly:record,url,warnings}
}
export function saveAssembly({url,id,name,instances,share}){
  const p=fromURL(url),previous=p.layout?.saved
  const key=id??previous?.id??'my-layout'
  const revision=key===previous?.id?previous.revision+1:1
  const record=savedAssembly(p,key,name??previous?.name??key,revision)
  if(instances){
    const subset={parts:record.parts.filter(p=>instances.includes(p.instance)),wires:record.layout.wires,uses:record.layout.uses}
    trimReferences(subset)
    record.parts=subset.parts
    record.layout={wires:subset.wires,uses:subset.uses,private:record.layout.private}
  }
  if(share===false)record.layout.private=true
  const result=assemblyLink(record)
  if(!record.parts.length)result.warnings.push('This saved selection contains no components.')
  return {...result,ref:result.url,visibility:'link-only',
    next:'Use the full ref as assemblies[].ref. Anyone with this link can inspect its contents. It is not indexed.'}
}
