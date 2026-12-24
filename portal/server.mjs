import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {validate} from './validate.mjs';
const root=path.dirname(fileURLToPath(import.meta.url));
const dataDir=path.resolve(process.env.PORTAL_STORAGE||path.join(root,'storage'));
const dataFile=path.join(dataDir,'portal.json'),dist=path.join(dataDir,'public');
fs.mkdirSync(dataDir,{recursive:true});if(!fs.existsSync(dataFile))fs.copyFileSync(path.join(root,'data/portal.json'),dataFile);
const build=(data,out)=>execFileSync(process.execPath,[path.join(root,'build.mjs')],{env:{...process.env,PORTAL_DATA:data,PORTAL_DIST:out},stdio:'pipe'});
build(dataFile,dist);
const user=process.env.ADMIN_USER||'admin',pw=process.env.ADMIN_PASSWORD||'',adminEnabled=pw.length>=16;
const csrf=crypto.randomBytes(32).toString('hex'),hash=s=>crypto.createHash('sha256').update(s).digest(),version=()=>hash(fs.readFileSync(dataFile)).toString('hex');
const equal=(a,b)=>crypto.timingSafeEqual(hash(a),hash(b));
const basic=req=>{if(!adminEnabled)return false;const auth=req.headers.authorization||'';if(!auth.startsWith('Basic '))return false;try{return equal(Buffer.from(auth.slice(6),'base64').toString('utf8'),user+':'+pw)}catch{return false}};
const MIME={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.xml':'application/xml; charset=utf-8','.txt':'text/plain; charset=utf-8'};
const send=(res,code,body,type='text/plain; charset=utf-8',extra={})=>{res.writeHead(code,{'Content-Type':type,'X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin','X-Frame-Options':'DENY',...extra});res.end(body)};
const j=(res,code,body)=>send(res,code,JSON.stringify(body),'application/json; charset=utf-8',{'Cache-Control':'no-store'});
let updating=false;
const server=http.createServer(async(req,res)=>{try{
let pathname;try{pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname)}catch{return send(res,400,'Caminho inválido')}
if(pathname==='/api/health')return j(res,200,{status:'ok',version:'0.2.0'});
if(pathname==='/admin'||pathname.startsWith('/admin/')){
 if(!adminEnabled)return send(res,404,'Não encontrado');
 if(!basic(req))return send(res,401,'Autenticação necessária','text/plain',{'WWW-Authenticate':'Basic realm="Conecta Administração", charset="UTF-8"','Cache-Control':'no-store'});
 if(pathname==='/admin/api'&&req.method==='GET')return j(res,200,{data:JSON.parse(fs.readFileSync(dataFile,'utf8')),csrf,version:version()});
 if(pathname==='/admin/api'&&req.method==='POST'){
  if(!equal(req.headers['x-csrf-token']||'',csrf))return j(res,403,{error:'Sessão inválida. Recarregue.'});
  if(req.headers.origin){try{if(new URL(req.headers.origin).host!==req.headers.host)return j(res,403,{error:'Origem inválida.'})}catch{return j(res,403,{error:'Origem inválida.'})}}
  if(req.headers['if-match']!==version())return j(res,409,{error:'O conteúdo foi alterado por outra sessão. Exporte o rascunho e recarregue.'});
  if(updating)return j(res,409,{error:'Atualização em andamento.'});
  if(!req.headers['content-type']?.startsWith('application/json'))return j(res,415,{error:'Formato não suportado.'});
  let chunks=[],size=0;for await(const chunk of req){size+=chunk.length;if(size>2_000_000){return j(res,413,{error:'Conteúdo muito grande.'})}chunks.push(chunk)}
  if(updating||req.headers['if-match']!==version())return j(res,409,{error:'Conteúdo modificado. Recarregue.'});
  updating=true;const temp=path.join(dataDir,'portal.new.json'),stage=path.join(dataDir,'public.new'),backup=path.join(dataDir,'public.old');try{
   const next=validate(JSON.parse(Buffer.concat(chunks).toString('utf8')));for(const x of [...next.products,...next.brands,...next.categories])if(x.image&&!fs.existsSync(path.join(root,'imagens',x.image)))throw Error('Imagem desconhecida: '+x.image);
   fs.writeFileSync(temp,JSON.stringify(next,null,2));build(temp,stage);fs.rmSync(backup,{recursive:true,force:true});fs.renameSync(dist,backup);try{fs.renameSync(stage,dist);fs.renameSync(temp,dataFile)}catch(e){fs.rmSync(dist,{recursive:true,force:true});fs.renameSync(backup,dist);throw e}fs.rmSync(backup,{recursive:true,force:true});return j(res,200,{ok:true,version:version()});
  }catch(e){fs.rmSync(temp,{force:true});fs.rmSync(stage,{recursive:true,force:true});return j(res,400,{error:'Não foi possível salvar: '+String(e.message).slice(0,400)})}finally{updating=false}
 }
 if(req.method!=='GET'&&req.method!=='HEAD')return send(res,405,'Método não permitido');
 if(pathname==='/admin'||pathname==='/admin/')return send(res,200,fs.readFileSync(path.join(root,'admin.html')),MIME['.html'],{'Cache-Control':'no-store','X-Robots-Tag':'noindex'});
 if(pathname==='/admin/app.js')return send(res,200,fs.readFileSync(path.join(root,'admin.js')),MIME['.js'],{'Cache-Control':'no-store'});
 return send(res,404,'Não encontrado');
}
if(req.method!=='GET'&&req.method!=='HEAD')return send(res,405,'Método não permitido');
if(pathname.includes('\0')||pathname.includes('\\')||pathname.split('/').some(s=>s==='..'||s.startsWith('.')))return send(res,404,'Não encontrado');
let file=path.resolve(dist,'.'+pathname);if(file!==dist&&!file.startsWith(dist+path.sep))return send(res,404,'Não encontrado');
if(fs.existsSync(file)&&fs.statSync(file).isDirectory())file=path.join(file,'index.html');
if(!fs.existsSync(file)||!fs.statSync(file).isFile())return send(res,404,req.method==='HEAD'?'':fs.readFileSync(path.join(dist,'404.html')),MIME['.html']);
const ext=path.extname(file),cache=['.png','.jpeg','.jpg','.webp'].includes(ext)?'public,max-age=86400':'no-cache';return send(res,200,req.method==='HEAD'?'':fs.readFileSync(file),MIME[ext]||'application/octet-stream',{'Cache-Control':cache});
}catch(err){console.error('Request error:',err.message);if(!res.headersSent)send(res,500,'Erro interno.');else res.end()}});
server.listen(Number(process.env.PORT||3000),'0.0.0.0',()=>console.log('Portal iniciado; painel administrativo '+(adminEnabled?'habilitado':'desabilitado (ADMIN_PASSWORD com pelo menos 16 caracteres necessário)')));
