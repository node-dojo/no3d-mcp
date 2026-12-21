import dimensions from './hardware.json' with {type:'json'}

export function hardware(id) {
  const hit=/^din-(912|933|934|125a)-m(2-5|[2-6])(?:x(\d+(?:-\d+)?))?$/.exec(id)
  if (!hit) return
  const [_,type,thread,span]=hit
  const row=dimensions.table.find(([name])=>name==='M'+thread.replace('-','.'))
  if (!row) return
  const [name,d,pitch,cap,hex,af,nut,od,bore,thickness]=row
  const length=Number(span?.replace('-','.'))
  const bolt=type==='912'||type==='933'
  if (bolt ? !(length>0) : !!span) return
  const std='DIN '+(type==='125a'?'125 A':type)
  const head=type==='912'?d:hex
  const width=type==='912'?cap:type==='125a'?od:af*2/Math.sqrt(3)
  const h=bolt?length+head:type==='934'?nut:thickness
  const kind=bolt?'screw':type==='934'?'nut':'washer'
  const description={'912':'socket head screw','933':'hex bolt','934':'hex nut','125a':'washer'}[type]
  return {id,name:name+(bolt?' × '+length:'')+' '+description+' · '+std,category:'hardware',revision:1,
    sizeMm:[width,width,h],shape:kind,source:dimensions.sources[std],
    spec:{diameterMm:kind==='washer'?bore:d,...(kind==='washer'?{}:{pitchMm:pitch}),
      ...(bolt?{lengthMm:length,headHeightMm:head}:{}),...(['933','934'].includes(type)?{acrossFlatsMm:af}:{})}}
}
export const standards=dimensions.table.flatMap(([name])=>{
  const size=name.toLowerCase().replace('.','-')
  return ['din-934-'+size,'din-125a-'+size,...[6,8,10,12,16,20,25,30].flatMap(length=>
    ['din-912-'+size+'x'+length,'din-933-'+size+'x'+length])]
}).map(hardware)
