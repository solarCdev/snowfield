import { preview } from 'vite'
import { chromium } from 'playwright-core'
import { decode } from '../src/sharing/scene.ts'
import assert from 'node:assert/strict'

const server=await preview({configLoader:'runner',preview:{host:'127.0.0.1',port:4189}})
const origin=server.resolvedUrls.local[0]
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:375,height:730},reducedMotion:'reduce'})
  page.setDefaultTimeout(6000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(origin+'create')
  await page.getByText('추가',{exact:true}).click()
  await page.locator('.choice').filter({hasText:'유리볼'}).click()
  await page.mouse.move(187,365)
  await page.mouse.down()
  await page.mouse.move(123,200,{steps:12})
  await page.mouse.up()
  await page.setViewportSize({width:844,height:390})
  await page.waitForTimeout(180)
  await page.getByText('완료',{exact:true}).click()
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:undefined}))
  const localCopy=page.getByRole('button',{name:/^(저장 없이 긴 )?링크 복사$/})
  await localCopy.click()
  const link=await page.locator('dialog input').inputValue()
  const [x,z]=decode(new URL(link).hash).objects[0].position
  assert.ok(x<.4 && z<.4)
  await page.keyboard.press('Escape')
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{
    value:{writeText:async value=>{window.copied=value}}
  }))
  await localCopy.click()
  assert.equal(await page.evaluate(()=>window.copied),link)
  const reader=await browser.newPage({viewport:{width:1280,height:760}})
  reader.setDefaultTimeout(7000)
  reader.on('pageerror',e=>errors.push(e.message))
  await reader.goto(link)
  await reader.waitForSelector('.greeting')
  await reader.reload()
  await reader.waitForSelector('.greeting')
  assert.equal(reader.url(),link)
  await reader.evaluate(()=>{
    window.ext=document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context')
    window.ext.loseContext()
  })
  await reader.waitForSelector('#status:not(:empty)')
  await reader.evaluate(()=>window.ext.restoreContext())
  await reader.waitForFunction(()=>!document.getElementById('status').textContent)
  await reader.mouse.move(410,240)
  await reader.mouse.down()
  await reader.mouse.move(760,310,{steps:5})
  await reader.mouse.up()
  await reader.waitForSelector('.hint.fade',{state:'attached'})
  const fallback=await browser.newPage()
  await fallback.addInitScript(()=>HTMLCanvasElement.prototype.getContext=()=>null)
  await fallback.goto(origin)
  await fallback.getByText(/WebGL 2/).waitFor({timeout:4000})
  assert.deepEqual(errors,[])
  console.log('Static routes, movement, rotation, reduced motion, copy, fallback and context recovery passed')
}finally{
  await browser.close()
  await server.close()
}
