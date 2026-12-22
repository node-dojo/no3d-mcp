import { isDeepStrictEqual } from 'node:util'
import { build, buildPart, candidates, partCandidates } from './index.js'
import { contribution, facts, publicSource, slug, revision, snapshot } from './component-schema.js'
import { loadStep } from './step.js'
import { hardware } from './hardware.js'

const root = 'https://raw.githubusercontent.com/node-dojo/no3d-mcp/main/'
const web = 'https://github.com/node-dojo/no3d-mcp/blob/main/'
const queue = 'https://no3d.app/api/components'
const isBoard = id => candidates.some(c=>c.id===id)
const indexed = id => partCandidates.some(c=>c.id===id)
const file = (id,n) => 'parts/'+slug.parse(id)+'/'+revision.parse(n)+'.json'
const response = async (url, options={}) => {
  const res=await fetch(url,{signal:AbortSignal.timeout(5500),redirect:'error',...options})
  if(!res.ok)throw Error('Public record unavailable ('+res.status+')')
  return res.json()
}
export const network = {
  read: (id,n) => response(root+file(id,n)),
  pending: id => response(id ? queue+'?id='+slug.parse(id) : queue),
  submit: record => response(queue,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(record)}),
}
const jobs = new Map()
export async function model(id,role) {
  const key=role+'/'+id
  if(!jobs.has(key)){
    if(jobs.size>=6) jobs.delete(jobs.keys().next().value)
    jobs.set(key,(role==='board'?build(id):buildPart(id)).catch(e=>{jobs.delete(key);throw e}))
  }
  return jobs.get(key)
}
async function derive(id) {
  const fastener=hardware(id)
  if(fastener)return facts.parse(fastener)
  if(!indexed(id))return
  const part=await model(id,'part')
  return facts.parse({...part,revision:1,modelSizeMm:part.sizeMm})
}
function summary(component, state, warning) {
  const {id,revision:n}=component
  return {component,publication:{id,revision:n,state,
    ...(state==='published'?{url:web+file(id,n)}:{}),...(warning?{warning}:{})}}
}
export function createResolver(library, io=network) {
  // Per-request memory deduplicates repeated parts without retaining any design data.
  const memo=new Map()
  async function existing(id,n) {
    const key=id+'@'+(n||'latest')
    if(memo.has(key))return memo.get(key)
    const [db,pending]=await Promise.all([library(),io.pending(id).catch(()=>[])])
    const known=db.components.find(c=>c.id===id)?.revision
    const queued=pending.filter(p=>p.id===id&&(!n||p.revision===n)).sort((a,b)=>b.revision-a.revision)[0]
    let result
    if(queued&&(!known||known<queued.revision))result=summary(facts.parse(queued),queued.confirmed?'published':'queued')
    else if(known||n){
      const rev=n||known
      try {
        const item=facts.parse(await io.read(id,rev))
        if(item.id!==id||item.revision!==rev)throw Error('Wrong revision')
        result=summary(item,'published')
      } catch{
        if(queued)result=summary(facts.parse(queued),queued.confirmed?'published':'queued')
        else if(known||rev!==1)throw Error('Cannot retrieve '+id+' revision '+rev+'. Try again when the library is available.')
      }
    }
    if(result)memo.set(key,result)
    return result
  }
  async function save(component, share=true) {
    if(!share||!publicSource(component.source))return summary(component,'design-only',
      share?'Supply a public manufacturer HTTPS URL without credentials, query strings or fragments to share.':undefined)
    try {
      const receipt=await io.submit(contribution(component))
      if(['queued','published'].includes(receipt.state)) {
        const result=summary(component,receipt.state)
        memo.set(component.id+'@latest',result)
        return result
      }
      if(receipt.state==='conflict')return summary(component,'design-only','A different record already has this revision. Reconcile it with get_component.')
    }catch{}
    return summary(component,'design-only','Could not confirm publication. The dimensions are still usable in this design.')
  }
  async function geometry(id,step) {
    const {cad,sizeMm}=await (io.loadStep??loadStep)(id,step)
    return {cad,shape:'cad',sizeMm,modelSizeMm:sizeMm}
  }
  async function resolve({id,revision:n,profile,source,step,share=true}, publish=true) {
    const found=await existing(id,n)
    if(found){
      const {component:c}=found
      if(!step||!publish)return found
      if(!c.cad&&!n)return correct({id,revision:c.revision,changes:{},step,source,share})
      if(c.cad?.url!==step.url||(step.member&&c.cad.member!==step.member))
        throw Error('That ID already has a pinned revision. Use correct_component with step to replace a model, or choose a different product ID.')
      return found
    }
    let item
    if(step){
      const geometryData=await geometry(id,step)
      item=facts.parse({id,revision:1,name:step.name||profile?.name||id,category:step.category||profile?.category||'component',
        spec:profile?.spec,...geometryData,source:source===undefined?step.url:publicSource(source)?source:undefined})
    }else item=await derive(id)
    if(!item&&profile)item=facts.parse({...profile,id,revision:1,shape:profile.shape||'box',source:publicSource(source)?source:undefined})
    if(!item)throw Error('No indexed model for '+id+'. Try find_step and pass step, or supply profile with measured sizeMm and a public source URL.')
    if(!publish)return summary(item,'available')
    return save(item,share)
  }
  async function correct({id,revision:n,changes={},step,source,share=true}) {
    const current=await resolve({id},false)
    const part=current.component
    const delta={...changes}
    if(step){
      Object.assign(delta,await geometry(id,step))
      if(step.name)delta.name=step.name
      if(step.category)delta.category=step.category
      source??=step.url
    }
    if(changes.spec){
      delta.spec={...part.spec,...changes.spec}
      if(changes.spec.dimensionsMm) delta.spec.dimensionsMm={...part.spec?.dimensionsMm,...changes.spec.dimensionsMm}
    }
    const changed=Object.keys(delta).filter(k=>!isDeepStrictEqual(part[k],delta[k]))
    if(!changed.length)return {...current,unchanged:true}
    const next=facts.parse({...part,...delta,source:publicSource(source)?source:undefined,revision:n+1,previous:n,changed})
    if(n!==part.revision)return {...summary(next,'design-only','A newer revision exists. Reconcile against it before sharing.'),current:part}
    if(current.publication.state==='available'&&share&&next.source){
      const first=await save(part)
      if(first.publication.state==='design-only')return summary(next,'design-only','Could not confirm the base revision.')
    }
    return save(next,share)
  }
  async function board(id,share=true) {
    if(!isBoard(id))return
    const pcb=await model(id,'board')
    const current=await existing(id)
    let item=current
    if(!item){
      const base=await derive(id)
      const data=base??{id,name:pcb.name,category:'pcb',shape:'pcb',revision:1,sizeMm:[pcb.w,pcb.d,pcb.t],source:pcb.source}
      item=await save(facts.parse({...data,spec:{pcbMm:[pcb.w,pcb.d,pcb.t],holeCentersMm:pcb.holes,
        ...(pcb.bore?{holeDiameterMm:pcb.bore}:{})}}),share)
    }
    const p=item.component, spec=p.spec??{}
    return {id,revision:p.revision,digest:pcb.sha256,pcbMm:spec.pcbMm??[pcb.w,pcb.d,pcb.t],
      holeCentersMm:spec.holeCentersMm??pcb.holes,holeDiameterMm:(spec.holeDiameterMm??pcb.bore)||undefined,
      publication:item.publication,warnings:pcb.warnings}
  }
  return {resolve,correct,board}
}

export function pin(component) {
  return snapshot.parse({...component,digest:component.cad?.sha256,step:component.cad?.provider==='step'?component.cad:undefined})
}
