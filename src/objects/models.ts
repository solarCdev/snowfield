import * as T from 'three'
import {add,ball,candy,star,gold,finish} from './ornaments.ts'
import {coord,type Item,type Sticker} from '../sharing/scene.ts'
import {paint} from '../editor/paint.ts'
import type {Field} from '../snow/Field.ts'

function gift(color:string){
  const g=new T.Group()
  const paper=finish(color,.24),ribbon=finish(gold)
  const lid=new T.Group()
  lid.name='lid'
  g.add(lid)
  add(g,new T.BoxGeometry(1.12,.55,1.12),paper,0,.28)
  add(lid,new T.BoxGeometry(1.2,.19,1.2),paper,0,.615)
  for(const a of [0,Math.PI/2]){
    add(lid,new T.BoxGeometry(.17,.207,1.209),ribbon,0,.619).rotation.y=a
    const curve=new T.CatmullRomCurve3([new T.Vector3(0,.76,0),new T.Vector3(.25,.95,-.105),
      new T.Vector3(.377,.85,-.11),new T.Vector3(.28,.765,-.04),new T.Vector3(0,.76,0)])
    add(lid,new T.TubeGeometry(curve,30,.051,10,false),ribbon).rotation.y=a*2
  }
  add(lid,new T.SphereGeometry(.116,18,12),ribbon,0,.828)
  return g
}
function letter(){
  const g=new T.Group()
  add(g,new T.BoxGeometry(1.53,.072,1.02),finish('#fae2bd',.02),0,.044)
  const flap=new T.Shape()
  flap.moveTo(-.765,0);flap.lineTo(.765,0);flap.lineTo(0,-.68);flap.closePath()
  const top=add(g,new T.ExtrudeGeometry(flap,{depth:.028,bevelEnabled:false}).rotateX(-Math.PI/2),finish('#fff4dc',.04),0,.082,-.51)
  top.name='flap'
  add(g,new T.CylinderGeometry(.146,.14,.046,24),finish('#b32732'),0,.14,.092)
  add(g,new T.TorusGeometry(.105,.013,8,32).rotateX(-Math.PI/2),finish('#e6a04d'),0,.164,.092)
  return g
}
function applySticker(group:T.Group,s:Sticker) {
  const c=document.createElement('canvas')
  c.width=c.height=384
  paint(c,s.strokes)
  const tex=new T.CanvasTexture(c)
  tex.colorSpace=T.SRGBColorSpace
  group.updateMatrixWorld(true)
  group.traverse(m=>{
    if(!(m instanceof T.Mesh))return
    const g=m.geometry.clone()
    m.geometry.dispose()
    m.geometry=g
    const pos=g.getAttribute('position')
    const uv=new Float32Array(pos.count*2),p=new T.Vector3()
    const cs=Math.cos(s.rotation), sn=Math.sin(s.rotation)
    for(let i=0;i<pos.count;i++){
      p.fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld)
      const u=p.x/1.55+.5-s.position[0],v=p.z/1.55+.5-s.position[1]
      uv[i*2]=.5+(cs*u+sn*v)/s.scale
      uv[i*2+1]=.5+(sn*u-cs*v)/s.scale
    }
    g.setAttribute('paperUV',new T.BufferAttribute(uv,2))
    const mat=m.material as T.MeshPhongMaterial
    if(mat.userData.sticker)return
    mat.userData.sticker=tex
    mat.addEventListener('dispose',()=>tex.dispose())
    const base=mat.onBeforeCompile
    const key=mat.customProgramCacheKey()
    mat.customProgramCacheKey=()=>'sticker-'+key
    mat.onBeforeCompile=(shader,renderer)=>{
      base.call(mat,shader,renderer)
      shader.uniforms.sticker={value:tex}
      shader.vertexShader='attribute vec2 paperUV;varying vec2 inkUV;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ninkUV=paperUV;')
      shader.fragmentShader='uniform sampler2D sticker; varying vec2 inkUV;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
        #include <map_fragment>
        vec4 ink=texture2D(sticker,inkUV);
        if(all(lessThan(abs(inkUV-.5),vec2(.5))))diffuseColor.rgb=mix(diffuseColor.rgb,ink.rgb,ink.a);
      `)
    }
  })
}
export function model(o:Item,shadow=true){
  const g={star,bauble:ball,candy,gift,letter}[o.kind](o.color)
  if(o.sticker)applySticker(g,o.sticker)
  if(shadow){
    const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,
      vertexShader:'varying vec2 st; void main(){st=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:'varying vec2 st; void main(){gl_FragColor=vec4(.06,.025,.01,.58*(1.-smoothstep(.12,.5,length(st))));}'})
    const shade=add(g,new T.PlaneGeometry(2,2).rotateX(-Math.PI/2),mat,.06,.004,.08)
    shade.raycast=()=>{}
  }
  g.name=o.id
  place(g,o)
  return g
}
export function place(g:T.Object3D,o:Item){
  const p=coord(o)
  g.position.set(p.x,0,p.z)
  g.rotation.y=o.rotation
  g.scale.setScalar(o.scale)
  g.updateMatrixWorld(true)
}

// Sample real geometry only when a nearby object is tapped.
export function visibleEnough(g:T.Object3D,field:Field){
  const ray=new T.Raycaster()
  ray.ray.direction.set(0,-1,0)
  const hits:T.Intersection[]=[]
  let total=0,shown=0
  for(let i=-9;i<=9;i++)for(let j=-9;j<=9;j++){
    const x=g.position.x+i*.1*g.scale.x, z=g.position.z+j*.1*g.scale.x
    ray.ray.origin.set(x,5,z)
    hits.length=0
    ray.intersectObject(g,true,hits)
    if(hits.length){
      total++
      if(hits[0].point.y>field.at(x,z))shown++
    }
  }
  return total>0 && shown/total>=.52
}
