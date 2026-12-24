import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
mkdirSync('.test-output',{recursive:true})
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',args:['--enable-unsafe-swiftshader']})
const url=process.env.TEST_URL||'http://127.0.0.1:5173'
const errors=[]
try{
 const page=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:390,height:844}})
 page.on('pageerror',e=>{errors.push(e.message);console.log(e.message)})
 page.on('console',m=>{if(m.type()==='error'){console.error(m.text());errors.push(m.text())}})
 const snap=async name=>{
   await page.waitForTimeout(380)
   await page.screenshot({path:'.test-output/'+name+'.png'})
 }
 await page.goto(url)
 await page.waitForSelector('h1',{timeout:8000})
 await snap('home')
 const client=await page.context().newCDPSession(page)
 async function swipe(x,y,x1,y1){
   const send=(type,x,y)=>client.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]})
   await send('touchStart',x,y)
   await send('touchMove',x1,y1)
   await send('touchEnd')
 }
 for(let i=0;i<3;i++) await swipe(20,305,320,100)
 await swipe(46,600,342,675)
 await snap('swipe')
 assert.ok(await page.locator('.hint').evaluate(el=>el.classList.contains('fade')))
 assert.equal(await page.evaluate(()=>window.scrollY),0)
 await page.setViewportSize({width:844,height:390})
 await snap('landscape')
 await page.setViewportSize({width:1280,height:800})
 await page.reload()
 await snap('wide')
 await page.mouse.move(50,460)
 await page.mouse.down()
 await page.mouse.move(1100,590,{steps:7})
 await page.mouse.up()
 await snap('mouse')
 assert.deepEqual(errors,[])
 console.log('Browser checks passed')
}finally{await browser.close()}
