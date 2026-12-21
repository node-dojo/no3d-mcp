import { readFileSync, readdirSync } from 'node:fs'
import { McpServer } from '@modelcontextprotocol/server'
import { z } from 'zod'
import { boards } from './boards.js'
import { fields, design, readDesign } from './recipe.js'
import sources from './sources.json' with { type: 'json' }
import parts from './part-sources.json' with { type: 'json' }
import catalog from './catalog.json' with { type: 'json' }

const github = 'https://github.com/node-dojo/no3d-mcp/blob/main/'
const references = new Map()
for (const {id, name, category = 'pcb', path} of [...sources.candidates, ...parts]) {
  const file = path.split('/').map(encodeURIComponent).join('/')
  references.set(id, {id, name, category, model: 'https://github.com/' + sources.repo + '/blob/' + sources.sha + '/' + file})
}
for (const {id, name, w, d, t} of catalog.items) {
  references.set(id, {...references.get(id), id, name, category: 'pcb', pcbMm: [w, d, t], record: github + 'devices/' + id + '.json'})
}
// Read only packaged records. Tool arguments never become file names or URLs to fetch.
const root = new URL('./parts/', import.meta.url)
for (const entry of readdirSync(root, {withFileTypes:true})) {
  if (!entry.isDirectory()) continue
  const dir = new URL(entry.name + '/', root)
  const versions = readdirSync(dir).filter(f => /^\d+\.json$/.test(f)).sort((a,b) => parseInt(b) - parseInt(a))
  if (!versions.length) continue
  const {id, name, category, sizeMm, revision, spec} = JSON.parse(readFileSync(new URL(versions[0], dir), 'utf8'))
  references.set(id, {...references.get(id), id, name, category, sizeMm, revision, spec, record: github + 'parts/' + id + '/' + versions[0]})
}
const components = [...references.values()].sort((a,b) => Number(!!b.record) - Number(!!a.record))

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
const enclosure = z.object(shape('enclosures'))
const bins = z.object(shape('bins'))
const link = z.string().describe('Full editor URL, including the #no3d=1 fragment.')
function fromLink(url) {
  const target = new URL(url)
  const recipe = target.origin === 'https://no3d.app' && readDesign(target.pathname.split('/')[1], target.hash)
  if (!recipe) throw Error('Use the full NO3D link from create_enclosure or create_bins, including its fragment.')
  return recipe
}
function result({kind, url, parameters, warnings}) {
  return {kind, url, parameters, warnings,
    next: 'Share the complete clickable URL. Open it to inspect fit, adjust settings and export. This link describes the starting parameters, excluding subsequent manual edits.'}
}
export function createServer() {
  const server = new McpServer({name:'no3d-mcp', version:'0.3.0'}, {
    instructions:'Use millimetres. Return the full clickable design link with its fragment and any adjustments. Verify fit before printing. Hardware references and editor presets are separate.',
  })
  function tool(name, description, inputSchema, run) {
    server.registerTool(name, {description, inputSchema,
      annotations: {readOnlyHint:true, destructiveHint:false, idempotentHint:true, openWorldHint:false},
    }, async args => {
      try {
        const data = run(args)
        return {content:[{type:'text', text:JSON.stringify(data)}], structuredContent:data}
      } catch (error) {
        return {isError:true, content:[{type:'text', text:error.message}]}
      }
    })
  }
  tool('list_boards', 'List all supported enclosure presets with PCB width, depth and thickness in mm.', z.object({}), () => ({boards}))
  tool('search_components', 'Search hardware and board references. Only list_boards IDs can be used as enclosure presets.',
    z.object({query:z.string(), offset:z.number().int().nonnegative().optional()}), ({query,offset=0}) => {
      const words = query.toLowerCase().trim().split(/\s+/)
      const matches = components.filter(c => words.every(w => [c.id,c.name,c.category].join(' ').toLowerCase().includes(w)))
      return {total:matches.length, items:matches.slice(offset,offset+10), nextOffset:offset+10 < matches.length ? offset+10 : null}
    })
  tool('create_enclosure', 'Make an editable enclosure link for a supported board. Use mm, report warnings and check clearances before export.', enclosure,
    args => result(design('enclosures', args)))
  tool('create_bins', 'Make an editable bin layout link from drawer dimensions and wall height in mm. Cells use a 42 mm grid.', bins,
    args => result(design('bins', args)))
  tool('inspect_design', 'Read the supplied parameters of a NO3D design link offline.', z.object({url:link}),
    ({url}) => result(fromLink(url)))
  tool('update_design', 'Return a new link with only the requested changes. Keep the original for comparison.',
    z.object({url:link, changes:enclosure.partial().extend(bins.partial().shape).strict()}), ({url,changes}) => {
      const {kind, parameters} = fromLink(url)
      const unknown = Object.keys(changes).filter(name => !Object.hasOwn(fields[kind], name))
      if (unknown.length) throw Error('Unsupported for ' + kind + ' — ' + unknown.join(', '))
      return result(design(kind, {...parameters, ...changes}))
    })
  return server
}
