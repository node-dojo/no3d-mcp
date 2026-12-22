// Rank small descriptors locally. No query, local identifier or saved document
// goes to the public index. Expand geometry only for the winning layout.
import { hostedLibrary, bundled } from './library.js'
import { hardware } from './hardware.js'
import { boards } from './boards.js'
import catalog from './assemblies/catalog.json' with { type:'json' }
import { insertAssembly } from './assembly.js'
import { sharedIndex, publicLayout } from './sharing.js'

const library=hostedLibrary()
const known=new Map(bundled.components.map(p=>[p.id,p]))
const words=text=>String(text??'').toLowerCase().match(/[a-z0-9]+/g)??[]
const noise=new Set(words('a an the i need want for my to of and or with on in this that build case housing enclosure project make create use using fit include add plus board pcb assembly layout design device component parts part custom mm apart spacing'))
const aliases=new Map(Object.entries({
  speakers:'speaker',audio:'speaker',loudspeaker:'speaker',
  lithium:'battery',lipo:'battery',cell:'battery',cells:'battery',batteries:'battery',
  cr2032:'2032','1x2032':'2032',holders:'holder',screws:'screw',fans:'fan',sensors:'sensor',
  batteryholder:'holder',buttons:'button',switches:'switch',displays:'display',screen:'display'
}))
function tokens(text){
  return [...new Set(words(text).filter(w=>!noise.has(w)).map(w=>aliases.get(w)??w))]
}
function slot(p,relative){
  const c=relative?relative.get(p.id)??hardware(p.id):p.component
  const key=relative?p.id:c?.id??p.kind
  const kind=relative||c?undefined:p.kind
  const tags=tokens([key,c?.name,c?.category,kind].join(' '))
  if(kind==='speaker')tags.push('round')
  if(tags.includes('holder')&&tags.includes('2032'))tags.push('coin')
  return {key,kind,tags,at:p.at,size:p.size??c?.sizeMm,revision:p.revision??c?.revision}
}
export function candidate(record,summary){
  const parts=record.data?.parts??record.parts
  const {id,name,board,revision,depth}=record
  return {summary:summary??{id,name,board,revision,ref:id+'@'+revision,parts:parts.length,
    wires:record.layout?.wires?.length??0,components:parts.map(p=>p.component?.id??p.kind)},
    slots:parts.map(p=>slot(p)),depth}
}
export async function candidates(offline=false){
  const all=catalog.map(c=>candidate(c))
  if(offline)return all
  const [layouts,parts]=await Promise.all([sharedIndex().catch(()=>[]),library()])
  const latest=new Map(parts.components.map(p=>[p.id,p]))
  for(const raw of layouts){
    const parsed=publicLayout.safeParse(raw)
    if(!parsed.success)continue
    const {id,parts,wires}=parsed.data
    const components=parts.map(p=>p.id)
    all.push({summary:{id,revision:1,ref:id+'@1',name:components.join(' + ').slice(0,128),components,
      parts:parts.length,wires:wires.length,placement:'Relative to the group centre at [0,0,-13] mm. Supply an offset to position it.'},
      slots:parts.map(p=>slot(p,latest)),depth:26})
  }
  return all
}

