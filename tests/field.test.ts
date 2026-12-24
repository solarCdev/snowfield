import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Field, sweep, GROUND } from '../src/snow/Field.ts'

function setup() {
  const f=new Field(20261225)
  f.expand(9,19.5)
  return f
}

test('continuous fast stroke, partial reveal then bare ground',()=>{
  const f=setup()
  for(let pass=1;pass<=4;pass++) {
    sweep(f,0,-8,0,8,.93,32)
    const values=Array.from({length:201},(_,i)=>f.at(0,i*.07-7))
    console.log(pass, Math.min(...values),Math.max(...values))
    if(pass===1) assert.ok(Math.min(...values)>.6 && Math.max(...values)<1.4)
    if(pass>=3) assert.ok(Math.max(...values)<GROUND)
  }
  assert.ok(f.h.every(h=>h>=0 && h<2.7))
})
test('movement redistributes snow, local normals and partial writes',()=>{
  const f=setup(), before=f.h.slice()
  const removed=f.press(0,0,1,1,0,.6)
  const added=f.h.reduce((s,h,i)=>s+Math.max(0,h-before[i]),0)
  assert.ok(Math.abs(added/removed-.67)<.001)
  assert.ok(f.at(1.25,0)-before[(f.h.length-1)/2+18] > f.at(-1.25,0)-before[(f.h.length-1)/2-18])
  assert.ok(f.flush()<f.h.length*.1)
  assert.equal(f.flush(),0)
  for(let i=f.nx+1;i<f.h.length-f.nx-1;i++) {
    if(i%f.nx && i%f.nx!==f.nx-1) assert.ok(Math.abs(f.packed[3*i+1]-(f.h[i-1]-f.h[i+1])*7)<1e-5)
  }
})
test('frequency independent, state and seed stable across orientation',()=>{
  const a=setup(),b=setup()
  sweep(a,-4,0,4,0,1,200)
  for(let i=0;i<80;i++) sweep(b,-4+i/10,0,-4+(i+1)/10,0,1,2.5)
  assert.ok(a.h.every((v,i)=>Math.abs(b.h[i]-v)<.025))
  const y=a.at(.85,0)
  a.expand(34,16)
  assert.equal(y,a.at(.85,0))
  const c=new Field(a.seed)
  c.expand(34,20)
  assert.equal(c.at(-12,3),a.at(-12,3))
})
test('warm CPU timings, simulation and dirty rows only',()=>{
  const f=setup(),ms=[]
  for(let i=0;i<1250;i++){
    const t=performance.now()
    const z=i%160*.1-8
    sweep(f,-2,z,2,z,.9,33)
    f.flush()
    if(i>=250)ms.push(performance.now()-t)
    if(i%160===159) f.h.fill(1.72)
  }
  ms.sort((a,b)=>a-b)
  console.log('CPU p50 / p95 ms',ms[500],ms[950])
})
