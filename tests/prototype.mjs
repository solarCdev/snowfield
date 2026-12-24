import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
mkdirSync('.test-output',{recursive:true})
const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try {
 const p=await b.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true})
 await p.goto('http://127.0.0.1:5173')
 await p.waitForSelector('h1')
 await p.evaluate(async()=>{
  const {World}=await import('/src/core/World.ts')
  const {ball,ruby}=await import('/src/objects/ornaments.ts')
  document.querySelector('main').replaceChildren()
  const canvas=document.querySelector('canvas')
  const fresh=canvas.cloneNode()
  canvas.replaceWith(fresh)
  const w=new World(fresh)
  w.reset(119,'explore')
  w.items.add(ball(ruby))
  window.probe=w
 })
 const session=await p.context().newCDPSession(p)
 const counts=[]
 for(let n=0;n<=3;n++){
  if(n){
   for(const [type,x] of [['touchStart',23],['touchMove',372],['touchEnd',0]]) {
     await session.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x,y:422}]:[]})
   }
  }
  await p.waitForTimeout(420)
  const count=await p.evaluate(()=>{
   const c=document.createElement('canvas')
   c.width=c.height=80
   const ctx=c.getContext('2d')
   window.probe.render(performance.now())
   const src=document.querySelector('canvas')
   ctx.drawImage(src,src.width/2-40,src.height/2-40,80,80,0,0,80,80)
   const pixels=ctx.getImageData(0,0,80,80).data
   let red=0
   for(let i=0;i<pixels.length;i+=4) if(pixels[i]>pixels[i+1]*1.8 && pixels[i]>95)red++
   return red
  })
  counts.push(count)
  await p.screenshot({path:'.test-output/ball'+n+'.png',clip:{x:95,y:322,width:200,height:200}})
 }
 console.log('red pixels by pass',counts)
 assert.equal(counts[0],0)
 assert.ok(counts[1]>0 && counts[1]<counts[2] && counts[2]>1500)
}finally{await b.close()}
