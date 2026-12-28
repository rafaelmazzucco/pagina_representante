import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
export const CATEGORIES=['gabinetes','cubas','torneiras','espelhos','paineis','rodapes','outros'];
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
 CREATE INDEX IF NOT EXISTS review_product ON editorial_reviews(product_id,seq);
 CREATE INDEX IF NOT EXISTS obs_product ON observations(product_id,seq);
 CREATE INDEX IF NOT EXISTS terms_product ON affiliate_terms(product_id,seq);`);
 const row=(id)=>db.prepare('SELECT * FROM products WHERE id=?').get(id);
 const history=(table,id)=>db.prepare('SELECT seq,recorded_at,doc FROM '+table+' WHERE product_id=? ORDER BY seq DESC').all(id).map(r=>({seq:r.seq,recordedAt:r.recorded_at,...decode(r)}));
 function get(id){const p=row(id);if(!p)return null;return {id:p.id,revision:p.revision,createdAt:p.created_at,updatedAt:p.updated_at,...decode(p),observations:history('observations',id),affiliateHistory:history('affiliate_terms',id),editorialHistory:history('editorial_reviews',id)}}
 function list(){return db.prepare('SELECT id FROM products ORDER BY created_at,id').all().map(r=>get(r.id))}
 function transaction(fn){db.exec('BEGIN IMMEDIATE');try{let result=fn();db.exec('COMMIT');return result}catch(e){db.exec('ROLLBACK');throw e}}
 function insertHistory(table,id,doc,key=null){if(table==='affiliate_terms'&&doc.effectiveFrom&&doc.effectiveUntil&&doc.effectiveUntil<doc.effectiveFrom)throw Error('Fim de vigência anterior ao início.');db.prepare('INSERT INTO '+table+'(product_id,import_key,recorded_at,doc) VALUES(?,?,?,?)').run(id,key,now(),JSON.stringify(doc))}
 function checkConfirmed(p,observations){if(p.status==='conferido'&&(!p.technicalConfirmed||!p.technicalSource||!observations.some(o=>o.source==='anuncio_verificado'&&o.sourceUrl)))throw Error('Para marcar como conferido, confirme a ficha técnica e registre uma observação de anúncio verificado.');}
 function save(payload,id=null){return transaction(()=>{
  if(!payload||typeof payload!=='object')throw Error('Cadastro inválido.');let p=cleanProduct(payload.product||{}),old=id?row(id):null;if(id&&!old)throw Object.assign(Error('Produto não encontrado.'),{status:404});if(old&&payload.revision!==old.revision)throw Object.assign(Error('Cadastro alterado. Recarregue e tente novamente.'),{status:409});
  const observation=payload.observation?cleanObservation(payload.observation):null,affiliate=payload.affiliate?cleanAffiliate(payload.affiliate):null,review=payload.review?cleanReview(payload.review):null;
  checkConfirmed(p,[...(observation?[observation]:[]),...(old?history('observations',id):[])]);
  if(!id){id=randomUUID();db.prepare('INSERT INTO products(id,created_at,updated_at,doc) VALUES(?,?,?,?)').run(id,now(),now(),JSON.stringify(p))}else db.prepare('UPDATE products SET doc=?,updated_at=?,revision=revision+1 WHERE id=?').run(JSON.stringify(p),now(),id);
  if(observation)insertHistory('observations',id,observation);
  if(affiliate)insertHistory('affiliate_terms',id,affiliate);
  if(review)insertHistory('editorial_reviews',id,review);
  return get(id);
 })}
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
 return {db,get,list,save,importPilot,exportData:()=>({schemaVersion:2,exportedAt:now(),products:list()})}
}
