import type {Item,Sticker,Stroke} from '../sharing/scene.ts'
import {names} from '../sharing/scene.ts'
import {paint} from './paint.ts'

let timeout:number
export function toast(text:string){
  const el=document.querySelector('#status')!
  el.textContent=text
  clearTimeout(timeout)
  timeout=window.setTimeout(()=>el.textContent='',3400)
}
export function sheet(title:string,body:string){
  const dlg=document.createElement('dialog')
  dlg.setAttribute('aria-label',title)
  dlg.innerHTML='<header><h2>'+title+'</h2><button class="x" aria-label="닫기">×</button></header>'+body
  dlg.querySelector<HTMLButtonElement>('.x')!.onclick=()=>dlg.close()
  dlg.onclose=()=>dlg.remove()
  // A tap that opens the dialog on pointerup can still send a click to its backdrop.
  const onBackdrop=(e:MouseEvent)=>{
    if(e.target!==dlg)return false
    const {top,bottom,left,right}=dlg.getBoundingClientRect()
    return e.clientY<top || e.clientY>bottom || e.clientX<left || e.clientX>right
  }
  let startedOutside=false
  dlg.onpointerdown=e=>{startedOutside=e.isPrimary && e.button===0 && onBackdrop(e)}
  dlg.onpointercancel=()=>{startedOutside=false}
  dlg.onclick=e=>{
    if(startedOutside && onBackdrop(e))dlg.close()
    startedOutside=false
  }
  document.body.append(dlg)
  dlg.showModal()
  return dlg
}

function stickerTool(root:HTMLElement,draft:Item) {
  const s:Sticker=draft.sticker??{position:[draft.kind==='candy'?.33:.5,.5],rotation:0,scale:draft.kind==='candy'?.32:.61,strokes:[]}
  const lines=s.strokes
  const redo:Stroke[]=[]
  root.innerHTML=`
    <details><summary>직접 그린 스티커</summary>
      <div class="row pens">
        <input type="color" aria-label="펜 색상" value="#ffe7a2">
        <input type="range" aria-label="펜 굵기" min="2" max="36" value="10">
        <button id="erase" aria-pressed="false">지우개</button>
      </div>
      <canvas width="384" height="384" aria-label="투명 스티커 그리기"></canvas>
      <div class="row">
        <button id="undo">실행 취소</button><button id="redo">다시 실행</button><button id="clear">전체 지우기</button>
      </div>
      <small></small>
      <details><summary>스티커 위치와 크기</summary>
      ${['가로 위치','세로 위치','크기','회전'].map((name,i)=>'<label>'+name+'<input type="range" min="'+[0,0,.15,-3.14159][i]+'" max="'+[1,1,1.25,3.14159][i]+'" value="'+[...s.position,s.scale,s.rotation][i]+'" step=".01"></label>').join('')}
      </details>
    </details>`
  const c=root.querySelector('canvas')!
  const btn=(id:string)=>root.querySelector<HTMLButtonElement>('#'+id)!
  const [pen,thickness,...range]=root.querySelectorAll('input')
  range.forEach((input,i)=>input.oninput=()=>{
    if(i<2)s.position[i]=+input.value
    if(i===2)s.scale=+input.value
    if(i===3)s.rotation=+input.value
  })
  let erasing=false
  let drawing:number|undefined
  let count=0
  const refresh=()=>{
    count=lines.reduce((n,l)=>n+l.points.length,0)
    if(lines.length)draft.sticker=s
    else delete draft.sticker
    btn('undo').disabled=!lines.length
    btn('redo').disabled=!redo.length
    root.querySelector('small')!.textContent=lines.length+' / 64획 · '+count+' / 1400점'+(count>=1400 || lines.length>=64?' · 그리기 한도에 도달했어요.':'')
    paint(c,lines)
  }
  btn('erase').onclick=()=>btn('erase').setAttribute('aria-pressed',String(erasing=!erasing))
  btn('undo').onclick=()=>{if(lines.length)redo.push(lines.pop()!);refresh()}
  btn('redo').onclick=()=>{if(redo.length)lines.push(redo.pop()!);refresh()}
  btn('clear').onclick=()=>{lines.length=redo.length=0;refresh()}
  const point=(e:PointerEvent)=>{
    if(e.pointerId!==drawing || count>=1400)return
    const b=c.getBoundingClientRect()
    const q=(n:number)=>Math.round(255*Math.max(0,Math.min(1,n)))
    const x=q((e.clientX-b.left)/b.width),y=q((e.clientY-b.top)/b.height)
    const pts=lines.at(-1)!.points,last=pts.at(-1)
    if(last && Math.hypot(x-last[0],y-last[1])<3)return
    pts.push([x,y]);refresh()
  }
  c.onpointerdown=e=>{
    if(!e.isPrimary || e.button!==0 || count>=1400 || lines.length>=64)return
    drawing=e.pointerId
    c.setPointerCapture(drawing)
    redo.length=0
    lines.push({mode:erasing?'erase':'draw',color:pen.value,width:+thickness.value,points:[]})
    point(e)
  }
  c.onpointermove=point
  c.onpointerup=e=>{point(e);if(drawing===e.pointerId)drawing=undefined}
  c.onlostpointercapture=c.onpointercancel=()=>drawing=undefined
  refresh()
}
export function decorate(item:Item,save:()=>void) {
  const draft=structuredClone(item)
  const dlg=sheet(names[item.kind]+' 꾸미기','<div class="fields"></div><div class="stickers"></div><button class="primary save">적용하기</button>')
  const fields=dlg.querySelector('.fields')!
  const input=(title:string,value:string,max:number,set:(v:string)=>void)=>{
    const label=document.createElement('label')
    label.textContent=title
    const el=document.createElement(max>30?'textarea':'input')
    el.maxLength=max;el.value=value;el.setAttribute('aria-label',title)
    const count=document.createElement('small')
    el.oninput=()=>{set(el.value);count.textContent=(max-el.value.length)+' / '+max+'자 남음'}
    el.dispatchEvent(new Event('input'))
    label.append(el,count);fields.append(label)
  }
  if(draft.letter){
    const l=draft.letter
    input('받는 사람',l.to,30,v=>l.to=v)
    input('보내는 사람',l.from,30,v=>l.from=v)
    input('편지 내용',l.body,500,v=>l.body=v)
  }else{
    fields.innerHTML='<label class="color">장식 색상 <input type="color" value="'+draft.color+'"></label>'
    fields.querySelector('input')!.oninput=e=>draft.color=(e.target as HTMLInputElement).value
    if(draft.gift)input('선물 메시지',draft.gift.message,150,v=>draft.gift!.message=v)
    stickerTool(dlg.querySelector('.stickers')!,draft)
  }
  dlg.querySelector<HTMLButtonElement>('.save')!.onclick=()=>{
    delete item.sticker
    Object.assign(item,draft)
    save()
    dlg.close()
  }
}
