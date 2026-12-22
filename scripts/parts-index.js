import { readdirSync, readFileSync, writeFileSync } from 'node:fs'

// Publish a compact index so searches need no API token, repository listing,
// individual CAD downloads, or user-supplied query sent to GitHub.
const items = []
for (const id of readdirSync('parts').sort()) {
  if (!/^[a-z0-9-]+$/.test(id)) continue
  const revisions = readdirSync('parts/' + id)
    .filter(file => /^[1-9]\d*\.json$/.test(file))
    .map(file => parseInt(file, 10))
  if (!revisions.length) continue
  const revision = Math.max(...revisions)
  const data = JSON.parse(readFileSync('parts/' + id + '/' + revision + '.json','utf8'))
  if (data.id !== id || data.revision !== revision) throw Error('Unexpected part identity for ' + id)
  const {name, category, sizeMm, spec} = data
  items.push({id, name, category, revision, sizeMm, spec, ...(data.cad?.provider==='step'?{model:data.cad.url}:{})})
}
writeFileSync('parts/index.json', JSON.stringify({schema:1, items}, null, 2) + '\n')
