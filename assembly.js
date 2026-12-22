// Portable assemblies contain geometry references and editable constraints.
// The private Studio also uses insertAssembly with full native mesh snapshots.
import { z } from 'zod'
import { slug, revision, placed, snapshot, boardProfile } from './component-schema.js'

const point=z.array(z.number()).length(3)
const partID=placed.shape.instance
const flag=z.boolean().optional()
const flags={pinned:flag,locked:flag}
const action=placed.shape.actions.element
const material={wall:z.number().optional(),margin:z.number().optional()}
const zone=z.object({
  type:z.enum(['Clearance','Access','Sound path','Airflow','Lead exit','Mounting surface','Retention']),
  size:point,at:point,on:z.boolean(),action:action.optional(),shape:z.enum(['box','round']).optional(),
  direction:z.enum(['+X','-X','+Y','-Y','+Z','-Z']).optional(),gap:z.number().optional(),...material
})
const endpoint=z.string().regex(/^(base|p[1-9]\d*)\.\d+$/)
const wire=z.object({
  id:z.string().regex(/^w[1-9]\d*$/),from:endpoint,to:endpoint,via:point.array(),
  diameter:z.number(),color:z.enum(['Power','Data','Signal','Audio']),path:z.enum(['off','clear','channel']).optional(),
  channelReturn:z.enum(['unset','off','clear']).optional(),turn:z.number().optional(),autoRoute:flag,...flags,...material
})
const label=z.string().trim().min(1).max(128).regex(/^[^<>\u0000-\u001f]+$/)
const identity=z.object({id:slug,revision,name:label})
const use=identity.omit({name:true}).extend({board:slug,instances:partID.array(),offset:point})
const joint=z.enum(['snap','screw']).optional()
export const layout=z.object({
  private:flag,saved:identity.optional(),uses:use.array().optional(),seq:revision.optional(),
  zones:zone.array().optional(),wires:wire.array().optional(),bypass:flag,
  attachments:z.object({rear:joint,chassis:joint}).optional(),
  ribs:flag,shellRibs:flag,shellBlend:flag,shellStudy:label.optional(),vineStudy:label.optional()
})
export const item=placed.extend({
  component:snapshot.optional(),kind:z.enum(['cell','speaker','module','box']).optional(),
  size:point.optional(),zones:zone.array().optional(),autoPlace:flag,...flags
}).refine(v=>!!v.component||!!(v.kind&&v.size),'Expected a component or sized native part.')
export const assembly=identity.extend({
  board:slug,depth:z.number().optional(),pcbWidth:z.number().optional(),pcbDepth:z.number().optional(),
  profile:boardProfile.optional(),parts:item.array(),layout:layout.optional()
})
export const insertion=z.object({
  ref:z.string().describe('Saved assembly reference or a full NO3D enclosure link.'),
  offset:point.optional().describe('Translate parts and wire bends together by XYZ mm. Board ports stay fixed.'),
  instances:partID.array().optional().describe('Optional subset of source part IDs. Only matching wiring is copied.')
})

