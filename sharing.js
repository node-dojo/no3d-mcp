// Shared by the browser, Studio, hosted MCP, queue and publisher. Public
// layouts have no user-defined text fields or absolute enclosure positions.
import { z } from 'zod'
import { slug, revision, snapshot, contribution } from './component-schema.js'

const root='https://raw.githubusercontent.com/node-dojo/no3d-mcp/main/parts/'
const queue='https://no3d.app/api/components'
const directory='https://github.com/node-dojo/no3d-mcp/tree/main/parts/assemblies'
const point=z.array(z.number().finite()).length(3)
const socket=z.string().regex(/^p[1-9]\d*\.[01]$/)
const action=z.enum(['clear','open','pad','capture','reference'])
const payload=z.object({
  parts:z.array(z.object({id:slug,revision,at:point,rot:point,actions:action.array()})).min(2),
  wires:z.array(z.object({from:socket,to:socket,via:point.array(),color:z.enum(['Power','Audio','Data','Signal']),
    path:z.enum(['off','clear','channel']).optional()}))
})
export const layoutID=z.string().regex(/^layout-[a-f0-9]{32}$/)
export const publicLayout=payload.extend({
  id:layoutID,kind:z.literal('assembly'),revision:z.literal(1),source:z.literal(directory)
})
const address=async input=>{
  const data=new TextEncoder().encode(JSON.stringify(payload.parse(input)))
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',data))
  return 'layout-'+Array.from(digest.slice(0,16),n=>n.toString(16).padStart(2,'0')).join('')
}
export async function verifyLayout(input){
  const row=publicLayout.parse(input)
  if(await address(row)!==row.id)throw Error('Incorrect assembly reference.')
  if(row.wires.some(w=>[w.from,w.to].some(s=>Number(s.split('.')[0].slice(1))>row.parts.length)))throw Error('Missing wire endpoint.')
  return row
}
const equal=(a,b)=>a===b||!!a&&!!b&&typeof a==='object'&&typeof b==='object'&&
  Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&equal(a[k],b[k]))
export function publicPin(raw){
  const c=contribution(raw)
  return JSON.parse(JSON.stringify(snapshot.parse({...c,digest:c.cad?.sha256,step:c.cad?.provider==='step'?c.cad:undefined})))
}
const read=async url=>{
  const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(6000)})
  if(!r.ok)throw Error('Shared library unavailable')
  return r.json()
}
const transport={
  index:()=>read(root+'index.json'),
  pending:()=>read(queue),
  record:(id,n)=>read(root+slug.parse(id)+'/'+revision.parse(n)+'.json'),
  submit:async row=>{
    const res=await fetch(queue+'?kind=assembly',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify(row),redirect:'error',signal:AbortSignal.timeout(14000)})
    if(!res.ok)throw Error('Could not queue layout')
    return res.json()
  }
}
function canShare(p){
  const c=p.component
  if(!c||c.visibility==='local'||p.kind&&p.kind!=='box')return false
  if(p.size&&!equal(c.sizeMm,p.size))return false
  // Uploaded private meshes without a public digest stay local.
  return !c.mesh||!!(c.cad?.sha256||c.digest)
}
export async function shareLayout(params,io=transport){
  const {parts=[],layout={}}=params
  const local={state:'private'}
  if(parts.length<2||layout.private||!parts.every(canShare))return local
  try{
    // Read a public list first. An unknown local identifier is never a request path.
    const [index,pending]=await Promise.all([io.index(),io.pending().catch(()=>[])])
    const cache=new Map()
    async function verify(p){
      const c=p.component
      const key=c.id+'@'+c.revision
      let row=pending.find(r=>r.id===c.id&&r.revision===c.revision)
      if(!row){
        if(!index.items.some(r=>r.id===c.id&&r.revision>=c.revision))return false
        if(!cache.has(key))cache.set(key,io.record(c.id,c.revision))
        row=await cache.get(key)
      }
      const source=publicPin(row)
      const candidate=JSON.parse(JSON.stringify(snapshot.parse({...c,digest:c.digest??c.cad?.sha256,
        step:c.step??(c.cad?.provider==='step'?c.cad:undefined)})))
      // Local records can carry an empty spec in place of an absent spec.
      for(const v of [source,candidate])if(v.spec&&!Object.keys(v.spec).length)delete v.spec
      return equal(source,candidate)
    }
    if(!(await Promise.all(parts.map(verify))).every(Boolean))return local
    const center=[0,1,2].map(i=>parts.reduce((sum,p)=>sum+p.at[i],0)/parts.length)
    const relative=at=>at.map((v,i)=>+(v-center[i]).toFixed(5))
    const ids=new Map(parts.map((p,i)=>[p.instance??p.id,'p'+(i+1)]))
    const port=key=>{
      const [owner,k]=key.split('.')
      if(ids.has(owner))return ids.get(owner)+'.'+k
    }
    const wires=[]
    for(const w of layout.wires??[]){
      const from=port(w.from),to=port(w.to)
      if(from&&to)wires.push({from,to,via:w.via.map(relative),color:w.color,path:w.path})
    }
    const data=payload.parse({parts:parts.map(p=>({id:p.component.id,revision:p.component.revision,
      at:relative(p.at),rot:p.rot,actions:p.actions??p.zones.map(z=>z.action??'reference')})),wires})
    const id=await address(data)
    const row=publicLayout.parse({...data,id,kind:'assembly',revision:1,source:directory})
    const receipt=await io.submit(row)
    if(!['queued','published'].includes(receipt.state))throw Error('Not confirmed')
    return {state:receipt.state,ref:id+'@1',...(receipt.state==='published'?{url:root+'assemblies/'+id+'.json'}:{})}
  }catch{return {state:'unconfirmed',warning:'Could not verify public assembly sharing. The design remains usable.'}}
}

// Reconstruct geometry only from independently published part revisions.
export async function expandLayout(input,resolve=transport.record){
  const row=await verifyLayout(input)
  const parts=await Promise.all(row.parts.map(async(p,i)=>{
    const component=publicPin(await resolve(p.id,p.revision))
    if(component.id!==p.id||component.revision!==p.revision)throw Error('Unexpected public part revision.')
    return {instance:'p'+(i+1),component,at:[p.at[0],p.at[1],p.at[2]-13],rot:p.rot,actions:p.actions}
  }))
  const wires=row.wires.map((w,i)=>({...w,id:'w'+(i+1+parts.length),diameter:1.6,via:w.via.map(([x,y,z])=>[x,y,z-13])}))
  return {id:row.id,name:parts.map(p=>p.component.name).join(' + ').slice(0,128),revision:1,
    board:'hud',depth:26,parts,layout:{wires}}
}
export async function sharedIndex(){
  const [index,queued]=await Promise.all([read(root+'assemblies/index.json').catch(()=>[]),
    read(queue+'?kind=assembly').catch(()=>[])])
  const rows=new Map(index.map(r=>[r.id,r]))
  for(const r of queued)if(r.kind==='assembly')rows.set(r.id,r)
  return Array.from(rows.values())
}
export async function sharedRecord(id){
  const key=layoutID.parse(id)
  const input=(await sharedIndex()).find(r=>r.id===key)??await read(root+'assemblies/'+key+'.json')
  if(input.id!==key)throw Error('Unexpected assembly identity.')
  const pending=await transport.pending().catch(()=>[])
  return expandLayout(input,(id,n)=>pending.find(r=>r.id===id&&r.revision===n)??transport.record(id,n))
}
