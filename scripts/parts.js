// Re-index the full STEP collection at the same upstream revision as the PCBs.
import {writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import manifest from '../sources.json' with {type:'json'}
const r=await fetch('https://api.github.com/repos/'+manifest.repo+'/git/trees/'+manifest.sha+'?recursive=1')
if(!r.ok)throw Error('CAD tree returned '+r.status)
const {tree,truncated}=await r.json()
if(truncated)throw Error('The upstream tree was incomplete')
const files=tree.filter(t=>/\.ste?p$/i.test(t.path))
const parts=files.map(({path})=>{
  const product=path.match(/^\d+/)?.[0]
  const variant=files.filter(t=>t.path.match(/^\d+/)?.[0]===product).length>1
  const suffix=variant||!product?'-'+createHash('sha256').update(path).digest('hex').slice(0,8):''
  const id='adafruit-'+(product||'other')+suffix
  const label=(variant?path.split('/').at(-1).replace(/\.ste?p$/i,''):path.split('/')[0]).replace(/^\d+[ _-]*/,'').replace(/^adafruit /i,'').replaceAll('_',' ')
  const category=[
    ['speaker',/speaker|buzzer/i],['battery',/battery|lipo|mah/i],['display',/tft|oled|display|lcd|eink/i],
    ['control',/encoder|switch|button|potentiometer|joystick/i],['connector',/usb|jack|plug|connector|cable/i],
    ['sensor',/sensor|accelerometer|gyro|therm/i],['motor',/motor|servo/i],['hardware',/screw|washer|insert|stand.?off/i],
  ].find(([,pattern])=>pattern.test(label))?.[0]??'component'
  return {id,name:'Adafruit '+label,category,path}
})
writeFileSync('part-sources.json',JSON.stringify(parts,null,2)+'\n')
console.log(parts.length+' indexed parts')