export function savedAssembly(params,id,name,number=1){
  const {saved,...details}=params.layout??{}
  return assembly.parse({...params,id,name,revision:number,parts:params.parts??[],layout:details})
}
export function asParameters(record){
  const {id,name,revision,layout:details,...params}=record
  return {...params,layout:{...details,saved:{id,name,revision}}}
}
export function fromEditor(p,a,id,name,number=1){
  const parts=a.parts.map(({id:instance,component:c,...v})=>{
    const component=c?snapshot.parse({...c,digest:c.digest??c.cad?.sha256,
      step:c.step??(c.cad?.provider==='step'?c.cad:undefined)}):undefined
    return {...v,instance,component,actions:v.zones.map(z=>z.action??'reference')}
  })
  const copy={...a,parts}
  trimReferences(copy)
  return savedAssembly({board:p.board,depth:p.z,...(p.board==='custom'?{pcbWidth:p.w,pcbDepth:p.d}:{}),parts,layout:copy},id,name,number)
}
export function trimReferences(a){
  const ids=new Set(a.parts.map(p=>p.instance??p.id))
  if(a.uses)a.uses=a.uses.map(u=>({...u,instances:u.instances.filter(id=>ids.has(id))})).filter(u=>u.instances.length)
  if(a.wires)a.wires=a.wires.filter(w=>[w.from,w.to].every(key=>key.startsWith('base.')||ids.has(key.split('.')[0])))
}
// Use the same collision-free ID mapping in the URL, native editor and CLI.
// Geometry and zones stay in the part frame. Only positions and bends translate.
export function insertAssembly(dest,record,request,board,notes=[],native=false){
  const src=structuredClone(native?record.data:{...record.layout,parts:record.parts})
  const key=native?'id':'instance'
  const offset=request.offset??[0,0,0]
  const move=at=>at.map((v,i)=>v+offset[i])
  const subset=request.instances&&new Set(request.instances)
  const all=src.parts.filter(p=>!subset||subset.has(p[key]))
  if(subset)for(const id of subset)if(!all.some(p=>p[key]===id))notes.push('No source instance '+id+' in '+record.id+'.')
  const fresh=!dest.parts.length&&!dest.wires?.length&&!dest.uses?.length
  if(record.board!==board)notes.push(record.id+' was made for '+record.board+'. Check board clearances and port assignments on '+board+'.')
  if(src.private)dest.private=true
  const preserve=fresh&&!subset
  if(preserve){
    const {parts,wires,uses,saved,zones,seq,private:privacy,...settings}=src
    Object.assign(dest,settings)
    if(zones&&record.board===board)dest.zones=zones
  }
  let next=Math.max(dest.seq??1,1,...[...dest.parts,...(dest.wires??[])].map(v=>Number((v[key]??v.id).slice(1))+1))
  const allocate=(id,prefix)=>{
    if(!preserve)return prefix+next++
    next=Math.max(next,Number(id.slice(1))+1)
    return id
  }
  const ids=new Map()
  for(const part of all){
    const old=part[key]
    part[key]=allocate(old,'p')
    ids.set(old,part[key])
    part.at=move(part.at)
    dest.parts.push(part)
  }
  const remap=socket=>{
    const [owner,i]=socket.split('.')
    if(owner==='base')return socket
    return ids.has(owner)?ids.get(owner)+'.'+i:undefined
  }
  for(const w of src.wires??[]){
    const from=remap(w.from),to=remap(w.to)
    if(!from||!to){if(!subset)notes.push('Check missing endpoints on '+w.id+'.');continue}
    ;(dest.wires??=[]).push({...w,id:allocate(w.id,'w'),from,to,via:w.via.map(move)})
  }
  dest.seq=Math.max(next,preserve?src.seq??1:1)
  for(const inherited of src.uses??[]){
    const instances=inherited.instances.map(id=>ids.get(id)).filter(Boolean)
    if(instances.length)(dest.uses??=[]).push({...inherited,instances,offset:move(inherited.offset)})
  }
  const use={id:record.id,revision:record.revision,board:record.board,instances:[...ids.values()],offset}
  if(use.instances.length)(dest.uses??=[]).push(use)
  return use
}

// Both editors already know how to build stock zones. Preserve custom zones
// exactly when the user has edited them and derive only the absent ones.
export async function toEditor({board,parts=[],layout:details={}}, {initial,add,fixtureZone,loadMesh},warnings=[]){
  const a=initial(board)
  const promises=new Map()
  for(const data of parts){
    const p=add(a,data.kind??'box',data.at)
    p.id=data.instance
    p.rot=data.rot
    for(const flag of ['autoPlace','pinned','locked'])if(data[flag]!==undefined)p[flag]=data[flag]
    if(data.component)p.component={...data.component}
    p.size=(data.size??data.component.sizeMm).slice()
    p.zones=data.zones??data.actions.map(action=>({...fixtureZone(p,action),action}))
    if(p.component?.digest){
      const {id,digest}=p.component
      const key=id+'@'+digest
      if(!promises.has(key))promises.set(key,loadMesh(p.component).catch(()=>null))
      const result=await promises.get(key)
      if(result?.digest===digest&&result.mesh)p.component.mesh=result.mesh
      else warnings.push('Showing the pinned dimensions of '+id+' because its CAD preview is unavailable.')
    }
  }
  Object.assign(a,structuredClone(details))
  a.seq=Math.max(a.seq,...[...a.parts,...a.wires].map(it=>Number(it.id.slice(1))+1))
  return a
}
