import {World,release} from '../core/World.ts'
import {model,place} from '../objects/models.ts'
import {ruby,gold} from '../objects/ornaments.ts'
import {coord,encode,kinds,names,radius,MIN_SCALE,MAX_SCALE,type Item,type Kind,type SceneData} from '../sharing/scene.ts'
import {decorate,sheet,toast} from '../editor/tools.ts'
import {placement} from '../editor/placement.ts'
import {enabled,saveLink} from '../sharing/links.ts'

const icons=[
  'M12 4v16M4 12h16',
  'm4 15 11-11 5 5-11 11H4zM13 6l5 5',
  'M5 9a8 8 0 1 1 0 7M5 3v6h6',
  'M4 14v6h6M14 4h6v6M4 20l16-16',
  'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7'
]
const clamp=(n:number,r:number)=>Math.max(-r,Math.min(r,n))
function setPos(o:Item,x:number,z:number){
  o.position=[.5+clamp(x,4.5-radius(o))/9,.5+clamp(z,8-radius(o))/16]
}
function near(data:SceneData,x:number,z:number,skip?:Item){
  return data.objects.find(o=>o!==skip && Math.hypot(coord(o).x-x,coord(o).z-z)<radius(o)+(skip?radius(skip):0))
}
export function create(w:World,ui:HTMLElement,data:SceneData,preview:(url:string)=>void,changed:()=>void){
  w.reset(data.seed,'edit',1.32)
  let selection:Item|undefined
  let showGestureHint=matchMedia('(any-pointer: coarse)').matches
  const edit=()=>{
    w.mode='edit'
    w.snow.visible=false;w.falling=false;w.animate=undefined
    ui.innerHTML=`<div class="topbar"><a href="/" aria-label="메인으로">‹</a><strong>나의 눈밭</strong><button class="done">완료</button></div>
      <div class="boundary"></div><div class="selection"></div>
      <p class="empty">아래에서 물건을 추가해 보세요.</p>
      <div class="tray"><div class="gesture-hint" hidden>두 손가락으로 크기와 회전을 조절해 보세요</div><div class="adjust"></div><nav>${['추가','꾸미기','회전','크기','삭제'].map((n,i)=>'<button><svg viewBox="0 0 24 24"><path d="'+icons[i]+'"/></svg>'+n+'</button>').join('')}</nav></div>`
    const buttons=ui.querySelectorAll<HTMLButtonElement>('nav button')
    const adjust=ui.querySelector<HTMLElement>('.adjust')!
    const hint=ui.querySelector<HTMLElement>('.gesture-hint')!
    const box=ui.querySelector<HTMLElement>('.selection')!
    const edge=ui.querySelector<HTMLElement>('.boundary')!
    const mark=()=>{
      const o=selection
      edge.style.width=900/w.width+'%'
      edge.style.height=1600/w.height+'%'
      box.hidden=!o
      if(!o)return
      const {x,z}=coord(o)
      Object.assign(box.style,{width:radius(o)*200/w.width+'%',height:radius(o)*200/w.height+'%',left:(50+x*100/w.width)+'%',top:(50+z*100/w.height)+'%'})
    }
    const select=(o?:Item)=>{
      if(o!==selection)adjust.replaceChildren()
      selection=o
      buttons.forEach((b,i)=>b.disabled=!!i && !o)
      hint.hidden=!o || !showGestureHint
      ui.querySelector<HTMLElement>('.empty')!.hidden=!!data.objects.length
      mark()
    }
    const update=(o:Item,replace=false)=>{
      const old=w.items.getObjectByName(o.id)
      if(replace && old)release(old)
      if(!old || replace)w.items.add(model(o))
      else place(old,o)
      changed()
      mark();w.draw()
    }
    const customize=(o:Item)=>decorate(o,()=>update(o,true))
    const add=(kind:Kind)=>{
      if(data.objects.length>=12)return toast('물건은 12개까지 놓을 수 있어요.')
      if(kind==='letter' && data.objects.filter(o=>o.kind===kind).length>=3)return toast('편지는 세 통까지 쓸 수 있어요.')
      const o:Item={kind,id:Math.random().toString(36).slice(2),position:[.5,.5],scale:1,rotation:0,color:kind==='star'?gold:kind==='gift'?'#28705b':ruby}
      if(kind==='letter')o.letter={to:'',from:'',body:''}
      if(kind==='gift')o.gift={message:''}
      for(let i=0;i<320;i++){
        const d=Math.sqrt(i)*.37
        setPos(o,d*Math.sin(i*2.4),d*Math.cos(i*2.4))
        const {x,z}=coord(o)
        if(data.objects.every(other=>Math.hypot(coord(other).x-x,coord(other).z-z)>radius(o)+radius(other)+.32))break
      }
      data.objects.push(o)
      update(o)
      select(o)
      if(o.letter || o.gift)customize(o)
    }
    buttons[0].onclick=()=>{
      const dlg=sheet('무엇을 숨길까요?',kinds.map(k=>'<button class="choice">'+names[k]+'<span>＋</span></button>').join(''))
      dlg.querySelectorAll<HTMLButtonElement>('.choice').forEach((b,i)=>b.onclick=()=>{dlg.close();add(kinds[i])})
    }
    buttons[1].onclick=()=>customize(selection!)
    for(const i of [2,3])buttons[i].onclick=()=>{
      const o=selection!,key=i===2?'rotation':'scale'
      adjust.innerHTML='<label>'+(i===2?'회전':'크기')+'<input type="range" name="'+key+'" min="'+(i===2?-3.14159:MIN_SCALE)+'" max="'+(i===2?3.14159:MAX_SCALE)+'" step=".01" value="'+o[key]+'"></label>'
      const input=adjust.querySelector('input')!
      input.oninput=()=>{
        o[key]=+input.value
        const {x,z}=coord(o)
        setPos(o,x,z);update(o)
      }
      input.onchange=()=>overlap(o)
    }
    buttons[4].onclick=()=>{
      const o=selection!
      release(w.items.getObjectByName(o.id)!)
      data.objects.splice(data.objects.indexOf(o),1)
      changed();select();w.draw()
    }
    const overlap=(o:Item)=>{
      const {x,z}=coord(o)
      if(near(data,x,z,o))toast('물건이 겹쳐 있어요. 조금 떨어뜨려 보세요.')
    }
    w.onResize=mark
    w.editInput=placement(w,{
      hit:(x,z)=>near(data,x,z),
      selected:()=>selection,
      select,
      onPinch:()=>{showGestureHint=false;hint.hidden=true},
      place:(o,x,z)=>{
        setPos(o,x,z)
        const slider=adjust.querySelector('input')
        if(slider)slider.value=String(slider.name==='rotation'?o.rotation:o.scale)
        update(o)
      },
      finish:overlap
    })
    ui.querySelector('.tray')!.addEventListener('pointerdown',()=>w.editInput?.cancel())
    select()
    ui.querySelector<HTMLButtonElement>('.done')!.onclick=()=>{
      const blank=data.objects.find(o=>(o.letter && !o.letter.body.trim()) || (o.gift && !o.gift.message.trim()))
      if(blank){select(blank);customize(blank);return}
      let url:string
      try{url=encode(data,location.origin)}catch(e){toast((e as Error).message);return}
      w.mode='locked';w.editInput=undefined;w.onResize=undefined
      toast('')
      ui.replaceChildren()
      const start=performance.now(),reduced=w.flakes.reduced.matches
      w.falling=!reduced
      w.snow.visible=true
      w.animate=time=>{
        const t=reduced?1:Math.min(1,Math.max(0,(time-start)/3900))
        w.snow.material.uniforms.fill.value=t*t*(3-2*t)
        if(t<1)return true
        w.animate=undefined;w.falling=false;w.flakes.life.fill(0)
        ui.innerHTML=`<section class="result"><h2>눈 속에 마음을 담았어요</h2><p>링크를 가진 누구나 내용을 볼 수 있어요.<br>민감한 정보는 담지 마세요.</p>
        <button class="primary">링크 복사</button><div class="row"><button>미리보기</button><button>다시 편집</button></div></section>`
        const [copy,view,back]=ui.querySelectorAll('button')
        const copyUrl=async(link:string)=>{
          try{await navigator.clipboard.writeText(link);toast('링크를 복사했어요.')}
          catch{
            if(!copy.isConnected)return
            const modal=sheet('링크를 직접 복사해 주세요','<input readonly aria-label="편지 링크">')
            const input=modal.querySelector('input')!
            input.value=link;input.select()
          }
        }
        copy.onclick=()=>copyUrl(url)
        if(enabled){
          const local=document.createElement('button')
          local.textContent='저장 없이 긴 링크 복사'
          local.onclick=()=>copyUrl(url)
          copy.after(local)
          ui.querySelector('.result p')!.textContent='짧은 링크를 만들면 편지와 장식이 Supabase에 기한 없이 저장돼요. 링크를 가진 누구나 읽을 수 있으니 민감한 정보는 담지 마세요.'
          copy.textContent='저장하고 짧은 링크 복사'
          let link=''
          copy.onclick=async()=>{
            copy.disabled=true
            copy.textContent='링크 준비 중…'
            try{
              link ||= await saveLink(url)
              if(copy.isConnected)await copyUrl(link)
            }catch(e){if(copy.isConnected)toast((e as Error).message)}
            finally{
              copy.disabled=false
              copy.textContent=link?'짧은 링크 다시 복사':'저장하고 짧은 링크 복사'
            }
          }
        }
        view.onclick=()=>preview(url)
        back.onclick=()=>{edit();w.draw()}
        return false
      }
      w.draw()
    }
  }
  for(const o of data.objects)w.items.add(model(o))
  edit()
}
