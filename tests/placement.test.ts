import assert from 'node:assert/strict'
import {test} from 'node:test'
import {placement} from '../src/editor/placement.ts'
import type {World} from '../src/core/World.ts'
import type {Item} from '../src/sharing/scene.ts'

for(const released of [1,2]){
  test('lifting finger '+released+' preserves center and lets the other finger drag',()=>{
    const item:Item={id:'a',kind:'star',position:[.5,.5],rotation:3,scale:1,color:'#ffffff'}
    const world={
      width:10,canvas:{clientWidth:400,setPointerCapture(){}},
      point:(e:PointerEvent)=>({x:e.clientX/40,z:e.clientY/40})
    } as unknown as World
    let center=[0,0],finishes=0
    const input=placement(world,{
      hit:()=>undefined,selected:()=>item,select:()=>{},onPinch:()=>{},
      place:(o,x,z)=>{center=[x,z];o.position=[.5+x/9,.5+z/16]},
      finish:()=>{finishes++}
    })
    const event=(id:number,x:number,y:number)=>({
      pointerId:id,clientX:x,clientY:y,pointerType:'touch',isPrimary:id===1
    } as PointerEvent)
    input.down(event(1,-50,0))
    input.down(event(2,50,0))
    input.move(event(2,30,-60))
    assert.ok(Math.abs(item.rotation-(3+Math.atan2(60,80)-2*Math.PI))<1e-8)
    input.up(released===1?event(1,-50,0):event(2,30,-60))
    input.cancel(released) // lostpointercapture follows pointerup
    assert.deepEqual(center,[0,0])
    const remaining=released===1?event(2,70,-40):event(1,-10,20)
    input.move(remaining)
    input.up(remaining)
    assert.deepEqual(center,[1,.5])
    assert.equal(finishes,1)
  })
}
