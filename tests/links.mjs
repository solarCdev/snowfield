import {createServer} from 'vite'
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'

const server=await createServer({configLoader:'runner',server:{host:'127.0.0.1',port:5199},define:{
  'import.meta.env.VITE_SUPABASE_URL':'"https://snow.invalid"',
  'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY':'"sb_publishable_mock"'
}})
await server.listen()
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
  const p=await browser.newPage({reducedMotion:'reduce'})
  p.setDefaultTimeout(5000)
  let payload, writes=0
  const id='0123456789abcdef'.repeat(2)
  await p.route('https://snow.invalid/**',async route=>{
    const req=route.request(),body=req.postDataJSON()
    const save=req.url().endsWith('snow_save_v1')
    if(save){writes++;payload=body.p_data}
    await route.fulfill({headers:{'Access-Control-Allow-Origin':'*'},json:save?id:body.p_id===id?payload:null})
  })
  await p.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>window.copied=value}}))
  const origin=server.resolvedUrls.local[0]
  await p.goto(origin+'create')
  const click=name=>p.getByRole('button',{name,exact:true}).click()
  await click('추가')
  await p.locator('.choice').filter({hasText:'편지'}).click()
  await p.locator('textarea').fill('테스트 🎁')
  await p.getByLabel('받는 사람',{exact:true}).fill('테스트')
  await click('적용하기')
  await click('완료')
  await click('저장 없이 긴 링크 복사')
  assert.equal(writes,0)
  const long=await p.evaluate(()=>window.copied)
  await click('저장하고 짧은 링크 복사')
  await click('짧은 링크 다시 복사')
  assert.equal(writes,1)
  assert.equal(new URL(long).hash,'#data='+payload)
  const link=await p.evaluate(()=>window.copied)
  assert.equal(link,origin+'s/'+id)
  await p.goto(link)
  await p.getByText('테스트 님에게').waitFor()
  await p.goto(origin+'s/'+'a'.repeat(32))
  await p.getByText('눈밭을 찾을 수 없어요.').waitFor()
  console.log('Mock Supabase short links passed')
}finally{await browser.close();await server.close()}
