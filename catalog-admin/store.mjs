import {DatabaseSync} from 'node:sqlite';
import {randomUUID,createHash} from 'node:crypto';
import {imageUrl} from './market.mjs';
import {analyzeCuration,buildQueue,validIdentity,exactMarketUrl,REVIEW_SCOPES} from './curation.mjs';
export const CATEGORIES=['gabinetes','cubas','torneiras','espelhos','paineis','rodapes','outros'];
export const BATHROOM_CATEGORIES=['gabinetes','cubas','torneiras','espelhos'];
export const STATUS=['pesquisa','revisao','conferido','arquivado'];
export const CRITERIA=Object.freeze({material:20,custo_beneficio:15,avaliacoes:40,funcionalidade:10,instalacao:10,logistica:5});
export const SOURCES=['indice_web','perfil_afiliado','anuncio_verificado','ficha_fabricante','manual'];
const now=()=>new Date().toISOString();
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date());
const str=(v,max=5000)=>{if(v==null)return '';if(typeof v!=='string'||v.length>max)throw Error('Texto inválido ou muito longo.');return v.trim()};
const number=(v,min,max,integer=false)=>{if(v==null||v==='')return null;if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max||(integer&&!Number.isInteger(v)))throw Error('Valor numérico fora do intervalo.');return v};
const date=(v,required=true)=>{if(!v&&!required)return null;if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||Number.isNaN(Date.parse(v))||new Date(v+'T00:00:00Z').toISOString().slice(0,10)!==v)throw Error('Data inválida.');return v};
const choice=(v,values,fallback)=>{v=v||fallback;if(!values.includes(v))throw Error('Opção inválida.');return v};
const url=(v,affiliate=false)=>{v=str(v,2048);if(!v)return '';let u;try{u=new URL(v)}catch{throw Error('URL inválida.')}if(u.protocol!=='https:'||u.username||u.password||u.port)throw Error('Use um endereço HTTPS válido.');if(affiliate&&!['meli.la','mercadolivre.com.br','www.mercadolivre.com.br'].includes(u.hostname))throw Error('Link oficial do Mercado Livre necessário.');return v};
const obj=(v)=>{if(v==null)return {};if(typeof v!=='object'||Array.isArray(v)||JSON.stringify(v).length>16000)throw Error('Especificações inválidas.');return v};
const decode=r=>r?JSON.parse(r.doc):null;
function cleanProduct(p){let name=str(p.name,200);if(!name)throw Error('Informe o nome do produto.');return {name,category:choice(p.category,CATEGORIES,'outros'),compareGroup:str(p.compareGroup,120),modelKey:str(p.modelKey,120),externalId:str(p.externalId,100),idType:str(p.idType,100),specifications:obj(p.specifications),notes:str(p.notes),technicalSource:url(p.technicalSource),technicalConfirmed:!!p.technicalConfirmed,imageRights:choice(p.imageRights,['pendente','autorizado','nao_autorizado'],'pendente'),status:choice(p.status,STATUS,'pesquisa')}}
function cleanObservation(o){return {date:date(o.date),source:choice(o.source,SOURCES,'manual'),sourceUrl:url(o.sourceUrl),price:number(o.price,0,1e8),rating:number(o.rating,0,5),reviewCount:number(o.reviewCount,0,1e8,true),soldLabel:str(o.soldLabel,120),seller:str(o.seller,200),availability:choice(o.availability,['desconhecida','disponivel','indisponivel'],'desconhecida'),reviewScope:str(o.reviewScope,500),notes:str(o.notes)}}
function cleanAffiliate(a){const link=url(a.url,true);let commission=number(a.commission,0,100);let windowHours=number(a.windowHours,24,168,true);if(windowHours!==null&&![24,168].includes(windowHours))throw Error('Janela deve ser 24h ou 7 dias.');if(!link)throw Error('Informe o link oficial de afiliado.');return {url:link,commission,windowHours,observedAt:date(a.observedAt),effectiveFrom:date(a.effectiveFrom,false),effectiveUntil:date(a.effectiveUntil,false),eligibility:choice(a.eligibility,['pendente','confirmada','inelegivel'],'pendente'),destination:choice(a.destination,['pendente','perfil_intermediario','produto'],'pendente'),commissionSource:str(a.commissionSource,500),notes:str(a.notes)}}
// Publication is a separate explicit action, unrelated to the technical review or experimental Index.
export function publicAffiliateUrl(value){
 const link=url(value,true),u=new URL(link);
 if(u.hostname==='meli.la'&&/^\/[A-Za-z0-9_-]+\/?$/.test(u.pathname)&&!u.hash)return link;
 if(['www.mercadolivre.com.br','mercadolivre.com.br'].includes(u.hostname)&&(/^\/social\/[A-Za-z0-9_.-]+(?:\/[^?#]*)?$/.test(u.pathname)||u.searchParams.has('matt_tool'))&&!u.hash)return link;
 throw Error('Cole o link oficial de afiliado gerado pelo Mercado Livre (preferencialmente meli.la).');
}
export function isPublicProduct(p,day=today()){
 const pub=p?.publication,a=p?.affiliateHistory?.[0];
 if(!pub||p.status==='arquivado'||!a||a.url!==pub.url||a.eligibility!=='confirmada'||a.effectiveFrom&&a.effectiveFrom>day||a.effectiveUntil&&a.effectiveUntil<day)return false;
 try{return publicAffiliateUrl(pub.url)===pub.url&&pub.name===p.name&&pub.category===p.category}catch{return false}
}
function validJpeg(b){
 if(b.length<20||b.length>240000||b[0]!==255||b[1]!==216||b.at(-2)!==255||b.at(-1)!==217)return false;
 let i=2;
 while(i+4<b.length){
  if(b[i++]!==255)return false;while(b[i]===255)i++;const marker=b[i++];
  if(marker===218||marker===217)return false;
  const len=b.readUInt16BE(i);if(len<2||i+len>b.length)return false;
  if([192,193,194].includes(marker)&&len>=8){const h=b.readUInt16BE(i+3),w=b.readUInt16BE(i+5);return w>0&&h>0&&w<=1600&&h<=1600}
  i+=len;
 }
 return false;
}
function cleanReview(input){
 const criteria={};for(const key of Object.keys(CRITERIA)){
  const v=input.criteria?.[key]||{},status=choice(v.status,['pendente','em_analise','documentado'],'pendente'),sourceUrl=url(v.sourceUrl),notes=str(v.notes,3000);
  if(status==='documentado'&&(!sourceUrl||!notes))throw Error('Cada critério documentado exige fonte HTTPS e evidência descritiva.');
  criteria[key]={status,sourceUrl,notes};
 }
 const conflict=choice(input.conflict,['pendente','sem_vinculo_identificado','vinculo_declarado'],'pendente'),conflictNotes=str(input.conflictNotes,3000);
 if(conflict==='vinculo_declarado'&&!conflictNotes)throw Error('Descreva o vínculo profissional/comercial declarado.');
 return {protocol:'evidencias-v0.1',date:date(input.date),criteria,conflict,conflictNotes,notes:str(input.notes,3000)};
}
export function openCatalog(filename){
 const db=new DatabaseSync(filename);db.exec(`PRAGMA foreign_keys=ON;PRAGMA journal_mode=WAL;PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS products(id TEXT PRIMARY KEY,import_key TEXT UNIQUE,revision INTEGER NOT NULL DEFAULT 1,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,doc TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS observations(seq INTEGER PRIMARY KEY AUTOINCREMENT,product_id TEXT NOT NULL REFERENCES products(id),import_key TEXT UNIQUE,recorded_at TEXT NOT NULL,doc TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS affiliate_terms(seq INTEGER PRIMARY KEY AUTOINCREMENT,product_id TEXT NOT NULL REFERENCES products(id),import_key TEXT UNIQUE,recorded_at TEXT NOT NULL,doc TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS editorial_reviews(seq INTEGER PRIMARY KEY AUTOINCREMENT,product_id TEXT NOT NULL REFERENCES products(id),import_key TEXT UNIQUE,recorded_at TEXT NOT NULL,doc TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS research_evidence(seq INTEGER PRIMARY KEY AUTOINCREMENT,product_id TEXT NOT NULL REFERENCES products(id),import_key TEXT UNIQUE,recorded_at TEXT NOT NULL,doc TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS product_media(product_id TEXT NOT NULL REFERENCES products(id),hash TEXT NOT NULL,bytes BLOB NOT NULL,PRIMARY KEY(product_id,hash));
 CREATE INDEX IF NOT EXISTS evidence_product ON research_evidence(product_id,seq);
 CREATE INDEX IF NOT EXISTS review_product ON editorial_reviews(product_id,seq);
 CREATE INDEX IF NOT EXISTS obs_product ON observations(product_id,seq);
 CREATE INDEX IF NOT EXISTS terms_product ON affiliate_terms(product_id,seq);
 PRAGMA user_version=5;`);
 const row=(id)=>db.prepare('SELECT * FROM products WHERE id=?').get(id);
 const history=(table,id)=>db.prepare('SELECT seq,recorded_at,doc FROM '+table+' WHERE product_id=? ORDER BY seq DESC').all(id).map(r=>({seq:r.seq,recordedAt:r.recorded_at,...decode(r)}));
 function get(id){const p=row(id);if(!p)return null;return {id:p.id,revision:p.revision,createdAt:p.created_at,updatedAt:p.updated_at,...decode(p),observations:history('observations',id),affiliateHistory:history('affiliate_terms',id),editorialHistory:history('editorial_reviews',id),researchEvidence:history('research_evidence',id)}}
 function list(){return db.prepare('SELECT id FROM products ORDER BY created_at,id').all().map(r=>get(r.id))}
 function transaction(fn){db.exec('BEGIN IMMEDIATE');try{let result=fn();db.exec('COMMIT');return result}catch(e){db.exec('ROLLBACK');throw e}}
 function insertHistory(table,id,doc,key=null){if(table==='affiliate_terms'&&doc.effectiveFrom&&doc.effectiveUntil&&doc.effectiveUntil<doc.effectiveFrom)throw Error('Fim de vigência anterior ao início.');db.prepare('INSERT INTO '+table+'(product_id,import_key,recorded_at,doc) VALUES(?,?,?,?)').run(id,key,now(),JSON.stringify(doc))}
 function checkConfirmed(p,observations){if(p.status==='conferido'&&(!p.technicalConfirmed||!p.technicalSource||!observations.some(o=>o.source==='anuncio_verificado'&&o.sourceUrl)))throw Error('Para marcar como conferido, confirme a ficha técnica e registre uma observação de anúncio verificado.');}
 function save(payload,id=null){return transaction(()=>{
  if(!payload||typeof payload!=='object')throw Error('Cadastro inválido.');let p=cleanProduct(payload.product||{}),old=id?row(id):null;if(id&&!old)throw Object.assign(Error('Produto não encontrado.'),{status:404});if(old&&payload.revision!==old.revision)throw Object.assign(Error('Cadastro alterado. Recarregue e tente novamente.'),{status:409});
  let observation=payload.observation?cleanObservation(payload.observation):null;
  const affiliate=payload.affiliate?cleanAffiliate(payload.affiliate):null,review=payload.review?cleanReview(payload.review):null;
  if(observation?.source==='anuncio_verificado'){
   if(payload.observation.identityConfirmed!==true||!exactMarketUrl(observation.sourceUrl,p.externalId,p.idType))throw Error('Consulta direta exige confirmar identidade e URL exata do anúncio.');
   if(observation.date>today())throw Error('Data de consulta futura.');
   const scope=choice(payload.observation.researchScope,REVIEW_SCOPES,'desconhecido');
   observation={...observation,researchScope:scope,targetExternalId:p.externalId,targetIdType:p.idType,researchOrigin:'manual-verificado-v1'};
  }
  checkConfirmed(p,[...(observation?[observation]:[]),...(old?history('observations',id):[])]);
  // Preserve the separate authorization unless the product identity/content changes.
  if(old){const previous=decode(old);if(previous.manualContent&&p.externalId===previous.externalId&&p.idType===previous.idType)p.manualContent=previous.manualContent;if(previous.marketSnapshot&&p.externalId===previous.externalId&&p.idType===previous.idType)p.marketSnapshot=previous.marketSnapshot;if(previous.publication&&['name','category','externalId','idType'].every(k=>p[k]===previous[k])&&p.status!=='arquivado')p.publication=previous.publication;}
  if(!id){id=randomUUID();db.prepare('INSERT INTO products(id,created_at,updated_at,doc) VALUES(?,?,?,?)').run(id,now(),now(),JSON.stringify(p))}else db.prepare('UPDATE products SET doc=?,updated_at=?,revision=revision+1 WHERE id=?').run(JSON.stringify(p),now(),id);
  if(observation)insertHistory('observations',id,observation);
  if(affiliate)insertHistory('affiliate_terms',id,affiliate);
  if(review)insertHistory('editorial_reviews',id,review);
  return get(id);
 })}
 function publish(id,input){return transaction(()=>{
  const old=row(id);if(!old)throw Object.assign(Error('Produto não encontrado.'),{status:404});
  if(!input||input.revision!==old.revision)throw Object.assign(Error('Cadastro alterado. Recarregue e tente novamente.'),{status:409});
  const p=decode(old);
  if(input.action==='unpublish'){delete p.publication;}
  else if(input.action==='publish'){
   if(p.status==='arquivado')throw Error('Reative o cadastro antes de publicar.');
   if(input.confirmed!==true)throw Error('Confirme o produto e o link de afiliado antes de publicar.');
   const link=publicAffiliateUrl(input.url);
   const width=number(input.width,1,1000);
   const previous=history('affiliate_terms',id)[0];
   const same=previous?.url===link;
   if(same&&(previous.effectiveUntil&&previous.effectiveUntil<today()||previous.effectiveFrom&&previous.effectiveFrom>today()||previous.eligibility==='inelegivel'))throw Error('Este link tem condição de afiliação incompatível. Registre um link ativo ou atualize as condições.');
   // No invented commissions, prices, attribution windows, ratings or destination variants.
   if(!same||previous.eligibility!=='confirmada')insertHistory('affiliate_terms',id,cleanAffiliate({
    url:link,commission:same?previous.commission:null,windowHours:same?previous.windowHours:null,
    observedAt:today(),effectiveFrom:same?previous.effectiveFrom:null,effectiveUntil:same?previous.effectiveUntil:null,eligibility:'confirmada',destination:input.destination==='produto'?'produto':input.destination==='perfil_intermediario'?'perfil_intermediario':same?previous.destination:'pendente',commissionSource:same?previous.commissionSource:'',notes:'Titular confirmou a associação do link ao produto para publicação. A atribuição de uma venda não foi testada.'
   }));
   p.publication={name:p.name,category:p.category,url:link,width,approvedDate:today()};
  }else throw Error('Ação de publicação inválida.');
  db.prepare('UPDATE products SET doc=?,updated_at=?,revision=revision+1 WHERE id=?').run(JSON.stringify(p),now(),id);
  return get(id);
 })}
 function importMarket(snapshot,input){return transaction(()=>{
  if(input.confirmed!==true)throw Error('Confirme que o anúncio corresponde ao seu link de afiliado.');
  const idType=snapshot?.idType||'item';if(!['item','catalog_product_page','user_product_page'].includes(idType)||!validIdentity(snapshot?.externalId,idType))throw Error('Identidade do produto inválida.');
  if(snapshot.active!==true&&!(idType==='user_product_page'&&snapshot.active===null&&input.publish!==true))throw Error('Disponibilidade não confirmada. Salve como rascunho e confira a oferta.');
  const link=publicAffiliateUrl(input.url),category=choice(input.category,CATEGORIES,snapshot.category),matches=list().filter(p=>p.externalId===snapshot.externalId&&p.idType===idType&&p.status!=='arquivado');
  if(matches.length>1)throw Error('Há mais de um cadastro para este anúncio. Resolva a duplicidade primeiro.');
  const previous=matches[0],id=previous?.id||randomUUID();
  const contentRights=input.contentRights===true;
  const p=previous?decode(row(id)):cleanProduct({name:snapshot.name,category,externalId:snapshot.externalId,idType,status:'pesquisa'});
  p.name=str(input.name||snapshot.name,200);if(!p.name)throw Error('Informe o nome.');
  p.category=category;p.marketSnapshot={...snapshot,images:snapshot.images.map(imageUrl).filter(Boolean),contentRights,summary:str(input.summary,1500)};
  if(contentRights)p.imageRights='autorizado';else p.imageRights='pendente';
  if(input.publish===true){
   const a=previous?.affiliateHistory?.[0],same=a?.url===link;
   if(same&&(a.eligibility==='inelegivel'||a.effectiveFrom&&a.effectiveFrom>today()||a.effectiveUntil&&a.effectiveUntil<today()))throw Error('O link está fora das condições registradas.');
   p.publication={name:p.name,category:p.category,url:link,width:previous?.publication?.width??null,approvedDate:today()};
  }else if(p.publication&&(snapshot.active!==true||p.name!==p.publication.name||p.category!==p.publication.category||p.publication.url!==link))delete p.publication;
  if(!previous)db.prepare('INSERT INTO products(id,created_at,updated_at,doc) VALUES(?,?,?,?)').run(id,now(),now(),JSON.stringify(p));else db.prepare('UPDATE products SET doc=?,updated_at=?,revision=revision+1 WHERE id=?').run(JSON.stringify(p),now(),id);
  const a=previous?.affiliateHistory?.[0];
  if(!a||a.url!==link||a.eligibility!=='confirmada')insertHistory('affiliate_terms',id,cleanAffiliate({url:link,observedAt:today(),eligibility:input.publish===true?'confirmada':'pendente',destination:'pendente',notes:'Link fornecido e associado ao anúncio pelo titular.'}));
  return get(id);
 })}
 // Uploaded photos are kept with the catalog database, outside the deploy directory.
 function readMedia(id,hash,privateAccess=false){
  const p=get(id);
  if(!p||!p.manualContent?.images.includes(hash)||(!privateAccess&&(!isPublicProduct(p)||!p.manualContent.contentRights||!BATHROOM_CATEGORIES.includes(p.category))))return null;
  return db.prepare('SELECT bytes FROM product_media WHERE product_id=? AND hash=?').get(id,hash)?.bytes||null;
 }
 function saveManual(input,id=null){return transaction(()=>{
  if(!input||typeof input!=='object'||!['draft','publish'].includes(input.action))throw Error('Cadastro inválido.');
  const old=id?row(id):null;
  if(id&&!old)throw Object.assign(Error('Produto não encontrado.'),{status:404});
  if(old&&input.revision!==old.revision)throw Object.assign(Error('Cadastro alterado. Recarregue e tente novamente.'),{status:409});
  const p=old?decode(old):cleanProduct({name:input.name,category:input.category});
  const name=str(input.name,200);if(!name)throw Error('Informe o nome do produto.');
  if(!BATHROOM_CATEGORIES.includes(input.category))throw Error('Escolha uma categoria de banheiro.');const category=input.category;
  const link=str(input.url,2048);if(link)publicAffiliateUrl(link);
  const publishing=input.action==='publish',rights=input.contentRights===true;
  if(publishing&&(!link||input.confirmed!==true))throw Error('Confirme o link de afiliado antes de publicar.');
  if(publishing&&p.status==='arquivado')throw Error('Este cadastro está arquivado. Reative-o nos dados avançados.');
  const previous=old?history('affiliate_terms',id)[0]:null,same=previous?.url===link;
  if(publishing&&same&&(previous.eligibility==='inelegivel'||previous.effectiveFrom&&previous.effectiveFrom>today()||previous.effectiveUntil&&previous.effectiveUntil<today()))throw Error('O link está fora das condições registradas.');
  if(!Array.isArray(input.images)||input.images.length>6)throw Error('Adicione até seis fotos.');
  const pending=new Map(),images=[],allowedMarket=new Set(p.marketSnapshot?.images||[]);
  let total=0;
  for(const entry of input.images){
   let key;
   if(typeof entry==='string'){
    if(allowedMarket.has(entry)&&imageUrl(entry)===entry)key=entry;
    else if(/^[a-f0-9]{64}$/.test(entry)&&old&&p.manualContent?.images.includes(entry)&&db.prepare('SELECT 1 FROM product_media WHERE product_id=? AND hash=?').get(id,entry))key=entry;
    else throw Error('Foto não pertence a este cadastro.');
   }else{
    const raw=entry?.data;
    if(typeof raw!=='string'||raw.length>330000||!(/^[A-Za-z0-9+/]+={0,2}$/.test(raw)))throw Error('Imagem inválida ou muito grande.');
    const bytes=Buffer.from(raw,'base64');
    // Browser re-encodes to JPEG. Enforce type, size and a bounded JPEG frame on the server.
    if(bytes.toString('base64')!==raw||!validJpeg(bytes))throw Error('Envie uma imagem JPEG válida de até 240 KB.');
    total+=bytes.length;if(total>1440000)throw Error('O conjunto de fotos é muito grande.');
    key=createHash('sha256').update(bytes).digest('hex');pending.set(key,bytes);
   }
   if(!images.includes(key))images.push(key);
  }
  if(publishing&&(images.length||input.description||input.summary)&&!rights)throw Error('Confirme a autorização de uso das fotos e dos textos antes de publicar.');
  const width=number(input.width,1,1000),price=number(input.price,0,1e8),prior=p.manualContent;
  let observedAt=null;
  if(price!==null){
   if(input.priceConfirmed===true)observedAt=now();
   else if(prior?.price===price&&prior.link===link)observedAt=prior.observedAt;
   else throw Error('Confirme que o preço foi consultado hoje ou deixe o campo vazio.');
  }
  const attributes=Object.fromEntries(Object.entries(obj(input.attributes)).map(([k,v])=>[str(k,100),str(v,300)]).filter(([k,v])=>k&&v));
  if(width!==null)attributes['Largura']=width+' cm';
  p.name=name;p.category=category;p.manualContent={images,contentRights:rights,description:str(input.description,10000),summary:str(input.summary,1500),attributes,price,observedAt,width,link,marketLinked:!!(p.marketSnapshot&&same&&(!prior||prior.marketLinked))};
  if(publishing)p.publication={name,category,url:link,width,approvedDate:today()};
  else delete p.publication;
  if(!old){id=randomUUID();db.prepare('INSERT INTO products(id,created_at,updated_at,doc) VALUES(?,?,?,?)').run(id,now(),now(),JSON.stringify(p))}
  else db.prepare('UPDATE products SET doc=?,updated_at=?,revision=revision+1 WHERE id=?').run(JSON.stringify(p),now(),id);
  for(const [hash,bytes] of pending)db.prepare('INSERT OR IGNORE INTO product_media(product_id,hash,bytes) VALUES(?,?,?)').run(id,hash,bytes);
  // Remove unreferenced uploads only after the new document is saved, in the same transaction.
  for(const {hash} of db.prepare('SELECT hash FROM product_media WHERE product_id=?').all(id))if(!images.includes(hash))db.prepare('DELETE FROM product_media WHERE product_id=? AND hash=?').run(id,hash);
  if(link&&(!same||publishing&&previous.eligibility!=='confirmada'))insertHistory('affiliate_terms',id,cleanAffiliate({
   url:link,commission:same?previous.commission:null,windowHours:same?previous.windowHours:null,observedAt:today(),effectiveFrom:same?previous.effectiveFrom:null,effectiveUntil:same?previous.effectiveUntil:null,eligibility:publishing?'confirmada':'pendente',destination:same?previous.destination:'pendente',commissionSource:same?previous.commissionSource:'',notes:'Link associado pelo titular, sem teste de atribuição de venda.'
  }));
  return get(id);
 })}
 function publicItems(){return list().filter(p=>isPublicProduct(p)&&BATHROOM_CATEGORIES.includes(p.category)).map(p=>{
  const c=p.manualContent,m=!c||c.marketLinked&&c.link===p.publication.url?p.marketSnapshot:null,fresh=x=>x&&Date.now()-Date.parse(x.observedAt)<=86400000&&Date.now()>=Date.parse(x.observedAt),reviewFresh=m&&Date.now()-Date.parse(m.observedAt)<=7*86400000&&Date.now()>=Date.parse(m.observedAt);
  const images=c?c.contentRights?c.images.map(x=>/^[a-f0-9]{64}$/.test(x)?'/media/'+p.id+'/'+x+'.jpg':x):[]:m?.contentRights&&p.imageRights==='autorizado'?m.images:[];
  return {id:p.id,name:p.publication.name,category:p.publication.category,url:p.publication.url,width:p.publication.width,images,description:c?(c.contentRights?c.description:''):m?.contentRights?m.description:'',descriptionSource:c?'manual':'market',attributes:c?c.attributes:m?.attributes||{},summary:c?(c.contentRights?c.summary:''):m?.summary||'',price:c?.price!=null?(c.link===p.publication.url&&fresh(c)?c.price:null):fresh(m)?m.price:null,rating:reviewFresh?m.rating:null,reviewCount:reviewFresh?m.reviewCount:null,observedAt:c?.price!=null?c.observedAt:m?.observedAt||null,...(c?.price==null&&m?.priceSource==='catalog_winner'?{priceSource:'catalog_winner'}:{})};
 }).sort((a,b)=>a.category.localeCompare(b.category)||a.name.localeCompare(b.name,'pt-BR'));}
 function importPilot(input){if(!input||!Array.isArray(input.observacoes)||input.observacoes.length>1000||!input.observacoes.length)throw Error('Selecione um JSON de pesquisa Conecta com observacoes.');return transaction(()=>{
  let added=0,skipped=0,extra=0;
  for(const o of input.observacoes){if(o.marketplace!=='mercado_livre')throw Error('Apenas Mercado Livre nesta etapa.');const key=str(o.observacao_id,160);if(!key)throw Error('Observação sem identificador.');let existing=db.prepare('SELECT id FROM products WHERE import_key=?').get(key),id=existing?.id;
   if(!existing){id=randomUUID();let p=cleanProduct({name:o.nome_curto,category:o.categoria,compareGroup:o.grupo_comparavel,modelKey:o.grupo_modelo_preliminar,externalId:o.identificador_externo,idType:o.tipo_identificador,specifications:o.especificacoes_declaradas,notes:o.pendencias_tecnicas,technicalSource:o.prova_fabricante_url,status:'pesquisa'});
    db.prepare('INSERT INTO products(id,import_key,created_at,updated_at,doc) VALUES(?,?,?,?,?)').run(id,key,now(),now(),JSON.stringify(p));
    insertHistory('observations',id,cleanObservation({date:o.consulta_em,source:'indice_web',sourceUrl:o.url_fonte,price:o.preco_observado_brl,rating:o.avaliacao_observada,reviewCount:o.quantidade_avaliacoes_observada,reviewScope:o.escopo_avaliacoes,notes:o.origem}),key+':index');added++;
   }else skipped++;
   const v=o.validacao_afiliado;if(v){const k=key+':profile:'+date(v.date);
    if(!db.prepare('SELECT 1 FROM observations WHERE import_key=?').get(k)){insertHistory('observations',id,cleanObservation({date:v.date,source:'perfil_afiliado',sourceUrl:v.link,price:v.price,rating:v.rating,soldLabel:v.soldLabel,seller:v.seller,notes:v.notes,reviewScope:'quantidade de avaliações não exibida na captura'}),k);extra++;if(existing)db.prepare('UPDATE products SET revision=revision+1,updated_at=? WHERE id=?').run(now(),id)}
    if(!db.prepare('SELECT 1 FROM affiliate_terms WHERE import_key=?').get(k)){insertHistory('affiliate_terms',id,cleanAffiliate({url:v.link,commission:v.commission,windowHours:v.windowHours,observedAt:v.date,eligibility:'pendente',destination:'perfil_intermediario',commissionSource:'percentual informado pelo titular da conta',notes:'Destino intermediário confirmado por captura fornecida. Atribuição de venda ainda não testada.'}),k);if(existing)db.prepare('UPDATE products SET revision=revision+1,updated_at=? WHERE id=?').run(now(),id)}
   }
  }return {added,skipped,extra,total:list().length}
 })}
 function previewResearch(input){
  if(!input||input.schema!=='conecta-pesquisa-v1'||!Array.isArray(input.records)||!input.records.length||input.records.length>500)throw Error('Arquivo inválido. Use um lote conecta-pesquisa-v1 de 1 a 500 registros.');
  const products=list(),seen=new Set(),rows=[],pending=[];
  for(const [index,r] of input.records.entries()){
   try{
    if(!r||typeof r!=='object'||Array.isArray(r))throw Error('Registro inválido.');
    if(!validIdentity(r.externalId,r.idType))throw Error('Identificador ou tipo inválido.');
    const matches=products.filter(p=>p.externalId===r.externalId&&p.idType===r.idType&&p.status!=='arquivado'&&(!r.productId||p.id===r.productId));
    if(matches.length!==1)throw Error(matches.length?'Mais de um cadastro corresponde. Informe productId da fila.':'Cadastro correspondente não encontrado ou arquivado.');
    const p=matches[0],d=date(r.date);if(d>today())throw Error('Data de consulta futura.');
    let doc,table;
    if(r.kind==='market'){
     if(!['indice_web','anuncio_verificado'].includes(r.source))throw Error('Origem de mercado inválida.');
     if(!exactMarketUrl(r.sourceUrl,r.externalId,r.idType))throw Error('A URL deve corresponder ao ID e ao tipo de produto do Mercado Livre.');
     const notes=str(r.notes,3000);if(!notes)throw Error('Descreva a consulta e a origem das informações.');
     if(r.source==='anuncio_verificado'&&r.identityConfirmed!==true)throw Error('Consulta direta exige confirmação explícita da identidade do anúncio.');
     const researchScope=choice(r.reviewScope,REVIEW_SCOPES,'desconhecido');
     doc={...cleanObservation({...r,reviewScope:r.source==='indice_web'?'desconhecido':researchScope,availability:r.source==='indice_web'?'desconhecida':r.availability,notes}),researchScope:r.source==='indice_web'?'desconhecido':researchScope,researchOrigin:'lote-v1',targetExternalId:r.externalId,targetIdType:r.idType};
     if(doc.price==null&&doc.rating==null&&doc.reviewCount==null&&doc.availability==='desconhecida'&&!doc.seller)throw Error('Nenhuma informação de mercado registrada.');
     table='observations';
    }else if(r.kind==='technical'){
     const criterion=str(r.criterion,40);if(!['material','funcionalidade','instalacao'].includes(criterion))throw Error('Ficha técnica deve se referir a material, funcionalidade ou instalação.');
     const sourceUrl=url(r.sourceUrl),summary=str(r.summary,1000),matchNotes=str(r.matchNotes,1000),modelReference=str(r.modelReference,200);
     if(!sourceUrl||!summary||!matchNotes||!modelReference)throw Error('Informe fonte, evidência, referência e ressalva de correspondência.');
     const matchLevel=choice(r.matchLevel,['candidato','codigo_coincidente'],'candidato');
     doc={date:d,source:'ficha_fabricante',sourceUrl,criterion,summary,modelReference,matchLevel,matchNotes,reviewState:'pendente',targetExternalId:r.externalId,targetIdType:r.idType};table='research_evidence';
    }else throw Error('Tipo de registro não reconhecido.');
    // Content-addressed: repeat import of the same normalized evidence is a no-op.
    const key='research:'+createHash('sha256').update(JSON.stringify([p.id,table,doc])).digest('hex');
    const duplicate=seen.has(key)||!!db.prepare('SELECT 1 FROM '+table+' WHERE import_key=?').get(key);seen.add(key);
    rows.push({index:index+1,productId:p.id,name:p.name,externalId:p.externalId,kind:r.kind,sourceUrl:doc.sourceUrl,description:r.kind==='technical'?doc.summary:('Consulta '+doc.date+' · '+doc.source),status:duplicate?'duplicado':'novo'});
    if(!duplicate)pending.push({key,id:p.id,table,doc,revision:p.revision});
   }catch(e){rows.push({index:index+1,status:'erro',externalId:typeof r?.externalId==='string'?r.externalId.slice(0,100):'',error:String(e.message).slice(0,250)})}
  }
  const count=state=>rows.filter(r=>r.status===state).length;
  const token=createHash('sha256').update(JSON.stringify({rows,pending})).digest('hex');
  return {preview:{total:rows.length,added:count('novo'),duplicates:count('duplicado'),errors:count('erro'),rows,token},pending};
 }
 function importResearch(input,expectedToken){return transaction(()=>{
  const {preview,pending}=previewResearch(input);
  if(preview.errors)throw Error('Corrija os erros da prévia. Nenhum registro foi importado.');
  if(expectedToken!==preview.token)throw Object.assign(Error('A prévia ficou desatualizada. Confira o lote novamente.'),{status:409});
  for(const entry of pending)insertHistory(entry.table,entry.id,entry.doc,entry.key);
  for(const id of new Set(pending.map(x=>x.id)))db.prepare('UPDATE products SET revision=revision+1,updated_at=? WHERE id=?').run(now(),id);
  return {added:pending.length,duplicates:preview.duplicates,products:new Set(pending.map(x=>x.id)).size};
 })}
 return {db,get,list,save,publish,importMarket,saveManual,readMedia,publicItems,importPilot,previewResearch:input=>previewResearch(input).preview,importResearch,queue:()=>buildQueue(list()),curation:id=>{const p=get(id);return p?analyzeCuration(p):null},exportData:()=>({schemaVersion:4,exportedAt:now(),products:list(),media:db.prepare('SELECT product_id,hash,bytes FROM product_media').all().map(r=>({productId:r.product_id,hash:r.hash,data:Buffer.from(r.bytes).toString('base64')}))})}
}
