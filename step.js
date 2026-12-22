import { request } from 'node:https'
import { lookup } from 'node:dns/promises'
import { createHash } from 'node:crypto'
import { crc32 } from 'node:zlib'
import ipaddr from 'ipaddr.js'
import { fromBufferPromise } from 'yauzl'
import { measureStep } from './index.js'
import { digest, slug, step, stepSource } from './component-schema.js'

const kicad = 'https://gitlab.com/kicad/libraries/kicad-packages3D/-/'
const mirror = 'https://raw.githubusercontent.com/node-dojo/no3d-mcp/main/parts/'
const maxBytes = 40 * 1024 * 1024
const isStep = /\.st(?:e)?p$/i
export const isKiCad = url => url.startsWith(kicad+'raw/') &&
  /^[0-9a-f]{40}\/[A-Za-z0-9_.,+-]+\.3dshapes\/[A-Za-z0-9_.,+-]+\.step$/.test(url.slice((kicad+'raw/').length))

async function limited(stream, limit) {
  let size=0
  const chunks=[]
  for await(const chunk of stream) {
    size+=chunk.length
    if(size>limit)throw Error('Download exceeds the import memory budget.')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks,size)
}

// Never let an untrusted page, model, redirect or DNS change reach internal services.
// Resolve once per hop, reject mixed answers and connect to the inspected address.
export async function publicAddress(host, resolve=lookup) {
  const addresses=await resolve(host,{all:true,verbatim:true})
  if(!addresses.length || addresses.some(({address})=>{
    const ip=ipaddr.parse(address)
    return ip.range()!=='unicast' || (ip.kind()==='ipv6' && !ip.match(ipaddr.parse('2000::'),3))
  }))throw Error('This host does not resolve to a public address.')
  return addresses.find(a=>a.family===4)??addresses[0]
}
async function download(input,limit=maxBytes,redirects=3,signal=AbortSignal.timeout(20000)) {
  if(!stepSource(input))throw Error('Use a public HTTPS download link without credentials or query parameters.')
  const url=new URL(input)
  const {address,family}=await publicAddress(url.hostname)
  const response=await new Promise((resolve,reject)=>{
    const req=request(url,{agent:false, family, autoSelectFamily:false, signal,
      lookup:(_host,_opts,done)=>done(null,address,family),
      headers:{'User-Agent':'NO3D-MCP/0.5 (https://no3d.app/agents)','Accept-Encoding':'identity'}},resolve)
    req.on('error',reject)
    req.end()
  })
  if(response.statusCode!==200){
    response.destroy()
    if(redirects && [301,302,303,307,308].includes(response.statusCode) && response.headers.location)
      return download(new URL(response.headers.location,url).href,limit,redirects-1,signal)
    throw Error('Download failed (HTTP '+response.statusCode+'). Try a direct public model URL.')
  }
  return {bytes:await limited(response,limit),url:url.href}
}
export function verifyStep(bytes,expected) {
  if(!bytes.subarray(0,512).toString().trimStart().startsWith('ISO-10303-21;') ||
     !bytes.subarray(-2048).toString().includes('END-ISO-10303-21;'))
    throw Error('Expected a STEP model. Use find_step on a product page or supply a direct STEP or ZIP URL.')
  if(expected && createHash('sha256').update(bytes).digest('hex')!==digest.parse(expected))
    throw Error('The STEP file has changed. Keep the original design or import a new revision.')
  return bytes
}

export async function extractStep(bytes,member) {
  if(bytes.length<2 || bytes.readUInt16LE(0)!==0x4b50) {
    if(member)throw Error('Expected a ZIP archive with the specified STEP member.')
    return {bytes:verifyStep(bytes)}
  }
  const zip=await fromBufferPromise(bytes,{lazyEntries:true,autoClose:false})
  try{
    const entries=[]
    for await(const entry of zip.eachEntry()){
      if(isStep.test(entry.fileName)&&!/(^|\/)(__MACOSX\/|\._)/.test(entry.fileName))
        entries.push(entry)
    }
    const matches=member?entries.filter(x=>x.fileName===member):entries
    if(matches.length!==1)throw Error(entries.length?'Specify step.member exactly. STEP files: '+JSON.stringify(entries.slice(0,30).map(x=>x.fileName.slice(0,512))):'No STEP model in that ZIP.')
    const file=matches[0]
    if(file.uncompressedSize>maxBytes)throw Error('Selected model exceeds the import memory budget.')
    const data=await limited(await zip.openReadStreamPromise(file),maxBytes)
    if(crc32(data)!==file.crc32)throw Error('Damaged STEP file in ZIP.')
    return {bytes:verifyStep(data),member:file.fileName}
  }finally{zip.close()}
}

