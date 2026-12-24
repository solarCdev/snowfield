import * as T from 'three'

const MAX=240
export class Particles {
  positions=new Float32Array(MAX*3)
  speeds=new Float32Array(MAX*3)
  life=new Float32Array(MAX)
  geo=new T.BufferGeometry()
  points=new T.Points(this.geo,new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{ratio:{value:1}},
    vertexShader:`
      attribute float life;
      uniform float ratio;
      varying float opacity;
      void main(){
        opacity=min(1.,life*5.);
        gl_PointSize=ratio*(1.6+3.8*fract(float(gl_VertexID)*.618));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying float opacity;
      void main(){
        float a=1.-smoothstep(.14,.5,length(gl_PointCoord-.5));
        gl_FragColor=vec4(.99,.998,1.,opacity*a);
      }`
  }))
  slot=0
  low=false
  reduced=matchMedia('(prefers-reduced-motion: reduce)')
  constructor(){
    this.geo.setAttribute('position',new T.BufferAttribute(this.positions,3).setUsage(T.DynamicDrawUsage))
    this.geo.setAttribute('life',new T.BufferAttribute(this.life,1).setUsage(T.DynamicDrawUsage))
    this.points.frustumCulled=false
    this.points.visible=false
    this.points.renderOrder=5
  }
  spray(x:number,z:number,ux:number,uz:number,r:number,speed:number,step:number) {
    if(this.reduced.matches) return
    const count=(1+speed*10)*step*(this.low?.5:1)
    for(let i=Math.random();i<count;i++) {
      const k=this.slot++%(this.low?64:126), n=k*3
      const side=Math.random()>.5?1:-1
      const vx=ux*.75-uz*side,vz=uz*.75+ux*side
      this.positions.set([x+vx*r*.56,2.38,z+vz*r*.56],n)
      const v=(.4+Math.random()*speed*3.8)*r
      this.speeds.set([vx*v,1+Math.random()*4,vz*v],n)
      this.life[k]=.22+Math.random()*.31
    }
  }
  tick(dt:number,fall:boolean,w:number,h:number) {
    let active=false
    const count=this.low?135:MAX
    for(let k=0;k<count;k++) {
      const i=k*3
      if(fall) {
        if(this.life[k]<=0){
          this.life[k]=1
          this.positions.set([(Math.random()-.5)*w,6,(Math.random()-.5)*h],i)
          this.speeds.set([Math.random()-.23,0,1.3+Math.random()*2.6],i)
        }
      } else if(this.life[k]<=0) continue
      active=true
      this.life[k]=Math.max(0,this.life[k]-dt)
      this.positions[i]+=this.speeds[i]*dt
      this.positions[i+1]+=this.speeds[i+1]*dt
      this.positions[i+2]+=this.speeds[i+2]*dt
      if(!fall) this.speeds[i+1]-=19*dt
    }
    this.points.visible=active
    if(active) {
      this.geo.setDrawRange(0,count)
      this.geo.attributes.position.needsUpdate=this.geo.attributes.life.needsUpdate=true
    }
    return active
  }
}
