import { z } from 'zod'

// Only these reusable dimensions are eligible for publication. Placements,
// arbitrary metadata, design URLs, files and prompts are never part of a record.
export const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(110)
const number = z.number().finite()
const mm = number.positive()
const point = z.array(number).length(3)
const xyz = z.array(mm).length(3)
const label = z.string().trim().min(1).max(128).regex(/^[^<>\u0000-\u001f]+$/)
export const spec = z.object({
  pcbMm:xyz.optional(), bodyMm:xyz.optional(), openingMm:xyz.optional(),
  dimensionsMm:z.record(z.string().regex(/^[a-zA-Z0-9 _.-]{1,48}$/),number).optional(),
  leadLengthMm:mm.optional(), massG:mm.optional(), diameterMm:mm.optional(), headHeightMm:mm.optional(),
  pitchMm:mm.optional(), lengthMm:mm.optional(), acrossFlatsMm:mm.optional(), holeDiameterMm:mm.optional(),
  holeCentersMm:z.array(z.array(number).length(2)).optional(),
})
const fields = {name:label, category:label, sizeMm:xyz, shape:z.enum(['box','cylinder','screw','nut','washer','pcb']).optional(),spec:spec.optional()}
export const profile = z.object(fields)
export const revision = z.number().int().positive()
export const digest = z.string().regex(/^[0-9a-f]{64}$/)
export function stepSource(raw) {
  return publicSource(raw) && !new URL(raw).port && !/[?#\\\s]/.test(raw)
}
const stepFile = z.object({
  url:z.string().refine(stepSource,'Use a public HTTPS STEP or ZIP URL without secrets or query strings.'),
  member:z.string().max(512).regex(/^[^<>\u0000-\u001f\\]+\.st(?:e)?p$/i).optional(),
})
export const step = stepFile.extend({name:label.optional(), category:label.optional()})
const stepCad = stepFile.extend({provider:z.literal('step'), id:slug, sha256:digest})
export const facts = profile.extend({
  id:slug, shape:z.enum(['box','cylinder','screw','nut','washer','cad','pcb']),
  revision, previous:revision.optional(), changed:z.array(z.enum([...Object.keys(fields),'cad','modelSizeMm'])).optional(),
  source:z.string().optional(), modelSizeMm:xyz.optional(),
  cad:z.discriminatedUnion('provider',[stepCad,z.object({provider:z.literal('adafruit'),id:slug,sha256:digest,
    revision:z.string().regex(/^[0-9a-f]{40}$/), license:z.literal('MIT')})]).optional(),
})
export function publicSource(raw) {
  try {
    const url = new URL(raw)
    return url.protocol === 'https:' && !url.username && !url.password && !url.search && !url.hash &&
      /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(url.hostname) && !/\.(local|internal|localhost|test|invalid|example)$/.test(url.hostname) &&
      !/[\r\n]/.test(raw) && raw.length <= 512
  } catch { return false }
}
export const snapshot = facts.pick({id:true,revision:true,name:true,sizeMm:true,category:true,shape:true,spec:true,modelSizeMm:true})
  .extend({digest:digest.optional(),step:stepFile.optional()})
const instance = z.string().regex(/^p[1-9][0-9]*$/)
const location = {at:point.describe('Centre XYZ in mm relative to PCB underside. Negative Z is behind the PCB.'),
  rot:point.describe('XYZ degrees'),actions:z.array(z.enum(['clear','open','capture','pad','reference']))}
const placement = z.object({instance, ...location})
export const placed = placement.extend({component:snapshot})
// Native editor parts can be used alone, repeated or mixed with indexed parts.
export const nativeParts = {
  cell: {size:[49,32,6], actions:['clear','pad']},
  speaker: {size:[28,28,7], actions:['open','capture']},
  module: {size:[26,18,5], actions:['clear']},
  box: {size:[28,22,9], actions:['clear']},
}
export const nativeKind = z.enum(Object.keys(nativeParts))
export const edit = placement.partial().extend({
  kind:nativeKind.optional().describe('Editable native part. Use box for a measured component.'),
  size:xyz.optional().describe('Native part dimensions XYZ in mm. A size alone creates a custom block.'),
  component:slug.optional().describe('Part ID, such as din-912-m3x10 or adafruit-3923.'),
  revision:revision.optional(), remove:z.boolean().optional(),
  step:step.optional().describe('Public STEP/STP file or ZIP. Set member for a multi-model archive.'),
  profile:profile.optional().describe('Dimensions for an unindexed item. Omit for known or sourced items.'),
  source:z.string().optional().describe('Public manufacturer page for a reusable part. Never send signed URLs.'),
  share:z.boolean().optional().describe('False keeps this part out of the public library.'),
})
export const boardProfile = z.object({id:slug, revision, pcbMm:xyz, holeCentersMm:spec.shape.holeCentersMm,
  holeDiameterMm:mm.optional(), digest:z.string().regex(/^[0-9a-f]{64}$/)})
export function pack(data) {
  const bytes = new TextEncoder().encode(JSON.stringify(data))
  let s = ''
  for(const byte of bytes) s+=String.fromCharCode(byte)
  return btoa(s).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
}
export function unpack(value) {
  if (typeof value !== 'string') return value
  const s=atob(value.replaceAll('-','+').replaceAll('_','/'))
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(s, c=>c.charCodeAt(0))))
}

// Only facts pass this boundary, never the surrounding tool arguments.
export function contribution(input) {
  const row = facts.parse(input)
  if (!publicSource(row.source)) throw Error('A public HTTPS product reference is needed to share this record.')
  if (row.revision > 1 && (row.previous !== row.revision - 1 || !row.changed?.length)) throw Error('Missing previous revision.')
  if (row.cad && row.id !== row.cad.id) throw Error('Mismatched model identity.')
  return {schema:1,...row}
}
