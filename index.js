// The input to this importer is always a public part number, never a user design.
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { deflateRawSync } from 'node:zlib'
import partSources from './part-sources.json' with {type:'json'}
import sources from './sources.json' with {type:'json'}

const notice=readFileSync(new URL('NOTICE',import.meta.url),'utf8')
const round=n=>Math.round(1000*n)/1000
export const candidates=sources.candidates.map(({id,name})=>({id,name}))
export const normalize=s=>s.toLowerCase().replace(/adafruit/g,'').replace(/[^a-z0-9]/g,'')
export function find(query) {
  const q=normalize(query)
  const exact=candidates.filter(({name,id})=>[normalize(name),normalize(id)].includes(q))
  return exact.length?exact:candidates.filter(({name,id})=>normalize(name).includes(q)||normalize(id).includes(q))
}

function bounds(mesh){
  const lo=[Infinity,Infinity,Infinity], hi=lo.map(v=>-v)
  mesh.attributes.position.array.forEach((n,i)=>{
    lo[i%3]=Math.min(lo[i%3],n)
    hi[i%3]=Math.max(hi[i%3],n)
  })
  const size=hi.map((v,i)=>round(v-lo[i]))
  return {lo,hi,size,name:mesh.name,area:size[0]*size[1],mesh}
}

// Extract closed circular loops from the board's lower planar face. Reject
// edge castellations and small pin vias. The resulting mounts are estimates.
function mounts(board,origin){
  const pos=board.mesh.attributes.position.array, idx=board.mesh.index.array
  const points=new Map(), boundary=new Map()
  for(let i=0;i<idx.length;i+=3){
    const face=idx.slice(i,i+3)
    if(face.some(j=>Math.abs(pos[j*3+2]-origin[2])>.002)) continue
    const keys=face.map(j=>{
      const xy=[0,1].map(k=>round(pos[j*3+k]-origin[k]))
      const key=xy.join(',')
      points.set(key,xy)
      return key
    })
    keys.forEach((x,k)=>{
      const y=keys[(k+1)%3], edge=[x,y].sort().join(':')
      if(boundary.has(edge))boundary.delete(edge)
      else boundary.set(edge,[x,y])
    })
  }
  const graph=new Map()
  for(const [a,b] of boundary.values()){
    for(const [x,y] of [[a,b],[b,a]]){
      if(!graph.has(x))graph.set(x,[])
      graph.get(x).push(y)
    }
  }
  const circles=[]
  for(const start of graph.keys()){
    const loop=[], stack=[start]
    let closed=true
    while(stack.length){
      const x=stack.pop(), adjacent=graph.get(x)
      if(!adjacent) continue
      if(adjacent.length!==2) closed=false
      stack.push(...adjacent)
      graph.delete(x)
      loop.push(points.get(x))
    }
    if(!closed || loop.length<8)continue
    const center=[0,1].map(k=>round(loop.reduce((a,p)=>a+p[k],0)/loop.length))
    const radii=loop.map(([x,y])=>Math.hypot(x-center[0],y-center[1]))
    const diameter=Math.round(200*radii.reduce((a,r)=>a+r,0)/radii.length)/100
    if(diameter<1.8 || diameter>4 || radii.some(r=>Math.abs(r-diameter/2)>.055))continue
    circles.push({center,diameter})
  }
  const families=circles.map(a=>circles.filter(b=>b.diameter>=a.diameter&&b.diameter-a.diameter<=.08))
  const family=families.sort((a,b)=>b.length-a.length)[0]??[]
  if(family.length<2)return {bore:0,holes:[],diameters:[]}
  const diameters=family.map(p=>p.diameter)
  return {bore:Math.min(...diameters),holes:family.map(p=>p.center),diameters}
}

function connectors(parts,center,w,d){
  const ports=[]
  for(const {name,lo,hi,size} of parts){
    const usb=/USB/i.test(name), jst=/JST/i.test(name)
    if(!usb&&!jst)continue
    const gaps=[lo[0]-center[0]+w/2,center[0]+w/2-hi[0],lo[1]-center[1]+d/2,center[1]+d/2-hi[1]]
    if(Math.min(...gaps)>2)continue
    const i=gaps.indexOf(Math.min(...gaps)),axis=i<2?1:0
    const label=usb?(/USB[ -_]?C|TYPE[ -_]?C/i.test(name)?'USB-C':'USB'):'JST'
    const at=round((lo[axis]+hi[axis])/2-center[axis])
    ports.push([label,['left','right','front','back'][i],at,round(size[axis]+1),round(size[2]+.6),18,'usb',round(lo[2]-center[2]-.3)])
  }
  return ports
}

