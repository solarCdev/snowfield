import * as T from 'three'
import { World,release } from '../core/World.ts'
import { random } from '../snow/Field.ts'
import { add,ball,candy,star,finish,ruby,gold } from '../objects/ornaments.ts'

function pine(seed:number) {
  const pine=new T.Group(), rand=random(seed)
  const vertices:number[]=[],colors:number[]=[]
  const green=new T.Color(),light=new T.Color()
  const palette=['#193f36','#244f41','#49735b','#305e50','#567e70','#69866e']
  const berry=finish('#c81929')
  const sphere=new T.SphereGeometry(.085,16,12)
  function twig(x:number,z:number,a:number,len:number,y:number,level:number) {
    const dx=Math.cos(a),dz=Math.sin(a)
    const n=Math.floor(len*62)
    for(let i=0;i<n;i++){
      const t=i/n, u=x+t*dx*len,v=z+t*dz*len
      const s=(i%2?1:-1)
      if(level && i%15===4 && t<.89) {
        twig(u,v,a+s*(.49+rand()*.53),(.18+rand()*.3)*len*(1-.54*t),y+.035,level-1)
      }
      if(level===1 && i===19 && rand()<.44){
        for(let k=0;k<3;k++)add(pine,sphere,berry,u+Math.cos(k*2.09)*.095,y+.22+rand()*.03,v+Math.sin(k*2.09)*.09)
      }
      const angle=a+s*(.25+rand()*.99)*(1-.47*t)
      const l=(.19+rand()*.26)*(1-.44*t)
      const tipX=u+Math.cos(angle)*l,tipZ=v+Math.sin(angle)*l
      const w=.011+rand()*.012,h=y+rand()*.11
      vertices.push(u-dz*w,h,v+dx*w,u+dz*w,h,v-dx*w,tipX,h+.08,tipZ)
      green.set(palette[Math.floor(rand()*palette.length)])
      light.copy(green).lerp(new T.Color('#eff7ff'),rand()>.8?rand()*.86:.025)
      colors.push(...green.toArray(),...green.toArray(),...light.toArray())
    }
  }
  twig(-.4,.06,.88,3.85,0,2)
  twig(.06,-.34,.32,3.75,.04,2)
  twig(-.27,.65,1.26,2.94,.03,2)
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  add(pine,geo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}))
  return pine
}

// Soft contact shadows on the snow in the title composition only.
function shade(parent:T.Group,x:number,z:number,r:number){
  const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,
    vertexShader:`varying vec2 v;void main(){v=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v;void main(){gl_FragColor=vec4(.18,.29,.41,.43*(1.-smoothstep(.12,.5,length(v))));}`})
  add(parent,new T.PlaneGeometry(r*3.3,r*3.3).rotateX(-Math.PI/2),mat,x,1.91,z)
}

export function home(w:World,ui:HTMLElement){
  w.reset(20261225,'explore')
  ui.innerHTML=`<section class="intro">
    <div class="mark" aria-hidden="true"><i></i><svg viewBox="-24 -24 48 48">${Array.from({length:6},(_,i)=>'<path transform="rotate('+i*60+')" d="M0 0V-22M-6 -15L0 -10L6 -15M-3 -19L0 -16L3 -19"/>').join('')}</svg><i></i></div>
    <h1>Under <em>the</em> Snow</h1>
    <p>눈 속에 작은 마음을 숨겨 보세요.</p>
    <a class="primary" href="/create">나의 눈밭 만들기 <svg viewBox="0 0 24 24"><path d="M4 12H20M13 5L20 12L13 19"/></svg></a>
  </section>
  <div class="hint"><svg viewBox="0 0 32 32"><path d="M11 17V8a2 2 0 014 0v6a2 2 0 014 0v1a2 2 0 014 0v2a2 2 0 014 0v4q0 5-4 8h-9l-8-9q-1-3 2-3l3 2M3 12Q0 5 7 2m-5 0h5v5M21 3q5 1 7 6m-5-1 5 1 1-5"/></svg>${matchMedia('(pointer:coarse)').matches?'손가락으로':'마우스로'} 눈을 쓸어 보세요</div>`
  w.swept=()=>ui.querySelector('.hint')?.classList.add('fade')
  const group=w.items
  const build=()=>{
    for(const child of [...group.children])release(child)
    const W=w.width,H=w.height, unit=Math.min(W/11,H/15)
    const at=(m:T.Group,u:number,v:number,s:number,a:number,y:number,r:number)=>{
      const x=(u-.5)*W,z=(v-.5)*H
      m.scale.setScalar(s*unit);m.position.set(x,y,z);m.rotation.y=a
      shade(group,x+.1*unit,z+.13*unit,r*s*unit)
      group.add(m)
    }
    const narrow=W/H<.85
    const fir=pine(60), fir2=pine(83)
    at(fir,0,0,1.3,0,1.86,1)
    at(fir2,narrow?1.1:1,1,narrow?1.04:1.4,Math.PI,1.84,1)
    const red=ball(ruby)
    at(red,narrow?.27:.21,.205,1.92,.58,1.19,.67)
    const yellow=star(gold)
    at(yellow,narrow?.81:.815,.23,1.85,-.36,1.69,.55)
    at(candy(ruby),narrow?.20:.19,.768,1.86,-.56,1.71,.36)
    const small=ball('#db992d')
    at(small,narrow?.79:.81,.79,1.35,-.84,1.35,.68)
    const rand=random(451)
    for(let i=0;i<38;i++){
      const u=rand(),v=rand()
      if((Math.abs(u-.5)<(narrow?.48:.31) && Math.abs(v-.5)<.25) || (v>.87 && Math.abs(u-.5)<.22))continue
      const r=(.021+rand()**3*.07)*unit
      const bead=add(group,new T.SphereGeometry(r,12,10),finish(gold),(u-.5)*W,1.85,(v-.5)*H)
      if(r>.04)shade(group,bead.position.x,bead.position.z,r*1.1)
    }
  }
  build()
  w.onResize=build
}