// Only a commit-pinned, unmodified KiCad file is copied by the publisher.
// This code path never follows redirects or fetches submitted third-party URLs.
export async function archiveStep(cad) {
  if(cad.provider!=='step'||cad.member||!isKiCad(cad.url))return
  const {bytes}=await download(cad.url,maxBytes,0)
  return verifyStep(bytes,cad.sha256)
}

export async function loadStep(id,input,expected) {
  const {url,member}=step.parse(input)
  slug.parse(id)
  let data
  if(expected && isKiCad(url) && !member) {
    const path=mirror+id+'/'+digest.parse(expected)+'.step'
    try { data={bytes:verifyStep((await download(path,maxBytes,0)).bytes,expected)} }
    catch { /* Publication may still be pending. Check the upstream copy. */ }
  }
  if(!data)data=await extractStep((await download(url)).bytes,member)
  verifyStep(data.bytes,expected)
  const {sha256,sizeMm,mesh}=await measureStep(data.bytes)
  return {cad:{provider:'step',id,url,sha256,...(data.member?{member:data.member}:{})},sizeMm,mesh}
}

const clean = s => s.toLowerCase().replace(/[^a-z0-9]/g,'')
const asId = s => s.toLowerCase().replace(/[^a-z0-9]+/g,'-').slice(0,110).replace(/^-|-$/g,'')
let cached, refresh
async function catalog() {
  if(cached&&cached.expires>Date.now())return cached.items
  if(!refresh)refresh=(async()=>{
    const head='https://gitlab.com/api/v4/projects/kicad%2Flibraries%2Fkicad-packages3D/repository/commits/master'
    const sha=JSON.parse((await download(head,1024*1024)).bytes).id
    if(!/^[0-9a-f]{40}$/.test(sha))throw Error('No KiCad revision available.')
    const res=await fetch(kicad+'files/'+sha+'?format=json',{redirect:'error',signal:AbortSignal.timeout(12000)})
    if(!res.ok)throw Error('KiCad listing unavailable.')
    const paths=JSON.parse(await limited(res.body,4*1024*1024))
    const items=paths.filter(path=>isStep.test(path)).map(path=>kicad+'raw/'+sha+'/'+path).filter(isKiCad)
    if(!items.length)throw Error('No KiCad files available.')
    cached={items,expires:Date.now()+3600000}
    return items
  })().catch(error=>{if(cached)return cached.items;throw error}).finally(()=>{refresh=undefined})
  return refresh
}
export async function findStep({query='',pageUrl,offset=0}) {
  let files
  if(pageUrl) {
    const page=await download(pageUrl,3*1024*1024)
    files=new Set()
    for(const [,href] of page.bytes.toString().matchAll(/\bhref\s*=\s*["']([^"'<>]+)["']/gi)){
      try{
        const url=new URL(href,page.url)
        if(stepSource(url.href)&&/\.(?:step|stp|zip)$/i.test(url.pathname))files.add(url.href)
      }catch{ /* Ignore invalid HTML links. */ }
    }
  }else files=await catalog()
  const words=query.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)
  const hits=[]
  for(const url of files){
    let name
    try{name=decodeURIComponent(url.split('/').at(-1)).replace(/\.[^.]+$/,'')}catch{continue}
    const text=clean(name+' '+url.split('/').at(-2).split('.')[0])
    if(!words.every(word=>text.includes(word)||(/^cr\d{4}$/.test(word)&&text.includes(word.slice(2)))))continue
    const id=asId((isKiCad(url)?'kicad-':'')+name)
    if(id)hits.push({id,step:{url,name:name.replaceAll('_',' ').slice(0,128)},source:pageUrl||url})
  }
  return {total:hits.length,items:hits.slice(offset,offset+10),nextOffset:offset+10<hits.length?offset+10:null}
}
