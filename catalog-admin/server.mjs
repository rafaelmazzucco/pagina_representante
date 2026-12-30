import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {marketplace} from './market.mjs';
import {openCatalog,isPublicProduct,publicAffiliateUrl,BATHROOM_CATEGORIES} from './store.mjs';
import {publicRoute} from './public.mjs';
import {backupBeforeMigration} from './backup.mjs';
import {calibrationOverview,productCalibration} from './indice.mjs';
const root=path.dirname(fileURLToPath(import.meta.url)),production=process.env.NODE_ENV==='production';
const user=process.env.ADMIN_USER||'admin',password=process.env.ADMIN_PASSWORD||'',origin=process.env.ADMIN_ORIGIN||'';
if(password.length<16)throw Error('Defina ADMIN_PASSWORD com pelo menos 16 caracteres.');
if(production&&(!process.env.CATALOG_STORAGE||!path.isAbsolute(process.env.CATALOG_STORAGE)||!/^https:\/\/[^/]+$/.test(origin)))throw Error('Produção exige CATALOG_STORAGE absoluto e ADMIN_ORIGIN HTTPS sem barra final.');
const dir=path.resolve(process.env.CATALOG_STORAGE||path.join(root,'storage'));if(production&&(dir===root||dir.startsWith(root+path.sep)))throw Error('CATALOG_STORAGE deve ficar fora da pasta de deploy.');
fs.mkdirSync(dir,{recursive:true,mode:0o700});const dbFile=path.join(dir,'catalog.sqlite');backupBeforeMigration(dbFile,5);const catalog=openCatalog(dbFile);
const token=crypto.randomBytes(32).toString('hex'),digest=x=>crypto.createHash('sha256').update(String(x)).digest(),equal=(a,b)=>crypto.timingSafeEqual(digest(a),digest(b));
const attempts=new Map(),market=marketplace(dir),previews=new Map();
function send(res,code,body,type='application/json; charset=utf-8',extra={}){res.writeHead(code,{'Content-Type':type,'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: https://*.mlstatic.com; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",...(production?{'Strict-Transport-Security':'max-age=31536000'}:{}),...extra});res.end(body)}
const json=(res,code,body)=>send(res,code,JSON.stringify(body));
function auth(req,res){const key=req.socket.remoteAddress||'unknown';const t=Date.now();for(const [k,v] of attempts){if(t-v.start>60000)attempts.delete(k)}const a=attempts.get(key)||{start:t,count:0};if(a.count>=12){json(res,429,{error:'Muitas tentativas. Aguarde um minuto.'});return false}const h=req.headers.authorization||'';let ok=false;try{ok=h.startsWith('Basic ')&&equal(Buffer.from(h.slice(6),'base64').toString('utf8'),user+':'+password)}catch{}if(!ok){a.count++;attempts.set(key,a);send(res,401,'Autenticação necessária.','text/plain; charset=utf-8',{'WWW-Authenticate':'Basic realm="Conecta Catalogo", charset="UTF-8"'});return false}attempts.delete(key);return true}
async function body(req){if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))throw Object.assign(Error('Formato JSON necessário.'),{status:415});let chunks=[],n=0;for await(const chunk of req){n+=chunk.length;if(n>2_000_000)throw Object.assign(Error('Arquivo muito grande.'),{status:413});chunks.push(chunk)}return JSON.parse(Buffer.concat(chunks).toString('utf8'))}
const files={'/admin/':['index.html','text/html; charset=utf-8'],'/admin/app.js':['app.js','text/javascript; charset=utf-8'],'/admin/style.css':['style.css','text/css; charset=utf-8'],'/admin/research.js':['research.js','text/javascript; charset=utf-8'],'/admin/indice.js':['indice.js','text/javascript; charset=utf-8'],'/admin/publish.js':['publish.js','text/javascript; charset=utf-8'],'/admin/market.js':['market.js','text/javascript; charset=utf-8'],'/admin/manual.js':['manual.js','text/javascript; charset=utf-8']};
const server=http.createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://localhost'),p=u.pathname;if(p==='/health'&&['GET','HEAD'].includes(req.method))return json(res,200,{status:'ok',version:'0.8.3'});
 // DevCenter requires a notification callback even without subscribed topics.
 // This route only acknowledges delivery; it neither trusts nor processes event data.
 if(p==='/api/mercadolivre/notificacoes'){
  if(req.method==='POST'){req.resume();return json(res,200,{status:'ok'})}
  if(req.method==='GET'||req.method==='HEAD')return send(res,200,req.method==='HEAD'?'':JSON.stringify({status:'ok'}));
  return send(res,405,JSON.stringify({error:'Método não permitido.'}),'application/json; charset=utf-8',{Allow:'GET, HEAD, POST'});
 }
 if(p!=='/admin'&&!p.startsWith('/admin/')){
  if(!['GET','HEAD'].includes(req.method))return json(res,405,{error:'Método não permitido.'});
  const media=/^\/media\/([a-f0-9-]{36})\/([a-f0-9]{64})\.jpg$/.exec(p);
  if(media){const bytes=catalog.readMedia(media[1],media[2]);return bytes?send(res,200,req.method==='HEAD'?'':bytes,'image/jpeg',{'Cache-Control':'no-cache, max-age=0'}):send(res,404,'','text/plain');}
  const page=publicRoute(u,p.startsWith('/assets/')?[]:catalog.publicItems());
  return send(res,page.status||200,req.method==='HEAD'?'':page.body,page.type||'text/html; charset=utf-8',{
   'X-Robots-Tag':page.noindex?'noindex, follow':'index, follow',
   'Cache-Control':p.startsWith('/assets/')?'public, max-age=3600':'no-cache, max-age=0',
   'Referrer-Policy':'strict-origin-when-cross-origin',
   // Analytics origins are permitted only on public responses; admin keeps its original CSP.
   'Content-Security-Policy':"default-src 'self'; script-src 'self' https://*.googletagmanager.com; style-src 'self'; img-src 'self' data: https://*.mlstatic.com https://*.google-analytics.com https://*.googletagmanager.com; connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",

   ...(page.location?{Location:page.location}:{})
  });
 }
 if(!auth(req,res))return;
 if(p==='/admin'&&req.method==='GET')return send(res,302,'','text/plain',{Location:'/admin/'});
 if(files[p]&&req.method==='GET'){const [f,t]=files[p];return send(res,200,fs.readFileSync(path.join(root,'web',f)),t)}
 const privateMedia=/^\/admin\/media\/([a-f0-9-]{36})\/([a-f0-9]{64})\.jpg$/.exec(p);
 if(privateMedia&&['GET','HEAD'].includes(req.method)){const bytes=catalog.readMedia(privateMedia[1],privateMedia[2],true);return bytes?send(res,200,req.method==='HEAD'?'':bytes,'image/jpeg'):send(res,404,'','text/plain');}
 if(p==='/admin/api/market/status'&&req.method==='GET')return json(res,200,market.status());
 if(p==='/admin/api/market/oauth/callback'&&req.method==='GET'){
  // Never reflect the code, state, or API response in a browser URL or log.
  let status='error';try{status=await market.oauthFinish(u.searchParams)?'connected':'denied'}catch(e){status=e.status===403?'permissions':'error'}
  return send(res,303,'','text/plain',{Location:'/admin/?market='+status});
 }
 if(p==='/admin/api/products'&&req.method==='GET')return json(res,200,{products:catalog.list().map(p=>({...p,publiclyVisible:isPublicProduct(p)&&BATHROOM_CATEGORIES.includes(p.category)})),csrf:token});
 if(p==='/admin/api/indice'&&req.method==='GET')return json(res,200,calibrationOverview(catalog.list()));
 if(p==='/admin/api/indice/export'&&req.method==='GET')return send(res,200,JSON.stringify(calibrationOverview(catalog.list()),null,2),'application/json; charset=utf-8',{'Content-Disposition':'attachment; filename="conecta-indice-calibracao.json"'});
 const idx=/^\/admin\/api\/indice\/product\/([a-f0-9-]{36})$/.exec(p);if(idx&&req.method==='GET'){const product=catalog.get(idx[1]);return product?json(res,200,productCalibration(product)):json(res,404,{error:'Produto não encontrado.'})}
 if(p==='/admin/api/research/queue'&&req.method==='GET')return json(res,200,catalog.queue());
 if(p==='/admin/api/research/export'&&req.method==='GET')return send(res,200,JSON.stringify(catalog.queue(),null,2),'application/json; charset=utf-8',{'Content-Disposition':'attachment; filename="conecta-fila-pesquisa.json"'});
 const cur=/^\/admin\/api\/research\/product\/([a-f0-9-]{36})$/.exec(p);if(cur&&req.method==='GET'){const result=catalog.curation(cur[1]);return result?json(res,200,result):json(res,404,{error:'Produto não encontrado.'})}
 if(p==='/admin/api/export'&&req.method==='GET')return send(res,200,JSON.stringify(catalog.exportData(),null,2),'application/json; charset=utf-8',{'Content-Disposition':'attachment; filename="conecta-catalogo-backup.json"'});
 if(req.method==='POST'){
  if(!equal(req.headers['x-csrf-token']||'',token))return json(res,403,{error:'Sessão inválida. Recarregue.'});
  if(req.headers.origin&&req.headers.origin!==(origin||'http://'+req.headers.host))return json(res,403,{error:'Origem não autorizada.'});
  const payload=await body(req);
  if(p==='/admin/api/market/oauth/start')return json(res,200,{authorizationUrl:market.oauthStart()});
  if(p==='/admin/api/market/preview'){
   const link=publicAffiliateUrl(payload.url),snapshot=await market.preview(link,payload.direct||'');
   for(const [k,v] of previews)if(v.expiry<Date.now())previews.delete(k);
   if(previews.size>=30)previews.delete(previews.keys().next().value);
   const key=crypto.randomUUID();previews.set(key,{link,snapshot,expiry:Date.now()+900000});
   return json(res,200,{snapshot,key});
  }
  if(p==='/admin/api/market/import'){
   const preview=previews.get(payload.key);
   if(!preview||preview.expiry<Date.now())return json(res,409,{error:'Prévia vencida. Consulte o produto novamente.'});
   const product=catalog.importMarket(preview.snapshot,{...payload,url:preview.link});previews.delete(payload.key);
   return json(res,201,{product});
  }
  if(p==='/admin/api/manual')return json(res,201,{product:catalog.saveManual(payload)});
  const manual=/^\/admin\/api\/manual\/([a-f0-9-]{36})$/.exec(p);if(manual)return json(res,200,{product:catalog.saveManual(payload,manual[1])});
  if(p==='/admin/api/products')return json(res,201,{product:catalog.save(payload)});
  if(p==='/admin/api/research/preview')return json(res,200,catalog.previewResearch(payload));
  if(p==='/admin/api/research/import')return json(res,200,catalog.importResearch(payload.batch,payload.token));
  if(p==='/admin/api/import')return json(res,200,catalog.importPilot(payload));
  const publish=/^\/admin\/api\/products\/([a-f0-9-]{36})\/publication$/.exec(p);if(publish)return json(res,200,{product:catalog.publish(publish[1],payload)});
  const match=/^\/admin\/api\/products\/([a-f0-9-]{36})$/.exec(p);if(match)return json(res,200,{product:catalog.save(payload,match[1])});
 }
 return json(res,404,{error:'Rota não encontrada.'});
 }catch(e){console.error('Admin:',e.message);if(!res.headersSent)json(res,e.status||400,{error:e.status||!(e.code&&String(e.code).startsWith('ERR_SQLITE'))?String(e.message).slice(0,350):'Não foi possível salvar o cadastro.'});else res.end()}});
server.listen(Number(process.env.PORT||3000),process.env.HOST||'0.0.0.0',()=>console.log('Conecta catálogo: servidor disponível'));
