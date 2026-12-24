import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { decode } from '../src/sharing/scene.ts'

const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({
    isMobile:true,hasTouch:true,reducedMotion:'reduce',viewport:{width:390,height:844}
  })
  page.setDefaultTimeout(5000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto((process.env.TEST_URL||'http://127.0.0.1:5173')+'/create')
  const tap=name=>page.getByRole('button',{name,exact:true}).tap()
  await tap('추가')
  await page.locator('.choice').filter({hasText:'별 장식'}).tap()
  await tap('크기')
  const session=await page.context().newCDPSession(page)
  const gesture=(type,points)=>session.send('Input.dispatchTouchEvent',{
    type,touchPoints:points.map(([x,y],id)=>({x,y,id:id+1}))
  })
  const slider=async()=>Number(await page.locator('.adjust input').inputValue())
  const start=[[135,422],[255,422]]
  const pinch=async points=>{
    await gesture('touchStart',start)
    await gesture('touchMove',points)
    await gesture('touchEnd',[])
  }
  await pinch([[95,422],[295,422]])
  assert.equal(await slider(),1.22)
  await pinch([[165,422],[225,422]])
  assert.equal(await slider(),.65)
  await gesture('touchStart',start)
  await gesture('touchCancel',[])
  await tap('회전')
  // Both fingers begin outside the small star. Rotate clockwise and enlarge by 1.5.
  await pinch([[195,332],[195,512]])
  assert.ok(Math.abs(await slider()+Math.PI/2)<.011)
  await tap('크기')
  assert.ok(Math.abs(await slider()-.975)<.006)
  assert.equal(await page.evaluate(()=>window.visualViewport.scale),1)
  await tap('완료')
  await tap('미리보기')
  const [item]=decode(new URL(page.url()).hash).objects
  assert.ok(Math.abs(item.scale-.975)<.001)
  assert.ok(Math.abs(item.rotation+Math.PI/2)<.001)
  assert.deepEqual(item.position,[.5,.5])
  assert.deepEqual(errors,[])
  console.log('Pinch, twist, scale bounds, cancellation, sliders and shared transforms passed')
}finally{await browser.close()}
