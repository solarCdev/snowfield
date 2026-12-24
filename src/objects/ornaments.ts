import * as T from 'three'

export const gold='#efb64f'
export const ruby='#c71d34'
export function finish(color:string,gloss=1) {
  const mat=new T.MeshPhongMaterial({color,specular:0x88725a,shininess:65})
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 R=reflect(vec3(0.,0.,-1.),normal);
      float soft=pow(max(.0,dot(R,normalize(vec3(-.5,.85,.4)))),4.);
      float windowLight=smoothstep(.84,.99,dot(R,normalize(vec3(-.6,.6,.48))));
      float rim=pow(1.-max(normal.z,0.),2.);
      float bounce=pow(max(.0,dot(R,normalize(vec3(.5,-.92,.13)))),12.);
      float speck=fract(sin(dot(floor(gl_FragCoord.xy),vec2(9.19,72.7)))*4562.4);
      outgoingLight=outgoingLight*.72+float(${gloss.toFixed(2)})*(
        .24*soft+.57*windowLight+.24*bounce+.32*rim+
        diffuseColor.rgb*(.11*speck+.22*R.y+.17));
      #include <opaque_fragment>
    `)
  }
  mat.customProgramCacheKey=()=>'enamel'+gloss
  return mat
}
export function add(parent:T.Object3D,g:T.BufferGeometry,m:T.Material,x=0,y=0,z=0){
  const mesh=new T.Mesh(g,m)
  mesh.position.set(x,y,z);parent.add(mesh)
  return mesh
}
function hook(parent:T.Group,y:number,z:number){
  const brass=finish(gold)
  const loop=add(parent,new T.TorusGeometry(.098,.019,8,24),brass,0,y,z)
  loop.rotation.x=-Math.PI/2
}
export function ball(color:string) {
  const group=new T.Group()
  add(group,new T.SphereGeometry(.61,48,32),finish(color),0,.615)
  const brass=finish(gold)
  const cap=add(group,new T.CylinderGeometry(.126,.15,.16,24),brass,0,.616,-.657)
  cap.rotation.x=-Math.PI/2
  for(let i=-3;i<=3;i++){
    add(group,new T.CylinderGeometry(.011,.016,.13,6),brass,i*.037,.62+Math.sqrt(.14**2-(i*.037)**2),-.648).rotation.x=Math.PI/2
  }
  hook(group,.615,-.819)
  return group
}
export function star(color:string) {
  const group=new T.Group(), path=new T.Shape()
  for(let i=0;i<10;i++){
    const a=i*Math.PI/5, r=i%2?.31:.61
    const x=r*Math.sin(a), y=r*Math.cos(a)
    if(i===0)path.moveTo(x,y)
    else path.lineTo(x,y)
  }
  path.closePath()
  const geometry=new T.ExtrudeGeometry(path,{depth:.14,bevelSize:.052,bevelThickness:.075,bevelSegments:6})
  geometry.rotateX(-Math.PI/2)
  add(group,geometry,finish(color),0,.09)
  // Crown the front with ten softly lit facets.
  const vertices=[]
  for(let i=0;i<10;i++){
    vertices.push(0,.49,0)
    for(const k of [i+1,i]){
      const a=k*Math.PI/5,r=k%2?.31:.61
      vertices.push(r*Math.sin(a),.304,-r*Math.cos(a))
    }
  }
  const front=new T.BufferGeometry()
  front.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  front.computeVertexNormals()
  add(group,front,finish(color))
  hook(group,.16,-.763)
  return group
}

export function candy(color:string){
  const group=new T.Group()
  const path=new T.CurvePath<T.Vector3>()
  path.add(new T.LineCurve3(new T.Vector3(-.265,.13,.76),new T.Vector3(-.265,.13,-.42)))
  const points=[]
  for(let i=0;i<=28;i++) {
    const a=Math.PI*i/28
    points.push(new T.Vector3(-.265*Math.cos(a),.13,-.42-.265*Math.sin(a)))
  }
  path.add(new T.CatmullRomCurve3(points))
  path.add(new T.LineCurve3(points[28],new T.Vector3(.265,.13,-.31)))
  const geo=new T.TubeGeometry(path,120,.117,20,false)
  const stripe=finish(color,.55)
  const map=document.createElement('canvas')
  map.width=512;map.height=128
  const ctx=map.getContext('2d')!
  ctx.fillStyle='#fff9e9';ctx.fillRect(0,0,512,128)
  ctx.fillStyle=color
  ctx.transform(1,0,-.5,1,0,0)
  for(let i=0;i<10;i++){
    ctx.fillRect(i*64,0,22,128)
    ctx.fillRect(i*64+31,0,4,128)
  }
  stripe.map=new T.CanvasTexture(map)
  stripe.map.colorSpace=T.SRGBColorSpace
  stripe.color.set(0xffffff)
  add(group,geo,stripe)
  for(const t of [0,1]){
    const p=path.getPointAt(t)
    add(group,new T.SphereGeometry(.116,20,14),finish(color),p.x,p.y,p.z)
  }
  return group
}