function fit(row,pairs,{board,depth,pcbWidth,pcbDepth}){
  const dims=board==='custom'?[pcbWidth??65,pcbDepth??45]:boards.find(b=>b.id===board)?.pcbMm
  let score=row.summary.board===board&&board?4:0
  if(depth&&row.depth)score+=2/(1+Math.abs(row.depth-depth))
  for(const {slot:s} of pairs){
    if(dims&&s.size&&[0,1].some(i=>2*Math.abs(s.at[i])+s.size[i]>dims[i]))score-=4
  }
  return score
}
function compare(a,b){
  for(const k of ['direct','exact','hits','score'])if(a[k]!==b[k])return b[k]-a[k]
  return 0 // stable order prefers named snapshots, then recent work and examples
}
export function rank(rows,input={},search=false){
  const {goal='',parts=[]}=input
  const text=goal.toLowerCase().trim()
  const positive=search?text:text.replace(/\b(?:no|without|omit|exclude|excluding|skip|except|not)\b[^,;.]*/g,'')
  const spacingPattern=/(\d+(?:\.\d+)?)\s*mm\s*(?:apart|spacing)/
  const spacing=Number(positive.match(spacingPattern)?.[1])
  const wanted=tokens(positive.replace(spacingPattern,''))
  const groups=positive.replace(spacingPattern,'').split(/[,;+]|\band\b|\bwith\b/).map(tokens)
  const result=[]
  for(const row of rows){
    const {summary:s,slots}=row
    const direct=search&&!!text&&[s.ref,s.id,s.name].some(v=>v.toLowerCase()===text)?1:0
    const label=tokens([s.id,s.name,s.board].join(' '))
    const pairs=[],covered=new Set()
    let exact=0
    if(parts.length){
      // Reserve exact IDs first, including repeated components. A similar
      // footprint may suggest a centre but must never replace a requested part.
      const used=new Set()
      for(const approximate of [false,true])for(const [i,p] of parts.entries()){
        if(pairs.some(x=>x.edit===i))continue
        const key=p.component??p.kind
        const standard=hardware(key)
        const profile=p.profile??standard??known.get(key)
        const role=p.kind??standard?.shape??profile?.category?.toLowerCase()??p.step?.category?.toLowerCase()
        const size=profile?.sizeMm
        const options=slots.filter(x=>!used.has(x)&&(approximate
          ? role&&!['box','component','hardware','module','other'].includes(role)&&x.tags.includes(aliases.get(role)??role)
          : p.component?x.key===key:x.kind===key))
        const distance=x=>Number(p.revision!=null&&p.revision!==x.revision)*1000+
          (size&&x.size?size.reduce((n,v,j)=>n+Math.abs(v-x.size[j]),0):0)
        const slot=options.sort((a,b)=>distance(a)-distance(b))[0]
        if(!slot)continue
        used.add(slot)
        pairs.push({edit:i,slot,approximate})
        if(!approximate)exact++
      }
    }else{
      // A positive role or identifying number is needed to insert a part.
      // A board name or a project title by itself is only a search result.
      const options=slots.map(x=>({x,found:wanted.filter(w=>x.tags.includes(w))}))
        .sort((a,b)=>b.found.length-a.found.length)
      for(const {x,found} of options){
        if(!found.length)continue
        // A model number qualifies its own phrase. Don't substitute a
        // generic speaker for "speaker 9999" or a different hardware size.
        if(!search&&!groups.some(group=>group.some(w=>found.includes(w))&&
          group.every(w=>!/\d/.test(w)||words(input.board).includes(w)||found.includes(w)||covered.has(w))))continue
        if(!search&&!found.some(w=>/\d/.test(w)||!['mini','oval','round','coin','adafruit','kicad','keystone','din','box','other'].includes(w)))continue
        if(!search&&found.every(w=>covered.has(w)))continue
        pairs.push({slot:x})
        for(const w of found)covered.add(w)
      }
    }
    const tags=new Set([...label,...slots.flatMap(x=>x.tags)])
    const hits=wanted.filter(w=>tags.has(w)).length
    if(!pairs.length&&!(search&&(direct||hits||!text)))continue
    let score=fit(row,pairs,input)-(slots.length-pairs.length)
    for(const {slot,edit} of pairs){
      if(edit===undefined)continue
      const p=parts[edit]
      if(p.revision&&slot.revision===p.revision)score+=2
      if(p.at)score+=3/(1+Math.hypot(...p.at.map((v,i)=>v-slot.at[i])))
      const size=p.profile?.sizeMm??known.get(p.component)?.sizeMm??hardware(p.component)?.sizeMm
      if(size&&slot.size)score+=2/(1+Math.hypot(...size.map((v,i)=>v-slot.size[i])))
    }
    if(spacing&&pairs.length===2)score+=12/(1+Math.abs(Math.abs(pairs[0].slot.at[0]-pairs[1].slot.at[0])-spacing))
    if(s.ref.startsWith('local:'))score+=0.5
    if(!parts.length)exact=covered.size
    else score+=pairs.filter(p=>p.approximate).length*8
    const remaining=parts.length?parts.filter((p,i)=>!pairs.some(x=>x.edit===i&&!x.approximate)).map(p=>p.component??p.kind)
      :wanted.filter(w=>!covered.has(w)&&!words(s.board).includes(w)&&!words(input.board).includes(w)&&w!=='crowpanel')
    result.push({row,pairs,exact,hits,score,direct,remaining})
  }
  return result.sort(compare)
}
export function searchRows(rows,query='',board){
  if(!query.trim()&&!board)return rows.map(row=>row.summary)
  return rank(rows,{goal:query,board},true).map(({row,remaining})=>({...row.summary,remaining}))
}

