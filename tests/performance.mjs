import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:3})
 await p.goto('http://127.0.0.1:5173')
 await p.waitForSelector('h1')
 const rate=Number(process.env.CPU_RATE||1)
 if(rate>1){
   const cdp=await p.context().newCDPSession(p)
   await cdp.send('Emulation.setCPUThrottlingRate',{rate})
 }
 const result=await p.evaluate(async()=>{
   const canvas=document.querySelector('canvas')
   const gl=canvas.getContext('webgl2')
   const renderer=gl.getExtension('WEBGL_debug_renderer_info')
   const frame=()=>new Promise(r=>requestAnimationFrame(r))
   const send=(type,x,y)=>canvas.dispatchEvent(new PointerEvent(type,{isPrimary:true,pointerType:'touch',pointerId:1,clientX:x,clientY:y}))
   // Synthetic events have no native active pointer.
   canvas.setPointerCapture=()=>{}
   const width=canvas.width
   const intervals=[],cpu=[]
   send('pointerdown',195,250)
   let t=await frame()
   for(let i=1;i<141;i++){
     const next=await frame()
     if(i>20)intervals.push(next-t)
     t=next
     const start=performance.now()
     send('pointermove',195+135*Math.sin(i*.13),390-140*Math.cos(i*.08))
     if(i>20)cpu.push(performance.now()-start)
   }
   send('pointerup',130,450)
   cpu.sort((a,b)=>a-b);intervals.sort((a,b)=>a-b)
   return {renderer:renderer?gl.getParameter(renderer.UNMASKED_RENDERER_WEBGL):'unknown',width,finalWidth:canvas.width,
    fps:120000/intervals.reduce((a,b)=>a+b,0),frameP95:intervals[114],pointerP95:cpu[114],touched:!!document.querySelector('.hint.fade')}
 })
 console.log({rate,...result})
 assert.ok(result.touched && result.width<=585)
}finally{await browser.close()}
