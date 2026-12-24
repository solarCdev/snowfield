import { World } from './core/World.ts'
import { home } from './pages/home.ts'
import { create } from './pages/create.ts'
import { receive } from './pages/receive.ts'
import { decode,invalid,type SceneData } from './sharing/scene.ts'
import { readLink } from './sharing/links.ts'
import './styles.css'
import './editor.css'

const ui=document.querySelector<HTMLElement>('main')!
const canvas=document.querySelector('canvas')!
function boot(){
  if(!canvas.getContext('webgl2',{antialias:true})){
    ui.innerHTML='<section class="notice">이 브라우저에서는 3D 눈밭을 표시할 수 없어요. WebGL 2를 지원하는 브라우저에서 열어 주세요.</section>'
    return
  }
  const world=new World(canvas)
  const drafts=new Map<string,SceneData>()
  let dirty=false
  let cleanup:(()=>void)|undefined
  const route=()=>{
    cleanup?.()
    cleanup=undefined
    document.querySelectorAll('dialog').forEach(d=>{d.close();d.remove()})
    document.querySelector('#status')!.textContent=''
    if(location.pathname==='/create'){
      let key=history.state?.draft
      if(!key){
        key=Math.random().toString(36).slice(2)
        history.replaceState({draft:key},'')
      }
      if(!drafts.has(key))drafts.set(key,{seed:crypto.getRandomValues(new Uint32Array(1))[0],version:1,objects:[]})
      const data=drafts.get(key)!
      create(world,ui,data,url=>{
        history.pushState({preview:key},'',url)
        route()
      },()=>dirty=true)
    }else if(location.pathname.startsWith('/s/')){
      world.reset(1,'locked')
      ui.innerHTML='<p role="status">눈밭을 불러오고 있어요.</p>'
      let active=true
      cleanup=()=>{active=false}
      readLink(location.pathname.slice(3)).then(data=>{
        if(active)cleanup=receive(world,ui,data,false)
      }).catch(error=>{
        if(!active)return
        ui.innerHTML='<section class="notice"><p></p><button>다시 시도</button><a href="/">처음으로</a></section>'
        ui.querySelector('p')!.textContent=error.message
        ui.querySelector('button')!.onclick=route
      })
    }else if(location.pathname==='/receive'){
      let data:SceneData
      try{data=decode(location.hash)}catch{
        world.reset(1,'locked')
        ui.innerHTML='<section class="notice">'+invalid+'<a href="/">처음으로</a></section>'
        return
      }
      cleanup=receive(world,ui,data,drafts.has(history.state?.preview))
    }else home(world,ui)
  }
  document.addEventListener('click',e=>{
    const a=(e.target as Element).closest('a')
    if(!a || e.ctrlKey || e.metaKey || e.shiftKey || a.origin!==location.origin)return
    e.preventDefault()
    history.pushState(null,'',a.href)
    route()
  })
  window.addEventListener('beforeunload',e=>{
    if(dirty){e.preventDefault();e.returnValue=true}
  })
  window.addEventListener('popstate',route)
  route()
}
boot()
