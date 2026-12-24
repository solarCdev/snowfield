import * as T from 'three'
import {World,release} from '../core/World.ts'
import {model,visibleEnough} from '../objects/models.ts'
import {names,coord,radius,type SceneData,type Item} from '../sharing/scene.ts'
import {sheet} from '../editor/tools.ts'

export function receive(w:World,ui:HTMLElement,data:SceneData,preview:boolean) {
  w.reset(data.seed,'explore',1.23)
  ui.innerHTML=`<div class="greeting"><strong></strong>눈 속에 작은 선물을 숨겨 두었어요.</div>
    <p class="hint find">${matchMedia('(pointer:coarse)').matches?'손가락으로':'마우스로'} 눈을 쓸어 보세요.</p>
    <div class="receive-actions">${preview?'<button>편집으로 돌아가기</button>':''}<a href="/create">나의 눈밭 만들기</a></div>`
  const name=data.objects.find(o=>o.letter?.to.trim())?.letter?.to
  if(name)ui.querySelector('strong')!.textContent=name+' 님에게'
  const back=ui.querySelector('button')
  if(back)back.onclick=()=>history.back()
  w.swept=()=>ui.querySelector('.hint')?.classList.add('fade')
  for(const o of data.objects)w.items.add(model(o))
  let close:(()=>void)|undefined
  const examine=(o:Item)=>{
    w.mode='locked'
    const g=model(o,false)
    const cover=new T.Mesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:'#243240',transparent:true,opacity:.54,depthWrite:false}))
    cover.position.y=4
    w.scene.add(cover,g)
    const dlg=sheet(names[o.kind],'')
    dlg.className='viewing'
    const origin=coord(o)
    const start=performance.now()
    const paper=o.letter || o.gift
    let progress=0
    const show=()=>{
      const t=1-(1-Math.min(1,progress*1.5))**3
      cover.scale.set(w.width,1,w.height)
      g.position.set(origin.x*(1-t),6,origin.z*(1-t))
      g.scale.setScalar(o.scale*(1-t)+Math.min(w.width,w.height)*.32*t)
      g.rotation.y=o.rotation*(1-t)
      const open=Math.max(0,progress*3-2)
      const lid=g.getObjectByName('lid'),flap=g.getObjectByName('flap')
      if(lid){lid.position.z=-open*.7;lid.rotation.x=-open*.75}
      if(flap)flap.rotation.x=-open*2.9
      w.draw()
    }
    w.onResize=show
    w.animate=time=>{
      progress=w.flakes.reduced.matches?1:Math.min(1,Math.max(0,(time-start)/(paper?850:475)))
      show()
      if(progress<1)return true
      w.animate=undefined
      if(paper){
        g.visible=false
        dlg.className='paper'
        const line=(tag:string,value:string)=>{
          if(!value)return
          const text=document.createElement(tag)
          text.textContent=value;dlg.append(text)
        }
        line('strong',o.letter?.to?'To. '+o.letter.to:'')
        line('p',o.letter?.body??o.gift?.message??'')
        line('footer',o.letter?.from?'From. '+o.letter.from:'')
      }
      return false
    }
    close=()=>{
      w.animate=w.onResize=undefined
      release(g);release(cover)
      w.mode='explore';w.draw()
      close=undefined
    }
    const onClose=close
    dlg.addEventListener('close',()=>{if(close===onClose)onClose()})
    w.draw()
  }
  w.tap=p=>{
    const candidates=data.objects.filter(o=>{
      const {x,z}=coord(o)
      return Math.hypot(p.x-x,p.z-z)<=radius(o)+.1
    })
    for(const o of candidates){
      const g=w.items.getObjectByName(o.id)!
      if(visibleEnough(g,w.field)){examine(o);break}
    }
  }
  return ()=>close?.()
}
