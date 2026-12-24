import {test} from 'node:test'
import assert from 'node:assert/strict'
import {zlibSync} from 'fflate'
import {validate,encode,decode,LIMIT,type SceneData} from '../src/sharing/scene.ts'
import {random} from '../src/snow/Field.ts'

const data:SceneData={version:1,seed:32,objects:[
  {kind:'letter',id:'1',position:[.5,.5],rotation:0,scale:1,color:'#cc2244',letter:{to:'루돌프',from:'산타',body:'<svg>\n반가워 🎁'}},
  {kind:'bauble',id:'2',position:[.7,.25],rotation:.9,scale:.8,color:'#aa234f',sticker:{position:[.5,.5],scale:1,rotation:0,strokes:[
    {mode:'draw',color:'#eeaa11',width:5,points:[[0,0],[255,255]]},
    {mode:'erase',color:'#eeaa11',width:3,points:[[15,15],[25,25]]}
  ]}}
]}
const base='https://example.org'
function fragment(obj:unknown){
  return '#data='+Buffer.from(zlibSync(new TextEncoder().encode(JSON.stringify(obj)))).toString('base64url')
}
test('Korean, newlines, emoji, drawing commands and transforms round-trip',()=>{
  const link=encode(data,base)
  assert.ok(link.length<=LIMIT && link.startsWith(base+'/receive#data='))
  assert.deepEqual(decode(new URL(link).hash),data)
})
test('malformed, torn, oversized or unsupported data',()=>{
  for(const bad of ['','#data=?','#data='+'a'.repeat(5501),fragment(data).slice(0,-4),fragment({version:2,objects:[]}),
    fragment('a'.repeat(150000)),fragment({...data,objects:[null]}),fragment({...data,objects:[data.objects[0],data.objects[0]]})]){
    assert.throws(()=>decode(bad))
  }
})
test('unsafe values rejected before rendering',()=>{
  for(const patch of [{id:''},{color:'red'},{scale:NaN},{rotation:Infinity},{position:[0,0]},{letter:{body:'',from:'',to:''}}]){
    assert.throws(()=>validate({...data,objects:[{...data.objects[0],...patch}]} as SceneData))
  }
  const bad=structuredClone(data)
  bad.objects[1].sticker!.strokes[0].points[0][0]=256
  assert.throws(()=>validate(bad))
})
test('large valid drawing exceeds link budget without silent truncation',()=>{
  const long=structuredClone(data),rand=random(456)
  const lines=long.objects[1].sticker!.strokes
  lines[0].points=Array.from({length:1398},()=>[Math.floor(rand()*256),Math.floor(rand()*256)])
  validate(long)
  assert.throws(()=>encode(long,base),/길어요/)
})
