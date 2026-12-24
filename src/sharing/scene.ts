import {zlibSync,unzlibSync} from 'fflate'

export const kinds=['star','bauble','candy','gift','letter'] as const
export type Kind=typeof kinds[number]
export type Stroke={mode:'draw'|'erase',color:string,width:number,points:[number,number][]}
export type Sticker={strokes:Stroke[],position:[number,number],rotation:number,scale:number}
export type Item={id:string,kind:Kind,position:[number,number],rotation:number,scale:number,color:string,sticker?:Sticker,
 letter?:{to:string,from:string,body:string},gift?:{message:string}}
export type SceneData={version:1,seed:number,objects:Item[]}
export const names={star:'별 장식',bauble:'유리볼',candy:'사탕지팡이',gift:'선물 상자',letter:'편지'}
export const LIMIT=5500
export const MIN_SCALE=.65, MAX_SCALE=1.22
const MAX_RAW=64000
export const radius=(o:Item)=>({star:.89,bauble:.95,candy:.97,gift:.9,letter:.94}[o.kind])*o.scale
export const coord=(o:Item)=>({x:(o.position[0]-.5)*9,z:(o.position[1]-.5)*16})
export const invalid='유효하지 않거나 지원하지 않는 편지 링크예요.'
export const overflow='링크가 너무 길어요. 스티커 선이나 글, 장식 수를 줄여 주세요.'

function check(ok:unknown,msg=invalid):asserts ok {if(!ok)throw new Error(msg)}
function object(v:unknown,keys:string){
  check(v && typeof v==='object' && !Array.isArray(v) && Object.keys(v).every(k=>keys.split(' ').includes(k)))
}
function range(n:number,min:number,max:number){check(Number.isFinite(n) && n>=min && n<=max)}
function pair(p:number[],max=1){
  check(Array.isArray(p) && p.length===2)
  for(const v of p)range(v,0,max)
}
function color(c:string){check(typeof c==='string' && /^#[0-9a-fA-F]{6}$/.test(c))}
function str(s:string,n:number){check(typeof s==='string' && s.length<=n)}
export function validate(data:SceneData){
  object(data,'version seed objects')
  check(data.version===1 && Number.isInteger(data.seed))
  range(data.seed,0,4294967295)
  check(Array.isArray(data.objects) && data.objects.length>0 && data.objects.length<=12,'물건을 1개에서 12개까지 놓아 주세요.')
  const ids=new Set()
  let letters=0
  for(const item of data.objects){
    object(item,'kind position rotation scale color id sticker letter gift')
    check(kinds.includes(item.kind))
    str(item.id,32)
    check(/^[a-zA-Z0-9_-]+$/.test(item.id) && !ids.has(item.id))
    ids.add(item.id)
    color(item.color); pair(item.position)
    range(item.scale,MIN_SCALE,MAX_SCALE);range(item.rotation,-Math.PI,Math.PI)
    const {x,z}=coord(item)
    check(Math.abs(x)+radius(item)<=4.50001 && Math.abs(z)+radius(item)<=8.00001)
    if(item.kind==='letter'){
      const l=item.letter
      check(l && ++letters<=3)
      object(l,'to from body')
      str(l.to,30);str(l.from,30);str(l.body,500)
      check(l.body.trim(),'편지 내용을 작성해 주세요.')
    } else check(item.letter===undefined)
    if(item.kind==='gift'){
      check(item.gift)
      object(item.gift,'message')
      str(item.gift.message,150)
      check(item.gift.message.trim(),'선물 메시지를 작성해 주세요.')
    } else check(item.gift===undefined)
    const s=item.sticker
    if(s!==undefined){
      check(item.kind!=='letter')
      object(s,'position rotation scale strokes')
      pair(s.position);range(s.rotation,-Math.PI,Math.PI);range(s.scale,.15,1.25)
      check(Array.isArray(s.strokes) && s.strokes.length<=64)
      let count=0
      for(const line of s.strokes){
        object(line,'mode color width points')
        check(line.mode==='draw' || line.mode==='erase')
        color(line.color);range(line.width,1,40)
        check(Array.isArray(line.points) && line.points.length>0 && (count+=line.points.length)<=1400)
        for(const p of line.points){pair(p,255);check(p.every(Number.isInteger))}
      }
    }
  }
}
export function encode(data:SceneData,base:string){
  validate(data)
  const raw=new TextEncoder().encode(JSON.stringify(data))
  check(raw.length<=MAX_RAW,overflow)
  const packed=zlibSync(raw,{level:8})
  const url=base+'/receive#data='+btoa(String.fromCharCode(...packed)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
  check(url.length<=LIMIT,overflow)
  return url
}
export function decode(fragment:string):SceneData{
  check(fragment.length<=LIMIT && /^#data=[\w-]+$/.test(fragment))
  const binary=atob(fragment.slice(6).replaceAll('-','+').replaceAll('_','/'))
  const packed=Uint8Array.from(binary,c=>c.charCodeAt(0))
  const raw=unzlibSync(packed,{out:new Uint8Array(MAX_RAW+1)})
  check(raw.length<=MAX_RAW)
  // Check the zlib trailer as well as the JSON to detect truncated links.
  let a=1,b=0
  for(const c of raw){a=(a+c)%65521;b=(b+a)%65521}
  check(new DataView(packed.buffer).getUint32(packed.length-4)===b*65536+a)
  const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw))
  validate(data)
  return data
}
