// Official Mercado Livre read-only integration. Never send affiliate URLs or API credentials to third parties.
import fs from 'node:fs';
import path from 'node:path';
const API='https://api.mercadolibre.com';
const bad=(msg,status=400)=>Object.assign(Error(msg),{status});
const allowed=new Set(['meli.la','mercadolivre.com.br','www.mercadolivre.com.br','produto.mercadolivre.com.br']);
const text=(v,max=500)=>typeof v==='string'?v.trim().slice(0,max):'';
const finite=(n,min,max)=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max?n:null;
export function marketUrl(s){let u;try{u=new URL(s)}catch{throw bad('Cole um link válido do Mercado Livre.')}if(u.protocol!=='https:'||!allowed.has(u.hostname)||u.username||u.password||u.port)throw bad('Use apenas links HTTPS oficiais do Mercado Livre.');return u}
export function itemId(u){u=marketUrl(u);const id=/^\/(MLB)-?(\d{6,14})(?:-|\/|$)/i.exec(u.pathname);if(id&&u.hostname!=='meli.la')return 'MLB'+id[2];const q=u.searchParams.get('item_id')||u.searchParams.get('wid');return q&&/^MLB\d{6,14}$/i.test(q)&&u.hostname!=='meli.la'?q.toUpperCase():null}
export async function resolveItem(link,fetcher=fetch){
 let u=marketUrl(link);for(let i=0;i<5;i++){
  const id=itemId(u.href);if(id)return id;
  if(u.hostname!=='meli.la')break; // Social/catalog pages are not a reliable item identity; no HTML scraping.
  let res;try{res=await fetcher(u,{method:'GET',redirect:'manual',signal:AbortSignal.timeout(8000)});}catch{throw bad('Não foi possível resolver o link curto. Cole também o link direto do anúncio.')}
  await res.body?.cancel();const loc=res.headers.get('location');if(![301,302,303,307,308].includes(res.status)||!loc)break;
  u=marketUrl(new URL(loc,u).href);
 }
 return null;
}
export function imageUrl(v){try{const u=new URL(v);return u.protocol==='https:'&&(u.hostname==='mlstatic.com'||u.hostname.endsWith('.mlstatic.com'))&&!u.username&&!u.password&&!u.port&&u.href.length<2048?u.href:''}catch{return ''}}
export function snapshot(item,description,reviews,now=new Date()){
 if(!/^MLB\d{6,14}$/.test(item?.id)||!item.title)throw bad('O Mercado Livre não retornou um anúncio válido.');
 const attributes=Object.fromEntries((item.attributes||[]).filter(a=>a&&text(a.name,100)&&text(a.value_name,250)).slice(0,40).map(a=>[text(a.name,100),text(a.value_name,250)]));
 const images=[...new Set((item.pictures||[]).map(p=>imageUrl(p.secure_url||p.url)).filter(Boolean))].slice(0,12);
 const rating=finite(reviews?.rating_average,0,5),count=finite(reviews?.paging?.total,1,1e8);
 const price=item.currency_id==='BRL'&&item.status==='active'?finite(item.price,0.01,1e8):null;
 let category='outros';for(const [re,k] of [[/gabinete|armário.*banheiro/i,'gabinetes'],[/torneira|misturador/i,'torneiras'],[/cuba/i,'cubas'],[/espelho/i,'espelhos'],[/painel|ripado/i,'paineis'],[/rodap[ée]/i,'rodapes']])if(re.test(item.title)){category=k;break}
 const sourceUrl=marketUrl(item.permalink||'https://produto.mercadolivre.com.br/MLB-'+item.id.slice(3)).href;
 if(itemId(sourceUrl)!==item.id)throw bad('O endereço retornado não corresponde ao anúncio.');
 return {externalId:item.id,name:text(item.title,200),category,sourceUrl,description:text(description?.plain_text,12000),attributes,images,price,rating:count&&rating!==null?rating:null,reviewCount:count&&rating!==null?Math.floor(count):null,active:item.status==='active',observedAt:now.toISOString()};
}
export function marketplace(dir,env=process.env,fetcher=fetch){
 const file=path.join(dir,'market-token.json');let auth,renewing;
 try{auth=JSON.parse(fs.readFileSync(file,'utf8'))}catch{}
 function credentials(){return !!(env.ML_ACCESS_TOKEN||auth?.access_token||((auth?.refresh_token||env.ML_REFRESH_TOKEN)&&env.ML_CLIENT_ID&&env.ML_CLIENT_SECRET))}
 async function token(force=false){
  if(!credentials())throw bad('Conexão à API ainda não configurada. Configure as credenciais próprias do Conecta na hospedagem.',503);
  if(!force&&auth?.access_token&&Date.now()<auth.expiresAt-60000)return auth.access_token;
  const refresh=auth?.refresh_token||env.ML_REFRESH_TOKEN;
  if(!refresh||!env.ML_CLIENT_ID||!env.ML_CLIENT_SECRET){if(!force&&env.ML_ACCESS_TOKEN)return env.ML_ACCESS_TOKEN;throw bad('Autorização da API expirada. É necessário renovar a conexão.',503)}
  if(!renewing)renewing=(async()=>{
   const res=await fetcher(API+'/oauth/token',{method:'POST',redirect:'error',signal:AbortSignal.timeout(12000),headers:{'Content-Type':'application/x-www-form-urlencoded',Accept:'application/json'},body:new URLSearchParams({grant_type:'refresh_token',client_id:env.ML_CLIENT_ID,client_secret:env.ML_CLIENT_SECRET,refresh_token:refresh})});
   if(!res.ok)throw bad('Não foi possível renovar a autorização da API.',503);
   const v=await res.json();if(!v.access_token||!v.refresh_token||!Number.isFinite(v.expires_in))throw bad('Resposta de autorização incompleta.',503);
   const next={access_token:v.access_token,refresh_token:v.refresh_token,expiresAt:Date.now()+v.expires_in*1000};const tmp=file+'.tmp';fs.writeFileSync(tmp,JSON.stringify(next),{mode:0o600});fs.renameSync(tmp,file);auth=next;return auth.access_token;
  })().finally(()=>renewing=null);
  return renewing;
 }
 async function get(route,optional=false){
  let t=await token(),res;const request=()=>fetcher(API+route,{redirect:'error',signal:AbortSignal.timeout(12000),headers:{Authorization:'Bearer '+t,Accept:'application/json'}});
  try{res=await request();if(res.status===401){await res.body?.cancel();t=await token(true);res=await request()}}catch(e){if(optional)return null;if(e.status)throw e;throw bad('API do Mercado Livre indisponível. Tente novamente.',503)}
  if(!res.ok){await res.body?.cancel();if(optional)return null;throw bad('A API não liberou os dados deste anúncio (HTTP '+res.status+'). Confirme as permissões e o link.',422)}
  return res.json();
 }
 async function preview(link,direct=''){
  if(!credentials())throw bad('Conexão à API ainda não configurada. Configure a autorização própria do Conecta.',503);
  const id=direct?itemId(direct):await resolveItem(link,fetcher);
  if(!id)throw bad('O link abre uma página de catálogo ou perfil. Cole também o link direto do anúncio (MLB-…).',422);
  const item=await get('/items/'+id);if(item.id!==id)throw bad('A identidade do anúncio não foi confirmada.',422);
  const [desc,reviews]=await Promise.all([get('/items/'+id+'/description',true),get('/reviews/item/'+id+'?limit=1',true)]);
  return snapshot(item,desc,reviews);
 }
 return {preview,credentials};
}
