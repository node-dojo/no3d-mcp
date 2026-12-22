import sources from './sources.json' with { type: 'json' }
import parts from './part-sources.json' with { type: 'json' }
import boards from './catalog.json' with { type: 'json' }
import components from './parts/index.json' with { type: 'json' }

const github = 'https://github.com/node-dojo/no3d-mcp/blob/main/'
const raw = 'https://raw.githubusercontent.com/node-dojo/no3d-mcp/main/'
const models = new Map()
for (const {id, name, category = 'pcb', path} of [...sources.candidates, ...parts]) {
  const file = path.split('/').map(encodeURIComponent).join('/')
  models.set(id, {id, name, category, model: 'https://github.com/' + sources.repo + '/blob/' + sources.sha + '/' + file})
}

function combine(catalog, records) {
  const refs = new Map(models)
  for (const {id, name, w, d, t} of catalog.items) {
    refs.set(id, {...refs.get(id), id, name, category:'pcb', pcbMm:[w,d,t], record:github + 'devices/' + id + '.json'})
  }
  for (const {id, name, category, sizeMm, revision, spec, model} of records.items) {
    refs.set(id, {...refs.get(id), id, name, category, sizeMm, revision, spec,...(model?{model}:{}),
      record:github + 'parts/' + id + '/' + revision + '.json'})
  }
  return [...refs.values()].sort((a,b) => Number(!!b.record) - Number(!!a.record))
}

export const bundled = {source:'bundled', components:combine(boards, components)}

// Share one in-flight refresh per warm HTTP instance. Keep the last working
// snapshot during outages. No client arguments leave the server.
export function hostedLibrary(request = fetch, now = Date.now) {
  let last = bundled, expires = 0, pending
  async function read(path) {
    const response = await request(raw + path, {signal:AbortSignal.timeout(3000), redirect:'error'})
    if (!response.ok) throw Error('Index unavailable')
    const value = await response.json()
    if (value.schema !== 1 || !Array.isArray(value.items)) throw Error('Unknown index version')
    return value
  }
  return async () => {
    if (now() < expires) return last
    if (!pending) {
      pending = Promise.all([read('catalog.json'), read('parts/index.json')])
        .then(([catalog, records]) => {
          last = {source:'github', components:combine(catalog, records)}
          expires = now() + 300_000
          return last
        })
        .catch(() => {
          expires = now() + 30_000
          if (last !== bundled) last = {...last, source:'cached'}
          return last
        })
        .finally(() => { pending = undefined })
    }
    return pending
  }
}
