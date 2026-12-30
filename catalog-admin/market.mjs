// Official Mercado Livre read-only integration. Never send affiliate URLs or API credentials to third parties.
import fs from 'node:fs';
import path from 'node:path';
import {randomBytes,createHash} from 'node:crypto';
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
 const file=path.join(dir,'market-token.json'),lock=file+'.lock',callbackPath='/admin/api/market/oauth/callback';
 let renewing;
 const origin=env.ADMIN_ORIGIN||'';
 const redirectUri=/^https:\/\/[^/]+$/.test(origin)?origin+callbackPath:'';
 const configured=()=>Boolean(redirectUri&&/^\d+$/.test(env.ML_CLIENT_ID||'')&&env.ML_CLIENT_SECRET);
 function readAuth(){try{return JSON.parse(fs.readFileSync(file,'utf8'))}catch{return null}}
 function credentials(){const a=readAuth();return !!(env.ML_ACCESS_TOKEN||a?.access_token||((a?.refresh_token||env.ML_REFRESH_TOKEN)&&env.ML_CLIENT_ID&&env.ML_CLIENT_SECRET))}
 function status(){const a=readAuth();return {configured:configured(),connected:!!(a?.access_token&&a?.refresh_token),temporary:!a?.refresh_token&&!!env.ML_ACCESS_TOKEN,redirectUri:redirectUri||null}}
 function oauthStart(){
  if(!configured())throw bad('Configure ML_CLIENT_ID e ML_CLIENT_SECRET nas variáveis de ambiente da Hostinger.',503);
  const state=randomBytes(32).toString('hex'),verifier=randomBytes(48).toString('base64url'),challenge=createHash('sha256').update(verifier).digest('base64url');
  for(const name of fs.readdirSync(dir)){if(/^market-oauth-[a-f0-9]{64}\.json$/.test(name)){const f=path.join(dir,name);try{if(Date.now()-fs.statSync(f).mtimeMs>15*60000)fs.unlinkSync(f)}catch{}}}
  const pending=path.join(dir,'market-oauth-'+state+'.json');
  fs.writeFileSync(pending,JSON.stringify({verifier,expiry:Date.now()+10*60000,redirectUri}),{mode:0o600,flag:'wx'});
  const u=new URL('https://auth.mercadolivre.com.br/authorization');
  u.search=new URLSearchParams({response_type:'code',client_id:env.ML_CLIENT_ID,redirect_uri:redirectUri,state,scope:'read offline_access',code_challenge:challenge,code_challenge_method:'S256'}).toString();
  return u.href;
 }
 async function locked(fn){
  const until=Date.now()+16000;let fd;
  while(fd===undefined){try{fd=fs.openSync(lock,'wx',0o600)}catch(e){if(e.code!=='EEXIST')throw e;if(Date.now()>until)throw bad('A autorização está sendo atualizada. Tente novamente em alguns segundos.',503);try{if(Date.now()-fs.statSync(lock).mtimeMs>120000)fs.unlinkSync(lock)}catch{}await new Promise(r=>setTimeout(r,100));}}
  try{return await fn()}finally{try{fs.closeSync(fd)}finally{try{fs.unlinkSync(lock)}catch{}}}
 }
 async function exchange(params){
  let res;try{res=await fetcher(API+'/oauth/token',{method:'POST',redirect:'error',signal:AbortSignal.timeout(12000),headers:{'Content-Type':'application/x-www-form-urlencoded',Accept:'application/json'},body:new URLSearchParams({client_id:env.ML_CLIENT_ID,client_secret:env.ML_CLIENT_SECRET,...params})})}catch{throw bad('API de autorização indisponível. Tente novamente.',503)}
  if(!res.ok){await res.body?.cancel();throw bad('Não foi possível concluir a autorização. Confira a aplicação e as permissões.',503)}
  const v=await res.json();if(typeof v.access_token!=='string'||!v.access_token||typeof v.refresh_token!=='string'||!v.refresh_token||!Number.isFinite(v.expires_in)||v.expires_in<=0)throw bad('Resposta de autorização incompleta. Habilite acesso offline.',503);
  // DevCenter can require the Users permission to include write. A coarse OAuth
  // scope is not the application's operating policy: request read/offline, and
  // restrict authenticated resource calls below to catalog GET routes only.
  if(typeof v.scope==='string'&&!v.scope.trim().split(/\s+/).includes('read'))throw bad('A autorização não inclui leitura. Confira as permissões.',403);
  const next={access_token:v.access_token,refresh_token:v.refresh_token,expiresAt:Date.now()+Math.min(v.expires_in,86400)*1000};
  const tmp=file+'.'+randomBytes(8).toString('hex')+'.tmp';
  try{fs.writeFileSync(tmp,JSON.stringify(next),{mode:0o600,flag:'wx'});fs.renameSync(tmp,file)}finally{try{fs.unlinkSync(tmp)}catch{}}
  return next.access_token;
 }
 async function oauthFinish(params){
  if(!configured())throw bad('Aplicação não configurada.',503);
  const state=params.get('state')||'';
  if(!/^[a-f0-9]{64}$/.test(state))throw bad('Autorização inválida ou expirada.',400);
  const pending=path.join(dir,'market-oauth-'+state+'.json');let request;
  try{request=JSON.parse(fs.readFileSync(pending,'utf8'));fs.unlinkSync(pending)}catch{throw bad('Autorização inválida ou já utilizada.',400)}
  if(!request||Date.now()>request.expiry||request.redirectUri!==redirectUri)throw bad('Autorização expirada. Inicie novamente.',400);
  if(params.has('error'))return false;
  const code=params.get('code');if(!code||code.length>2048)throw bad('Código de autorização não recebido.',400);
  await locked(()=>exchange({grant_type:'authorization_code',code,redirect_uri:redirectUri,code_verifier:request.verifier}));return true;
 }
 async function token(rejected=null){
  if(!credentials())throw bad('Conexão à API ainda não configurada. Configure as credenciais próprias do Conecta na hospedagem.',503);
  const a=readAuth();if(a?.access_token&&a.access_token!==rejected&&Date.now()<a.expiresAt-60000)return a.access_token;
  if(!a?.refresh_token&&!env.ML_REFRESH_TOKEN){if(!rejected&&env.ML_ACCESS_TOKEN)return env.ML_ACCESS_TOKEN;throw bad('Autorização da API expirada. É necessário renovar a conexão.',503)}
  if(!env.ML_CLIENT_ID||!env.ML_CLIENT_SECRET)throw bad('Credenciais da aplicação não configuradas.',503);
  if(!renewing)renewing=locked(async()=>{
    const current=readAuth();if(current?.access_token&&current.access_token!==rejected&&Date.now()<current.expiresAt-60000)return current.access_token;
    return exchange({grant_type:'refresh_token',refresh_token:current?.refresh_token||env.ML_REFRESH_TOKEN});
  }).finally(()=>renewing=null);
  return renewing;
 }
 async function get(route,optional=false){
  // Fail closed even if the granted OAuth token includes broader capabilities.
  if(!/^\/items\/MLB\d{6,14}(?:\/description)?$/.test(route)&&!/^\/reviews\/item\/MLB\d{6,14}\?limit=1$/.test(route))throw bad('Consulta fora do catálogo permitido.',403);
  let t=await token(),res;const request=()=>fetcher(API+route,{method:'GET',redirect:'error',signal:AbortSignal.timeout(12000),headers:{Authorization:'Bearer '+t,Accept:'application/json'}});
  try{res=await request();if(res.status===401){await res.body?.cancel();t=await token(t);res=await request()}}catch(e){if(optional)return null;if(e.status)throw e;throw bad('API do Mercado Livre indisponível. Tente novamente.',503)}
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
 return {preview,credentials,status,oauthStart,oauthFinish};
}
