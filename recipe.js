// Shared by the MCP server and the browser. Links contain only named design
// parameters, in millimetres/degrees. Never forward arbitrary settings.
import examples from './assemblies/catalog.json' with { type:'json' }
import { item, layout, asParameters } from './assembly.js'
import { boardProfile, pack, unpack } from './component-schema.js'
import { indexedBoards } from './indexed-boards.js'
import { boards } from './boards.js'

export const fields = {
  enclosures: {
    board: { choices: [...boards.map(b => b.id), ...indexedBoards], help: 'Choose a preset or indexed CAD board from list_boards.' },
    back: { choices: ['lattice', 'solid'] },
    front: { choices: ['bare', 'bezel', 'lattice', 'lid'] },
    placement: { choices: ['desk', 'free', 'wall', 'floor'] },
    stand: { boolean: true, help: 'Applies to desk and free placements.' },
    lean: { range: [0, 36], help: 'Stand tilt in degrees.' },
    footGap: { range: [0, 36], help: 'Gap above the desk.' },
    cornerRadius: { range: [1, 12] },
    wall: { key: 'skin', range: [1.6, 4.5], help: 'Solid wall thickness.' },
    ribRadius: { key: 'rib', range: [1, 5.8], help: 'Lattice rib radius.' },
    depth: { key: 'z', range: [8, 39], help: 'PCB underside height. This is not total case depth.' },
    pcbWidth: { key: 'w', range: [54, 135], help: 'Width of custom PCB only.' },
    pcbDepth: { key: 'd', range: [36, 135], help: 'Depth of custom PCB only.' },
    seed: { range: [1, 999], integer: true },
  },
  bins: {
    width: { key: 'W', range: [84, 915] },
    depth: { key: 'D', range: [84, 560] },
    height: { key: 'H', range: [0, 200], help: 'Bin wall height.' },
    wall: { key: 'T', range: [0.5, 20] },
    gap: { range: [0, 5] },
    cornerRadius: { key: 'Rc', range: [0, 20] },
    maxMult: { range: [1, 6], integer: true, help: 'Maximum cell span in 42 mm units.' },
    seed: { range: [0, 9999], integer: true },
  },
}

export function design(kind, input) {
  const parameters = {}, settings = {}, warnings = []
  if (kind === 'enclosures' && !fields.enclosures.board.choices.includes(input.board)) {
    throw Error('Choose a board from list_boards. For a rectangular example, choose custom.')
  }
  for (const [name, field] of Object.entries(fields[kind])) {
    const raw = input[name]
    if (raw == null) continue
    if (name.startsWith('pcb') && input.board !== 'custom') {
      warnings.push(name + ' only applies to the custom PCB. Preset dimensions are fixed.')
      continue
    }
    let value = raw
    if (field.range) {
      const [min, max] = field.range
      if (String(raw).trim() === '' || !Number.isFinite(Number(raw))) throw Error('Invalid ' + name)
      value = Math.min(max, Math.max(min, field.integer ? Math.round(raw) : Number(raw)))
      if (value !== Number(raw)) warnings.push(name + ' adjusted to ' + value + ' for the editor.')
    } else if (field.boolean) {
      if (!['true', 'false'].includes(String(raw))) throw Error('Invalid ' + name)
      value = String(raw) === 'true'
    } else if (!field.choices.includes(raw)) throw Error('Invalid ' + name)
    parameters[name] = value
    settings[field.key ?? name] = name === 'back' && value === 'lattice' ? 'web' : value
  }
  if (input.board === 'custom') warnings.push('Custom uses an example connector and mounting pattern. Check against the actual board.')
  const params = new URLSearchParams({ no3d: '1', ...parameters })
  if (kind === 'enclosures') {
    if (input.profile && indexedBoards.includes(input.board)) {
      const value=boardProfile.parse(unpack(input.profile))
      if(value.id===input.board) {
        parameters.profile=value
        params.set('profile',pack(value))
      }
    }
    if (input.layout) {
      const value=layout.parse(unpack(input.layout))
      if(Object.keys(value).length){
        parameters.layout=value
        params.set('layout',pack(value))
      }
    }
    if (input.parts) {
      const items=item.array().parse(unpack(input.parts))
      if (items.length) {
        parameters.parts=items
        params.set('parts',pack(items))
      }
    }
  }
  const hash=params.toString()
  if (hash.length>6000) warnings.push('This link is long. Preserve the full fragment and download a design copy after opening it.')
  return { kind, url: 'https://no3d.app/' + kind + '/#' + hash, parameters, warnings, settings }
}

export function readDesign(kind, hash) {
  const params = new URLSearchParams(hash.replace(/^#/, ''))
  if (params.get('no3d') !== '1' || !Object.hasOwn(fields, kind)) return null
  const input=Object.fromEntries(params)
  if(kind==='enclosures'&&input.assembly){
    const record=examples.find(r=>r.id+'@'+r.revision===input.assembly)
    if(!record)throw Error('Unknown assembly revision.')
    return design(kind,{...asParameters(record),...input})
  }
  return design(kind,input)
}
