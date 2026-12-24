import {decode} from './scene.ts'

// Browser configuration only. Forks and previews must opt into their own database.
const production=location.origin==='https://snowfield.vercel.app'
  && !import.meta.env.VITE_SUPABASE_URL && !import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
const url=production?'https://jcqmtgzykcbjzcmgpttl.supabase.co':import.meta.env.VITE_SUPABASE_URL?.replace(/\/$/,'')
const key=production?'sb_publishable_qVHcLsLFr9Q2WVCAx37qYQ_11iKgehA':import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
export const enabled=Boolean(url && key?.startsWith('sb_publishable_'))
const validId=/^[0-9a-f]{32}$/

async function rpc(name:string,args:Record<string,string>){
  if(!enabled)throw new Error('짧은 링크 연결 설정을 확인해 주세요.')
  const controller=new AbortController()
  const timeout=setTimeout(()=>controller.abort(),10000)
  try{
    const response=await fetch(url+'/rest/v1/rpc/'+name,{
      method:'POST',headers:{apikey:key,'Content-Type':'application/json'},
      body:JSON.stringify(args),signal:controller.signal,referrerPolicy:'no-referrer'
    })
    if(!response.ok){
      const problem=await response.json().catch(()=>null)
      if(problem?.message==='snow_limit')throw new RangeError('저장 한도에 도달했어요. 나중에 다시 시도하거나 긴 링크를 복사해 주세요.')
      throw new Error('RPC failed')
    }
    return await response.json() as unknown
  }catch(error){
    if(error instanceof RangeError)throw error
    throw new Error('눈밭에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.')
  }finally{clearTimeout(timeout)}
}
export async function saveLink(longUrl:string){
  const id=await rpc('snow_save_v1',{p_data:new URL(longUrl).hash.slice(6)})
  if(typeof id!=='string'||!validId.test(id))throw new Error('짧은 링크를 만들지 못했어요.')
  return location.origin+'/s/'+id
}
export async function readLink(id:string){
  if(!validId.test(id))throw new Error('잘못된 눈밭 주소예요.')
  const payload=await rpc('snow_read_v1',{p_id:id})
  if(typeof payload!=='string')throw new Error('눈밭을 찾을 수 없어요.')
  try{return decode('#data='+payload)}catch{throw new Error('손상된 눈밭 링크예요.')}
}
