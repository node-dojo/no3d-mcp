// Refresh the discovery list without adding anything to the published library.
import {writeFileSync} from 'node:fs'
const repo = 'adafruit/Adafruit_CAD_Parts'
const r=await fetch('https://api.github.com/repos/'+repo+'/git/trees/main?recursive=1')
if(!r.ok) throw Error('Could not load Adafruit CAD tree: '+r.status)
const {tree,sha,truncated}=await r.json()
if(truncated) throw Error('Incomplete upstream index')
const candidates=[]
for(const {path} of tree){
  const match=path.match(/^(\d+) ([^/]+)\/[^/]+\.ste?p$/i)
  if(!match) continue
  const [,pid,display]=match
  if(!/feather|qt[ -]?py|trinket|metro|itsybitsy|huzzah|esp32|rp2040/i.test(display)) continue
  if(/wing|adapter|proto|shield|case|tripler|doubler|lipo|kit|macropad/i.test(display)) continue
  const name='Adafruit '+display.replace(/^adafruit /i,'').replace(/QTPy/ig,'QT Py')
  const id='adafruit-'+pid
  if(!candidates.some(t=>t.id===id))candidates.push({id,name,path})
}
writeFileSync('sources.json',JSON.stringify({repo,sha,candidates},null,2)+'\n')
console.log(candidates.length+' CAD sources at '+sha)
