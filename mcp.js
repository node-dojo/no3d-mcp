import { McpServer } from '@modelcontextprotocol/server'
import { z } from 'zod'
import { boards } from './boards.js'
import { fields, design, readDesign } from './recipe.js'
import { hostedLibrary } from './library.js'
import { candidates } from './index.js'
import { createResolver, network } from './sourcing.js'
import { enclosure as assemble } from './placement.js'
import { insertion } from './assembly.js'
import { shareLayout } from './sharing.js'
import { assemblyLink, discover, readAssembly, saveAssembly } from './assemblies.js'
import { findStep } from './step.js'
import { slug, revision, edit, profile, step } from './component-schema.js'
import { standards, hardware } from './hardware.js'
const share=z.boolean().optional().describe('New public facts and relative layouts of verified public parts are contributed automatically. False keeps the layout private.')
const evidence=z.string().optional().describe('Public manufacturer HTTPS product or drawing URL without credentials or query parameters.')
const placement={parts:edit.array().optional(),assemblies:insertion.array().optional(),share}


function schema(field) {
  let type = field.choices ? z.enum(field.choices) : field.boolean ? z.boolean() : z.number()
  const description = [field.help, field.range?.join('–')].filter(Boolean).join(' ')
  if (description) type = type.describe(description)
  return type
}
function shape(kind) {
  return Object.fromEntries(Object.entries(fields[kind]).map(([name, field]) =>
    [name, name === 'board' ? schema(field) : schema(field).optional()]))
}
const enclosure = z.object({...shape('enclosures'),...placement})
const creation=enclosure.extend({
  goal:z.string().optional().describe('Positive accessory keywords, e.g. battery, speaker, fan. Omit personal information. Provide exact models and quantities in parts.'),
  autoMatch:z.boolean().optional().describe('Defaults to true. False starts without an automatic layout.')
})
const bins = z.object(shape('bins'))
const link = z.string().describe('Full editor URL, including the #no3d=1 fragment.')
function fromLink(url) {
  const target = new URL(url)
  const recipe = target.origin === 'https://no3d.app' && readDesign(target.pathname.split('/')[1], target.hash)
  if (!recipe) throw Error('Use the full NO3D link from create_enclosure or create_bins, including its fragment.')
  return recipe
}
function result({kind, url, parameters, warnings, assemblyMatch, publications=[]}) {
  return {kind, url, parameters, warnings, publications,...(assemblyMatch?{assemblyMatch}:{}),
    next: 'Share the complete clickable URL. Open it to inspect fit, adjust settings and export. This link describes the starting parameters, excluding subsequent manual edits.'}
}
export function createServer(library = hostedLibrary(), io = network) {
  const server = new McpServer({name:'no3d-mcp', version:'0.7.0'}, {
    instructions:'Use millimetres. Return the full clickable design link with its fragment and any adjustments. Verify fit before printing. Use search_components then place components with parts. For missing geometry call find_step. Confirm the part variant, then pass step to source_component or parts. For other vendors search the web for a public STEP/STP or ZIP link. Fall back to manufacturer dimensions with a warning. New reusable facts, corrections and relative layouts made entirely of public parts are public by default. Use share:false for private layouts. Never include private data. Keep old designs pinned. On create_enclosure pass goal keywords and all known requested parts. The closest matching layout is applied automatically, even for partial matches. With parts, only listed items are used. Check assemblyMatch, source any missing accessories, and finish with update_design. Use search_assemblies to compare layouts or pass any enclosure URL in assemblies[].ref. Use save_assembly to preserve edits for reuse.',
  })
  function tool(name, description, inputSchema, run) {
    const writes=['save_assembly','create_enclosure','update_design','source_component','correct_component'].includes(name)
    server.registerTool(name, {description, inputSchema,
      annotations: {readOnlyHint:!writes, destructiveHint:false, idempotentHint:!writes, openWorldHint:writes||['search_components','get_component','find_step','search_assemblies','get_assembly'].includes(name)},
    }, async args => {
      try {
        const data = await run(args,createResolver(library,io))
        const changes=args.changes??args
        const target=name==='save_assembly'?data.assembly:data.kind==='enclosures'?data.parameters:null
        if(target&&writes&&(data.assemblyMatch?.ref||changes.parts||changes.assemblies||name==='save_assembly'||name==='correct_component'||name==='source_component')){
          data.assemblyPublication=changes.share===false?{state:'private'}:await shareLayout(target,io.assemblies)
          if(data.assemblyPublication.ref)data.assemblyPublication.note='Public relative layout only. Use the full design link to preserve exact placement and manual settings.'
        }
        return {content:[{type:'text', text:JSON.stringify(data)}], structuredContent:data}
      } catch (error) {
        return {isError:true, content:[{type:'text', text:error.message}]}
      }
    })
  }
  tool('search_assemblies','Find reusable assemblies by component, board or name. Use the returned ref to pin a revision.',
    z.object({query:z.string().optional(),board:slug.optional()}),async({query,board})=>({items:await discover(query,board)}))
  tool('get_assembly','Inspect a reusable assembly by ref or any NO3D enclosure URL. Returns pinned parts, zones, wires and an editable URL.',
    z.object({ref:insertion.shape.ref}),async({ref})=>assemblyLink(await readAssembly(ref)))
  tool('save_assembly','Save a named layout from an enclosure URL for reuse. Omit instances for the whole assembly. Keep the full ref for exact settings. Relative layouts of public parts publish automatically unless share is false.',
    z.object({url:link,id:slug.optional(),name:z.string().optional(),instances:insertion.shape.instances,share}),saveAssembly)
  tool('list_boards', 'Built-in boards and indexed CAD boards usable as the primary PCB.', z.object({}), () => ({boards,indexed:candidates}))
  tool('search_components', 'Search public parts, indexed STEP files and DIN hardware. Use component IDs in parts or use list_boards for primary PCBs.',
    z.object({query:z.string(), offset:z.number().int().nonnegative().optional()}), async ({query,offset=0}) => {
      const {source,components}=await library()
      const rows=new Map([...standards,...components].map(c=>[c.id,c]))
      for (const record of await io.pending().catch(()=>[])) {
        if ((rows.get(record.id)?.revision??0) < record.revision || !rows.get(record.id)?.record) {
          const {id,name,category,sizeMm,revision,spec}=record
          rows.set(id,{id,name,category,sizeMm,revision,spec,...(record.cad?.url?{model:record.cad.url}:{}),state:record.confirmed?'published':'queued',
            ...(record.confirmed?{record:'https://github.com/node-dojo/no3d-mcp/blob/main/parts/'+id+'/'+revision+'.json'}:{})})
        }
      }
      const exact=hardware(query.toLowerCase())
      if(exact&&!rows.has(exact.id))rows.set(exact.id,exact)
      const normalize=s=>s.toLowerCase().replaceAll('×','x').replace(/[^a-z0-9]/g,'')
      const words=query.split(/\s+/).map(normalize).filter(Boolean)
      const matches=[...rows.values()].filter(c=>words.every(w=>normalize([c.id,c.name,c.category].join(' ')).includes(w)))
      matches.sort((a,b)=>Number(b.id===query)-Number(a.id===query))
      return {source,total:matches.length,items:matches.slice(offset,offset+10),nextOffset:offset+10<matches.length?offset+10:null}
    })
  tool('find_step','Find unindexed STEP models by part number or keywords in KiCad, or scan a public manufacturer pageUrl for STEP/STP/ZIP downloads. Empty query lists page links. Verify the variant, then pass id, step and source to source_component.',
    z.object({query:z.string(),pageUrl:z.string().optional(),offset:z.number().int().nonnegative().optional()}), findStep)
  tool('get_component','Read dimensions and revision, or measure an indexed model without publishing.',
    z.object({id:slug,revision:revision.optional()}),(args,r)=>r.resolve(args,false))
  tool('source_component','Import step.url (public STEP/STP or ZIP) and measure the actual CAD, resolve an indexed ID or hardware, or supply profile and source. Adds CAD to dimensional entries. Automatically shares reusable records and archives KiCad originals. Supply design url and placement to insert.',
    z.object({id:slug,step:step.optional(),profile:profile.optional(),source:evidence,share,url:link.optional(),placement:edit.pick({at:true,rot:true,actions:true}).optional()}),
    async (args,r)=>{
      const current=args.url?fromLink(args.url):null
      if(current&&current.kind!=='enclosures')throw Error('Use an enclosure link.')
      const found=await r.resolve(args)
      if(!current)return found
      return {...found,...result(await assemble({share:args.share,parts:[{...args.placement,component:args.id}]},r,current.parameters,found))}
    })
  tool('correct_component','Supply step for a new CAD revision or changes for corrected dimensions with a public reference to a component revision. Private corrections remain design-only. Pass url and instance to create an updated design.',
    z.object({id:slug,revision,changes:profile.partial().optional(),step:step.optional(),source:evidence,share,url:link.optional(),instance:edit.shape.instance}),
    async (args,r)=>{
      const current=args.url?fromLink(args.url):null
      if(current&&!current.parameters.parts?.some(p=>p.instance===args.instance&&p.component?.id===args.id))
        throw Error('Specify the matching component instance from inspect_design.')
      const found=await r.correct(args)
      if(!current)return found
      return {...found,...result(await assemble({share:args.share,parts:[{instance:args.instance,component:args.id}]},r,current.parameters,found))}
    })
  tool('create_enclosure','Automatically start from the closest assembly. Pass positive goal keywords and all requested parts by ID. Review assemblyMatch and finish missing items. Use assemblies with a saved ref and optional offset before part edits. Add parts by ID, XYZ centre at [x,y,z] in mm and clearance actions. New public profiles are contributed automatically.',creation,
    async (args,r)=>result(await assemble(args,r)))
  tool('create_bins', 'Make an editable bin layout link from drawer dimensions and wall height in mm. Cells use a 42 mm grid.', bins,
    args => result(design('bins', args)))
  tool('inspect_design', 'Read the supplied parameters of a NO3D design link offline.', z.object({url:link}),
    ({url}) => result(fromLink(url)))
  tool('update_design', 'Edit a link. Supply parts with instance to move or remove an item, or component to adopt its latest revision. New public parts are contributed automatically.',
    z.object({url:link, changes:enclosure.partial().extend(bins.partial().shape).strict()}), async ({url,changes},r) => {
      const {kind, parameters} = fromLink(url)
      const unknown = Object.keys(changes).filter(name => !Object.hasOwn(fields[kind], name)&&!(kind==='enclosures'&&Object.hasOwn(placement,name)))
      if (unknown.length) throw Error('Unsupported for ' + kind + ' — ' + unknown.join(', '))
      if(kind==='enclosures')return result(await assemble(changes,r,parameters))
      return result(design(kind, {...parameters, ...changes}))
    })
  return server
}
