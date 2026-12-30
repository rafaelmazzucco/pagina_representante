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
const validMLB=v=>typeof v==='string'&&/^MLB\d{6,14}$/i.test(v)?v.toUpperCase():null;
export function marketTarget(link){
 const u=marketUrl(link);if(u.hostname==='meli.la')return {item:null,catalog:null,userProduct:null};
 const direct=/^\/(MLB)-?(\d{6,14})(?:-|\/|$)/i.exec(u.pathname),catalog=validMLB(/\/p\/(MLB\d{6,14})(?:\/|$)/i.exec(u.pathname)?.[1]);
 const userProduct=/\/up\/(MLBU\d{1,14})(?:\/|$)/i.exec(u.pathname)?.[1]?.toUpperCase()||null;
 const candidates=new Set();if(direct)candidates.add('MLB'+direct[2]);
 // Marketplace links can put the selected offer in the query, fragment or PDP filters.
 const fragment=new URLSearchParams(u.hash.slice(1).replace(/^\?/,''));for(const params of [u.searchParams,fragment]){
  for(const key of ['item_id','wid'])for(const value of params.getAll(key)){const id=validMLB(value);if(id)candidates.add(id)}
  for(const filter of params.getAll('pdp_filters')){for(const part of filter.split('|')){const id=validMLB(/^item_id:(MLB\d{6,14})$/i.exec(part.trim())?.[1]);if(id)candidates.add(id)}}
 }
 if(candidates.size>1)throw bad('O endereço contém anúncios diferentes. Copie novamente o link do produto.');
 return {item:[...candidates][0]||null,catalog,userProduct};
}
export function itemId(u){return marketTarget(u).item}
export async function resolveTarget(link,fetcher=fetch){
 let u=marketUrl(link);for(let i=0;i<5;i++){
  const target=marketTarget(u.href);if(target.item||target.catalog||target.userProduct)return target;
  if(u.hostname!=='meli.la')break; // Social pages do not identify a specific product; no scraping.
  let res;try{res=await fetcher(u,{method:'GET',redirect:'manual',signal:AbortSignal.timeout(8000)});}catch{throw bad('Não foi possível resolver o link curto. Cole também o endereço do produto.')}
  await res.body?.cancel();const loc=res.headers.get('location');if(![301,302,303,307,308].includes(res.status)||!loc)break;
  u=marketUrl(new URL(loc,u).href);
 }
 return {item:null,catalog:null,userProduct:null};
}
export async function resolveItem(link,fetcher=fetch){return (await resolveTarget(link,fetcher)).item}
export function imageUrl(v){try{const u=new URL(v);if(!['http:','https:'].includes(u.protocol)||!(u.hostname==='mlstatic.com'||u.hostname.endsWith('.mlstatic.com'))||u.username||u.password||u.port||u.href.length>=2048)return '';u.protocol='https:';return u.href}catch{return ''}}
export function snapshot(item,description,reviews,now=new Date()){
 if(!/^MLB\d{6,14}$/.test(item?.id)||!item.title)throw bad('O Mercado Livre não retornou um anúncio válido.');
 const attributes=Object.fromEntries((Array.isArray(item.attributes)?item.attributes:[]).filter(a=>a&&text(a.name,100)&&text(a.value_name,250)).slice(0,40).map(a=>[text(a.name,100),text(a.value_name,250)]));
 const images=[...new Set((Array.isArray(item.pictures)?item.pictures:[]).map(p=>imageUrl(p?.secure_url||p?.url)).filter(Boolean))].slice(0,12);
 const rating=finite(reviews?.rating_average,0,5),count=finite(reviews?.paging?.total,1,1e8);
 const price=item.currency_id==='BRL'&&item.status==='active'?finite(item.price,0.01,1e8):null;
 let category='outros';for(const [re,k] of [[/gabinete|armário.*banheiro/i,'gabinetes'],[/torneira|misturador/i,'torneiras'],[/cuba/i,'cubas'],[/espelho/i,'espelhos'],[/painel|ripado/i,'paineis'],[/rodap[ée]/i,'rodapes']])if(re.test(item.title)){category=k;break}
 let sourceUrl=marketUrl(item.permalink||'https://produto.mercadolivre.com.br/MLB-'+item.id.slice(3)).href;
 const target=marketTarget(sourceUrl);
 if(target.item!==item.id){
  if(!target.item&&((target.catalog&&target.catalog===item.catalog_product_id)||(target.userProduct&&target.userProduct===item.user_product_id)))sourceUrl='https://produto.mercadolivre.com.br/MLB-'+item.id.slice(3);
  else throw bad('O endereço retornado não corresponde ao anúncio.');
 }
 return {externalId:item.id,idType:'item',name:text(item.title,200),category,sourceUrl,description:text(description?.plain_text,12000),attributes,images,price,rating:count&&rating!==null?rating:null,reviewCount:count&&rating!==null?Math.floor(count):null,active:item.status==='active',observedAt:now.toISOString()};
}
// Catalog products have their own identity; never store their ID as an offer ID.
export function catalogSnapshot(product,reviews,{allowWinnerPrice=true,now=new Date()}={}){
 const id=validMLB(product?.id),name=text(product?.name,200);if(!id||!name)throw bad('O Mercado Livre não retornou um produto de catálogo válido.');
 let category='outros';for(const [re,k] of [[/gabinete|armário.*banheiro/i,'gabinetes'],[/torneira|misturador/i,'torneiras'],[/cuba/i,'cubas'],[/espelho/i,'espelhos'],[/painel|ripado/i,'paineis'],[/rodap[ée]/i,'rodapes']])if(re.test(name)){category=k;break}
 const attributes=Object.fromEntries((Array.isArray(product.attributes)?product.attributes:[]).filter(a=>a&&text(a.name,100)&&text(a.value_name,250)).slice(0,40).map(a=>[text(a.name,100),text(a.value_name,250)]));
 const images=[...new Set((Array.isArray(product.pictures)?product.pictures:[]).map(p=>imageUrl(p?.secure_url||p?.url)).filter(Boolean))].slice(0,12);
 const winner=product.buy_box_winner,active=product.status==='active';
 const price=active&&allowWinnerPrice&&validMLB(winner?.item_id)&&winner.currency_id==='BRL'?finite(winner.price,0.01,1e8):null;
 const rating=finite(reviews?.rating_average,0,5),count=finite(reviews?.paging?.total,1,1e8);
 const desc=product.short_description,description=desc&&!/html/i.test(desc.type||'')?text(desc.content,12000):'';
 let sourceUrl='https://www.mercadolivre.com.br/p/'+id;
 try{if(marketTarget(product.permalink).catalog===id)sourceUrl=marketUrl(product.permalink).href}catch{}
 return {externalId:id,idType:'catalog_product_page',name,category,sourceUrl,description,attributes,images,price,priceSource:price===null?null:'catalog_winner',rating:count&&rating!==null?rating:null,reviewCount:count&&rating!==null?Math.floor(count):null,active,observedAt:now.toISOString()};
}
function userProductSnapshot(up,now=new Date()){
 const id=up?.id,name=text(up?.name,200);if(typeof id!=='string'||!/^MLBU\d{1,14}$/.test(id)||!name)throw bad('A API não retornou um produto do vendedor válido.');
 let category='outros';for(const [re,k] of [[/gabinete|armário.*banheiro/i,'gabinetes'],[/torneira|misturador/i,'torneiras'],[/cuba/i,'cubas'],[/espelho/i,'espelhos'],[/painel|ripado/i,'paineis'],[/rodap[ée]/i,'rodapes']])if(re.test(name)){category=k;break}
 const attributes=Object.fromEntries((Array.isArray(up.attributes)?up.attributes:[]).filter(a=>a&&text(a.name,100)).slice(0,40).map(a=>[text(a.name,100),text(a.value_name||(Array.isArray(a.values)?a.values.map(v=>text(v?.name,100)).filter(Boolean).join(', '):''),250)]).filter(([,v])=>v));
 const images=[...new Set((Array.isArray(up.pictures)?up.pictures:[]).map(p=>imageUrl(p?.secure_url||p?.url)).filter(Boolean))].slice(0,12);
 // No offer was identified: use product data only; leave price/availability unconfirmed.
 return {externalId:id,idType:'user_product_page',name,category,sourceUrl:'https://www.mercadolivre.com.br/up/'+id,description:'',attributes,images,price:null,rating:null,reviewCount:null,active:null,observedAt:now.toISOString()};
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
  if(!/^\/items\/MLB\d{6,14}(?:\/description)?$/.test(route)&&!/^\/products\/MLB\d{6,14}$/.test(route)&&!/^\/user-products\/MLBU\d{1,14}$/.test(route)&&!/^\/reviews\/item\/MLB\d{6,14}\?limit=1$/.test(route))throw bad('Consulta fora do catálogo permitido.',403);
  let t=await token(),res;const request=()=>fetcher(API+route,{method:'GET',redirect:'error',signal:AbortSignal.timeout(12000),headers:{Authorization:'Bearer '+t,Accept:'application/json'}});
  try{res=await request();if(res.status===401){await res.body?.cancel();t=await token(t);res=await request()}}catch(e){if(optional)return null;if(e.status)throw e;throw bad('API do Mercado Livre indisponível. Tente novamente.',503)}
  if(!res.ok){await res.body?.cancel();if(optional)return null;throw bad('A API não liberou os dados deste anúncio (HTTP '+res.status+'). Confirme as permissões e o link.',422)}
  return res.json();
 }
 async function preview(link,direct=''){
  if(!credentials())throw bad('Conexão à API ainda não configurada. Configure a autorização própria do Conecta.',503);
  const target=direct?marketTarget(direct):await resolveTarget(link,fetcher);
  if(!target.item&&!target.catalog&&!target.userProduct)throw bad('Este endereço não identifica um produto. Abra a página intermediária, clique em Ir para produto e copie o endereço completo do navegador (anúncio ou catálogo).',422);
  if(target.item){
   const item=await get('/items/'+target.item,!!(target.catalog||target.userProduct));
   if(item){
    if(item.id!==target.item)throw bad('A identidade do anúncio não foi confirmada.',422);
    if(target.userProduct&&item.user_product_id!==target.userProduct)throw bad('O anúncio não foi confirmado como pertencente ao produto do vendedor. Confira o endereço.',422);
    if(target.catalog&&item.catalog_product_id!==target.catalog)throw bad('O anúncio selecionado não foi confirmado como pertencente ao produto do catálogo. Confira o endereço.',422);
    const [desc,reviews]=await Promise.all([get('/items/'+target.item+'/description',true),get('/reviews/item/'+target.item+'?limit=1',true)]);
    return snapshot(item,desc,reviews);
   }
   // If the chosen offer cannot be read, the catalog may still supply product details.
   // Never show the price of a different offer in this fallback.
  }
  if(target.userProduct){const up=await get('/user-products/'+target.userProduct);if(up?.id!==target.userProduct)throw bad('A identidade do produto do vendedor não foi confirmada.',422);return userProductSnapshot(up)}
  const product=await get('/products/'+target.catalog);
  if(product?.id!==target.catalog)throw bad('A identidade do produto de catálogo não foi confirmada.',422);
  const reviews=await get('/reviews/item/'+target.catalog+'?limit=1',true);
  return catalogSnapshot(product,reviews,{allowWinnerPrice:!target.item});
 }
 return {preview,credentials,status,oauthStart,oauthFinish};
}
