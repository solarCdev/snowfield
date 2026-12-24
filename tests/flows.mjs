import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { decode } from '../src/sharing/scene.ts'
import { preview } from 'vite'
const live=process.argv.includes('--live')
const server=live && !process.env.TEST_URL ? await preview({configLoader:'runner',preview:{host:'127.0.0.1',port:4191}}) : null
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
const url=process.env.TEST_URL||server?.resolvedUrls.local[0].replace(/\/$/,'')||'http://127.0.0.1:5173'
const errors=[]
mkdirSync('.test-output',{recursive:true})
const options={isMobile:true,hasTouch:true,viewport:{width:390,height:844}}
async function open(path){
 const p=await browser.newPage(options)
 p.setDefaultTimeout(live?14000:6500)
 if(live)await p.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>window.copied=value}}))
 p.on('requestfailed',request=>console.log(new URL(request.url()).pathname,request.failure()?.errorText))
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 p.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text())}})
 await p.goto(path)
 return p
}
const click=(p,text)=>p.getByText(text,{exact:true}).first().click()
const btn=(p,name)=>p.getByRole('button',{name,exact:true}).click()
const snap=async(p,name)=>{
 await p.waitForTimeout(240)
 await p.screenshot({path:'.test-output/'+name+'.png'})
}
const message='행복한 크리스마스! 🎄\n<b>꽃</b> & 연말 인사'
let page
try{
 page=await open(url)
 const p=page
 await click(p,'나의 눈밭 만들기')
 await snap(p,'editor')
 for(const name of ['편지','선물 상자','별 장식','사탕지팡이','유리볼']){
   await btn(p,'추가')
   await p.locator('.choice').filter({hasText:name}).click()
   if(name==='편지'){
     await p.getByLabel('받는 사람',{exact:true}).fill('테스트')
     await p.getByLabel('보내는 사람',{exact:true}).fill('자동 검사')
     await p.getByLabel('편지 내용',{exact:true}).fill(message)
     await btn(p,'적용하기')
   }
   if(name==='선물 상자'){
     await p.getByLabel('선물 메시지',{exact:true}).fill('메리 크리스마스 ✨')
     await btn(p,'적용하기')
   }
 }
 await btn(p,'회전')
 await p.locator('.adjust input').fill('0.64')
 await btn(p,'크기')
 await p.locator('.adjust input').fill('1.15')
 await btn(p,'꾸미기')
 await click(p,'직접 그린 스티커')
 const c=p.locator('dialog canvas')
 const box=await c.boundingBox()
 const stroke=async()=>{
   await p.mouse.move(box.x+24,box.y+45)
   await p.mouse.down()
   await p.mouse.move(box.x+box.width*.45,box.y+box.height-50,{steps:6})
   await p.mouse.move(box.x+box.width-25,box.y+30,{steps:8})
   await p.mouse.up()
 }
 await stroke()
 await btn(p,'지우개')
 await stroke()
 await btn(p,'실행 취소')
 await btn(p,'다시 실행')
 await btn(p,'실행 취소')
 await snap(p,'sticker')
 await btn(p,'적용하기')
 await snap(p,'arranged')
 await btn(p,'완료')
 await p.waitForTimeout(950)
 await snap(p,'falling')
 let short
 if(live){
   let saves=0
   p.on('request',r=>{if(r.url().endsWith('/rpc/snow_save_v1'))saves++})
   await btn(p,'저장하고 짧은 링크 복사')
   await btn(p,'짧은 링크 다시 복사')
   short=await p.evaluate(()=>window.copied)
   assert.equal(new URL(short).origin,url)
   assert.match(new URL(short).pathname,/^\/s\/[a-f0-9]{32}$/)
   console.log('Test link',short,'characters',short.length)
   assert.equal(saves,1)
 }
 await btn(p,'미리보기')
 await snap(p,'preview')
 const link=p.url()
 const data=decode(new URL(link).hash)
 assert.equal(data.objects.length,5)
 assert.equal(data.objects[4].sticker.strokes.length,1)
 assert.equal(data.objects[0].letter.body,message)
 console.log('link length',link.length)
 await btn(p,'편집으로 돌아가기')
 await snap(p,'return')
 await btn(p,'완료')
 await btn(p,'다시 편집')
 await btn(p,'추가')
 await p.locator('.choice').filter({hasText:'별 장식'}).click()
 await btn(p,'삭제')
 const q=page=await open(short||link)
 await q.waitForSelector('.greeting')
 if(live){
   const read=q.waitForResponse(r=>r.url().endsWith('/rpc/snow_read_v1'))
   await q.reload()
   assert.equal(await (await read).json(),new URL(link).hash.slice(6))
   await q.waitForSelector('.greeting')
 }
 await q.touchscreen.tap(195,422)
 assert.equal(await q.locator('dialog').count(),0)
 const session=await q.context().newCDPSession(q)
 async function reveal(o,key){
   const scale=Math.min(390/9,844/16)/1.23
   const x=195+9*scale*(o.position[0]-.5),y=422+16*scale*(o.position[1]-.5)
   for(let n=0;n<5;n++) {
     for(const [type,px] of [['touchStart',Math.max(2,x-110)],['touchMove',Math.min(388,x+110)],['touchEnd',0]]) {
       await session.send('Input.dispatchTouchEvent',{type,touchPoints:px?[{x:px,y}]:[]})
     }
   }
   await snap(q,key+'-exposed')
   assert.equal(await q.locator('dialog').count(),0)
   await q.touchscreen.tap(x,y)
   // Some mobile browsers retarget the opening tap's trailing click to the new backdrop.
   await q.evaluate(({x,y})=>{
     const dialog=document.querySelector('dialog[open]')
     if(!dialog)throw new Error('Viewer closed during the opening tap')
     dialog.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:x,clientY:y,detail:1}))
   },{x,y})
   assert.equal(await q.locator('dialog[open]').count(),1,key+' should stay open after the opening click')
   await q.waitForTimeout(1000)
   await snap(q,key)
   await q.waitForSelector('dialog')
   if(o.letter)assert.equal(await q.locator('dialog p').textContent(),message)
   if(o.gift)assert.equal(await q.locator('dialog p').textContent(),o.gift.message)
   if(o.gift)await q.touchscreen.tap(12,720)
   else await q.getByRole('button',{name:'닫기',exact:true}).tap()
   await q.waitForSelector('dialog',{state:'detached'})
 }
 await reveal(data.objects[0],'letter')
 await reveal(data.objects[1],'gift')
 await reveal(data.objects[4],'bauble')
 await click(q,'나의 눈밭 만들기')
 await q.waitForSelector('.empty')
 await q.goto(url+'/receive#data=oops')
 await q.waitForSelector('.notice')
 assert.deepEqual(errors,[])
 console.log('Create, preview, receive and invalid links passed')
} catch(e) {
 if(page)await snap(page,'failed')
 throw e
}finally{await browser.close();await server?.close()}
