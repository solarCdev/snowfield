import * as T from 'three'
import { Field,sweep } from '../snow/Field.ts'
import { earth,grainMap,snowMaterial,surface } from '../snow/surface.ts'
import { Particles } from '../snow/Particles.ts'

export function release(obj:T.Object3D) {
  obj.removeFromParent()
  obj.traverse(child=>{
    if(child instanceof T.Mesh || child instanceof T.Points || child instanceof T.Line) {
      child.geometry.dispose()
      const mats:T.Material[]=Array.isArray(child.material)?child.material:[child.material]
      for(const mat of mats){
        if('map' in mat && mat.map instanceof T.Texture) mat.map.dispose()
        mat.dispose()
      }
    }
  })
}
type Point={x:number,z:number}
type Drag=Point & {id:number,startX:number,startZ:number,time:number,start:number,moved:boolean}
type EditInput={
  down:(event:PointerEvent)=>void
  move:(event:PointerEvent)=>void
  up:(event:PointerEvent)=>void
  cancel:(id?:number)=>void
}

export class World {
  canvas: HTMLCanvasElement
  renderer:T.WebGLRenderer
  camera=new T.OrthographicCamera(-5,5,8,-8,.1,60)
  scene=new T.Scene()
  field!:Field
  snow!:ReturnType<typeof surface>
  map!:T.DataTexture
  soil!:ReturnType<typeof earth>
  flakes=new Particles()
  items=new T.Group()
  width=9
  height=16
  margin=1
  radius=.9
  mode:'edit'|'explore'|'locked'='explore'
  drag?:Drag
  frame=0
  last=0
  slow=0
  low=false
  lost=false
  onResize?:()=>void
  editInput?:EditInput
  tap?:(p:Point)=>void
  swept?:()=>void
  animate?:(time:number)=>boolean
  falling=false
  constructor(canvas:HTMLCanvasElement) {
    this.canvas=canvas
    this.renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'default'})
    this.camera.position.set(0,25,0)
    this.camera.up.set(0,0,-1)
    this.camera.lookAt(0,0,0)
    const sun=new T.DirectionalLight(0xfff0d6,2.25)
    sun.position.set(-5,7,-6)
    this.scene.add(this.camera,new T.HemisphereLight(0xfffcf5,0xc5d5f6,1.8),sun,this.items,this.flakes.points)
    this.bind()
    window.addEventListener('resize',this.resize)
    document.addEventListener('visibilitychange',()=>{
      this.drag=undefined
      this.editInput?.cancel()
      if(!document.hidden) this.draw()
    })
    canvas.addEventListener('webglcontextlost',e=>{
      e.preventDefault()
      this.lost=true
      this.drag=undefined
      this.editInput?.cancel()
      document.querySelector('#status')!.textContent='화면 연결을 복구하고 있어요. 계속 보이지 않으면 새로고침해 주세요.'
    })
    canvas.addEventListener('webglcontextrestored',()=>{
      this.lost=false
      document.querySelector('#status')!.textContent=''
      this.draw()
    })
  }
  reset(seed:number,mode:World['mode'],margin=1) {
    this.drag=undefined
    this.animate=this.editInput=this.tap=this.swept=this.onResize=undefined
    this.mode=mode; this.margin=margin
    this.falling=false; this.flakes.life.fill(0)
    if(this.snow) {
      release(this.snow); release(this.soil); this.map.dispose()
    }
    for(const child of [...this.items.children]) release(child)
    this.field=new Field(seed)
    this.map=grainMap(seed)
    this.soil=earth(this.map)
    this.scene.add(this.soil)
    this.resize(true)
  }
  resize=(init?:Event|boolean)=>{
    const {clientWidth:w,clientHeight:h}=this.canvas
    if(!w || !h) return
    this.drag=undefined
    this.editInput?.cancel()
    const scale=Math.max(9/w,16/h)*this.margin
    this.width=w*scale; this.height=h*scale
    this.radius=Math.max(.68,Math.min(1.48,scale*(matchMedia('(pointer:coarse)').matches?43:54)))
    Object.assign(this.camera,{left:-this.width/2,right:this.width/2,top:this.height/2,bottom:-this.height/2})
    this.camera.updateProjectionMatrix()
    const ratio=Math.min(devicePixelRatio,this.low?1:1.5)
    this.renderer.setPixelRatio(ratio)
    this.renderer.setSize(w,h,false)
    this.flakes.points.material.uniforms.ratio.value=ratio
    this.soil.scale.set(this.width+1,1,this.height+1)
    if(this.field.expand(this.width,this.height)){
      if(init!==true) {
        this.snow.removeFromParent()
        this.snow.geometry.dispose()
      }
      this.snow=surface(this.field,init===true?snowMaterial(this.map):this.snow.material)
      this.snow.visible=this.mode!=='edit'
      this.scene.add(this.snow)
    }
    this.onResize?.()
    this.draw()
  }
  point=(e:PointerEvent)=>{
    const b=this.canvas.getBoundingClientRect()
    return {x:((e.clientX-b.left)/b.width-.5)*this.width,z:((e.clientY-b.top)/b.height-.5)*this.height}
  }
  private spray=(x:number,z:number,u:number,v:number,s:number,weight:number)=>{
    this.flakes.spray(x,z,u,v,this.radius,s,weight)
  }
  bind(){
    const c=this.canvas
    c.onpointerdown=e=>{
      if(e.button!==0 || this.mode==='locked' || this.lost)return
      if(this.mode==='edit')return this.editInput?.down(e)
      if(!e.isPrimary || this.drag)return
      const p=this.point(e)
      this.drag={...p,startX:e.clientX,startZ:e.clientY,moved:false,id:e.pointerId,time:e.timeStamp,start:e.timeStamp}
      c.setPointerCapture(e.pointerId)
    }
    const sample=(e:PointerEvent)=>{
      const d=this.drag
      if(!d || d.id!==e.pointerId || this.mode!=='explore')return
      if(!d.moved && Math.hypot(e.clientX-d.startX,e.clientY-d.startZ)<5)return
      const p=this.point(e)
      sweep(this.field,d.x,d.z,p.x,p.z,this.radius,e.timeStamp-d.time,this.spray)
      this.swept?.()
      d.x=p.x; d.z=p.z; d.time=e.timeStamp; d.moved=true
      this.draw()
    }
    c.onpointermove=e=>{
      if(this.mode==='edit')return this.editInput?.move(e)
      if(!this.drag)return
      const events=e.getCoalescedEvents?.()
      if(events?.length) for(const event of events) sample(event)
      else sample(e)
    }
    c.onpointerup=e=>{
      if(this.mode==='edit')return this.editInput?.up(e)
      const d=this.drag
      if(!d || d.id!==e.pointerId)return
      sample(e)
      this.drag=undefined
      if(!d.moved && e.timeStamp-d.start<400 && this.mode==='explore') {
        this.field.press(d.x,d.z,this.radius,0,0,.19)
        this.tap?.(d)
        this.draw()
      }
    }
    c.onpointercancel=c.onlostpointercapture=e=>{
      this.editInput?.cancel(e.pointerId)
      if(this.drag?.id===e.pointerId)this.drag=undefined
    }
  }
  draw=()=>{
    if(!this.frame && !document.hidden && !this.lost) this.frame=requestAnimationFrame(this.render)
  }
  render=(time:number)=>{
    this.frame=0
    if(this.lost || document.hidden)return
    const dt=Math.min(.05,(time-this.last)/1000)
    this.last=time
    const anim=this.animate?.(time)
    const active=this.flakes.tick(dt,this.falling,this.width,this.height)
    const attr=this.snow.geometry.getAttribute('field') as T.BufferAttribute
    if(this.field.flush((start,n)=>attr.addUpdateRange(start,n))) attr.needsUpdate=true
    this.renderer.render(this.scene,this.camera)
    if((active || anim) && dt>.035) this.slow++
    else this.slow=Math.max(0,this.slow-1)
    if(!this.low && this.slow>22){
      this.low=this.flakes.low=true
      this.renderer.setPixelRatio(1)
      this.flakes.points.material.uniforms.ratio.value=1
      this.draw()
    }
    if(active || anim) this.draw()
  }
}
