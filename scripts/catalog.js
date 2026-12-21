import {readdirSync,readFileSync,writeFileSync} from 'node:fs'
const items=[]
for(const file of readdirSync('devices').sort()){
  if(!file.endsWith('.json'))continue
  const {id,name,w,d,t,sha256,revision}=JSON.parse(readFileSync('devices/'+file))
  if(file!==id+'.json')throw Error('Device ID does not match filename')
  items.push({id,name,w,d,t,sha256,revision})
}
writeFileSync('catalog.json',JSON.stringify({schema:1,items},null,2)+'\n')
