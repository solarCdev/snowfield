import type {World} from '../core/World.ts'
import {coord,MAX_SCALE,MIN_SCALE,type Item} from '../sharing/scene.ts'

type Contact={id:number,touch:boolean,x:number,z:number}
type Controls={
  hit:(x:number,z:number)=>Item|undefined
  selected:()=>Item|undefined
  select:(item?:Item)=>void
  onPinch:()=>void
  place:(item:Item,x:number,z:number)=>void
  finish:(item:Item)=>void
}

export function placement(w:World,ui:Controls):NonNullable<World['editInput']>{
  let first:Contact|undefined, second:Contact|undefined, item:Item|undefined
  let anchor={x:0,z:0}
  let center={x:0,z:0}
  let initial:{angle:number,distance:number,rotation:number,scale:number}|undefined
  let moved=false
  const pixels=(n:number)=>n*w.width/w.canvas.clientWidth
  const contact=(e:PointerEvent):Contact=>({
    id:e.pointerId,touch:e.pointerType==='touch',...w.point(e)
  })
  function cancel(id?:number){
    if(id!==undefined && id!==first?.id && id!==second?.id)return
    first=second=item=initial=undefined
    moved=false
  }
  function startDrag(p:Contact){
    anchor={x:p.x,z:p.z}
    if(item)center=coord(item)
    moved=false
  }
  function transform(){
    if(!first || !second || !item)return
    const dx=second.x-first.x,dz=second.z-first.z
    const distance=Math.hypot(dx,dz)
    // Rebase when fingers meet so a tiny movement cannot flip the ornament.
    if(distance<pixels(12)){initial=undefined;return}
    const angle=Math.atan2(dz,dx)
    if(!initial){
      initial={angle,distance,scale:item.scale,rotation:item.rotation}
      center=coord(item)
      ui.onPinch()
      return
    }
    item.scale=Math.min(MAX_SCALE,Math.max(MIN_SCALE,initial.scale*distance/initial.distance))
    // Screen Y grows downwards. Positive rotation around world Y turns left.
    const rotation=initial.rotation+initial.angle-angle
    item.rotation=Math.atan2(Math.sin(rotation),Math.cos(rotation))
    ui.place(item,center.x,center.z)
  }
  function down(e:PointerEvent){
    if(second || (first && (!first.touch || e.pointerType!=='touch')))return
    if(!first && !e.isPrimary)return
    const p=contact(e)
    w.canvas.setPointerCapture(p.id)
    if(!first){
      first=p
      item=ui.hit(p.x,p.z)
      // Delay clearing the selection on blank ground until a possible second touch.
      if(item)ui.select(item)
      startDrag(p)
    }else{
      second=p
      item??=ui.hit((first.x+p.x)/2,(first.z+p.z)/2)??ui.selected()??ui.hit(p.x,p.z)
      if(item)ui.select(item)
      transform()
    }
  }
  function move(e:PointerEvent){
    if(!first || (e.pointerId!==first.id && e.pointerId!==second?.id))return
    const p=contact(e)
    if(first.id===p.id)first=p
    else second=p
    if(second)return transform()
    if(!item)return
    const dx=p.x-anchor.x,dz=p.z-anchor.z
    if(!moved && Math.hypot(dx,dz)<pixels(5))return
    moved=true
    ui.place(item,center.x+dx,center.z+dz)
  }
  function up(e:PointerEvent){
    if(!first || (e.pointerId!==first.id && e.pointerId!==second?.id))return
    move(e)
    if(second){
      // Continue from the remaining finger, whichever one was released first.
      if(first.id===e.pointerId)first=second
      second=initial=undefined
      startDrag(first)
      return
    }
    if(item)ui.finish(item)
    else ui.select()
    cancel()
  }
  return {down,move,up,cancel}
}