// Only seed a fresh design. Explicit sources and edits to existing instances
// are authoritative. Try the next candidate if a public revision is offline.
export async function start(input,dest,load,rows,notes,native=false){
  const {goal,parts=[],autoMatch,assemblies,board}=input
  if(autoMatch===false||assemblies?.length||input.assemblyPreset||input.wires?.length||
    parts.some(p=>p.instance||p.remove)||(!goal?.trim()&&!parts.length))return
  let ranked
  try{ranked=rank(await rows(),input)}
  catch{notes.push('Assembly search unavailable. Started with the requested parts.')}
  for(const {row,pairs,remaining} of ranked??[]){
    const {ref}=row.summary
    try{
      const sourceNotes=[]
      const record=await load(ref,sourceNotes)
      const src=native?record.data.parts:record.parts
      // Check index and revision still agree before using any coordinates.
      if(src.length!==row.slots.length||src.some((p,i)=>(p.component?.id??p.kind)!==row.slots[i].key))throw Error('Layout changed')
      const chosen=pairs.map(pair=>({...pair,part:src[row.slots.indexOf(pair.slot)]}))
      const selected=chosen.filter(x=>!x.approximate)
      const draft=structuredClone(dest)
      const edits=parts.map(p=>({...p}))
      const id=p=>native?p.id:p.instance
      const instances=selected.map(x=>id(x.part))
      if(record.board!==board){
        const layout=native?record.data:record.layout
        if(layout?.wires)layout.wires=layout.wires.filter(w=>![w.from,w.to].some(k=>k.startsWith('base.')))
      }
      if(instances.length){
        const use=insertAssembly(draft,record,{ref,instances},board,sourceNotes,native)
        const ordered=src.filter(p=>instances.includes(id(p)))
        for(const x of selected)if(x.edit!==undefined)edits[x.edit].instance=use.instances[ordered.indexOf(x.part)]
      }
      for(const x of chosen)if(x.approximate){
        edits[x.edit].at??=x.part.at
        sourceNotes.push('Reused only the position of '+x.slot.key+' for '+(parts[x.edit].component??parts[x.edit].kind)+'. Check clearance.')
      }
      if(native&&record.data.private)draft.private=true
      Object.assign(dest,draft)
      notes.push(...sourceNotes)
      const match={ref,status:remaining.length?'partial':'exact',reused:chosen.map(x=>x.slot.key),remaining,
        skipped:src.length-chosen.length,positionsOnly:chosen.filter(x=>x.approximate).map(x=>x.slot.key)}
      return {match,edits,depth:row.depth}
    }catch{notes.push('Could not load '+ref+'. Continued assembly search.')}
  }
  return {match:{status:'none',remaining:parts.length?parts.map(p=>p.component??p.kind):tokens(goal)},edits:parts}
}