// Quantized triangle soup, board-centred in hundredths of a millimetre.
// Runs of triangles retain their STEP body colours.
function preview(parts,origin,scale=100){
  const count=parts.reduce((sum,p)=>sum+p.mesh.index.array.length,0)
  const bytes=Buffer.alloc(count*6), groups=[]
  let offset=0
  for(const {mesh} of parts){
    const rgb=mesh.color??[.24,.25,.27]
    const color=rgb.reduce((n,v)=>n*256+Math.round(255*Math.min(1,Math.max(0,v))),0)
    const vertices=mesh.attributes.position.array
    for(const i of mesh.index.array)for(let j=0;j<3;j++){
      bytes.writeInt16LE(Math.round(scale*(vertices[3*i+j]-origin[j])),offset)
      offset+=2
    }
    groups.push([color,mesh.index.array.length])
  }
  return {format:scale===100?'xyz-i16le-0.01mm-deflate':'xyz-i16le-deflate',...(scale===100?{}:{scale}),groups,triangles:count/3,data:deflateRawSync(bytes,{level:7}).toString('base64')}
}
let kernel
async function importStep(ref,download){
  if(!ref)throw Error('No matching public STEP source. Search by product name or ID.')
  const path=ref.path.split('/').map(encodeURIComponent).join('/')
  const url='https://raw.githubusercontent.com/'+sources.repo+'/'+sources.sha+'/'+path
  const r=await download(url,{signal:AbortSignal.timeout(30000)})
  if(!r.ok)throw Error('STEP download failed (HTTP '+r.status+')')
  const input=Buffer.from(await r.arrayBuffer())
  return {...await parseStep(input),url}
}

async function parseStep(input){
  kernel??=import('occt-import-js').then(m=>m.default())
  const data=(await kernel).ReadStepFile(input,{
    linearUnit:'millimeter',linearDeflectionType:'absolute_value',linearDeflection:.06,angularDeflection:.52
  })
  if(!data.success||!data.meshes.length)throw Error('The STEP reader could not load this assembly.')
  const parts=data.meshes.map(bounds).sort((a,b)=>b.area-a.area)
  return {parts,sha256:createHash('sha256').update(input).digest('hex')}
}

export const partCandidates=partSources.map(({id,name,category})=>({id,name,category}))
export function findParts(query){
  const q=normalize(query)
  const exact=partCandidates.filter(p=>normalize(p.id)===q||normalize(p.name)===q)
  if(exact.length)return exact
  const words=query.toLowerCase().replace(/adafruit/g,'').split(/[^a-z0-9]+/).filter(Boolean)
  return partCandidates.filter(p=>words.every(w=>normalize(p.name+p.category+p.id).includes(w)))
}
export async function buildPart(id,download=fetch){
  const ref=partSources.find(p=>p.id===id)
  const {parts,url,sha256}=await importStep(ref,download)
  return {id,name:ref.name,category:ref.category,shape:'cad',source:url,
    cad:{provider:'adafruit',id,sha256,revision:sources.sha,license:'MIT'},
    notice,...envelope(parts)}
}

// A caller can supply a vendor STEP without publishing the file or its path.
export async function measureStep(bytes){
  const {parts,sha256}=await parseStep(Buffer.from(bytes))
  return {sha256,...envelope(parts)}
}
function envelope(parts){
  const axes=[0,1,2]
  const lo=axes.map(i=>Math.min(...parts.map(b=>b.lo[i])))
  const hi=axes.map(i=>Math.max(...parts.map(b=>b.hi[i])))
  const sizeMm=axes.map(i=>round(hi[i]-lo[i]))
  const center=axes.map(i=>(hi[i]+lo[i])/2)
  const scale=Math.min(100,65000/Math.max(...sizeMm))
  return {sizeMm,mesh:preview(parts,center,scale)}
}

export async function build(id,download=fetch){
  const ref=sources.candidates.find(x=>x.id===id)
  const {parts,url,sha256}=await importStep(ref,download)
  const board=parts.find(p=>/^(pcb|board)$/i.test(p.name)&&p.area>parts[0].area*.65)??parts[0]
  const [w,d,t]=board.size
  const origin=[board.lo[0]+w/2,board.lo[1]+d/2,board.lo[2]]
  const h=round(Math.max(...parts.map(p=>p.hi[2]))-origin[2])
  const below=round(origin[2]-Math.min(...parts.map(p=>p.lo[2])))
  const {bore,holes,diameters}=mounts(board,origin)
  const ports=connectors(parts,origin,w,d)
  const warnings=['CAD-derived profile. Verify mounting holes, component clearance and connector openings before printing.']
  if(new Set(diameters).size>1)warnings.push('Mounting diameters vary. Using the smallest diameter for the shared bore.')
  if(!ports.length)warnings.push('No access ports recognized. Check the connectors on your board.')
  if(below>.5)warnings.push('Components project '+below+' mm below the PCB.')
  if(t<.4||t>3||Math.min(w,d)<12||Math.max(w,d)>140)warnings.push('Unusual PCB bounds. Verify board orientation and scale.')
  return {schema:1,id,name:ref.name,w,d,t,h,below,bore,holes,diameters,ports,warnings,
    source:url,revision:sources.sha,sha256,
    license:'MIT',notice,mesh:preview(parts,origin)}
}
