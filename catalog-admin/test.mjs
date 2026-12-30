import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {openCatalog,isPublicProduct} from './store.mjs';
import {backupBeforeMigration} from './backup.mjs';
import {exactMarketUrl,analyzeCuration,localDate} from './curation.mjs';
import {METHOD,adjustedRating,temporalWeight,mountingPoints,acquisitionValue,confidence,aggregatePoints,productCalibration,calibrationOverview} from './indice.mjs';
const temp=()=>fs.mkdtempSync(path.join(os.tmpdir(),'conecta-catalog-'));
const fixture={observacoes:[{observacao_id:'TEST-1',marketplace:'mercado_livre',nome_curto:'Produto de teste',categoria:'gabinetes',identificador_externo:'TEST',tipo_identificador:'catalog_product_page',consulta_em:'2026-12-28',url_fonte:'https://www.mercadolivre.com.br/teste',preco_observado_brl:100,avaliacao_observada:4.2,quantidade_avaliacoes_observada:null,especificacoes_declaradas:{largura_cm:60},validacao_afiliado:{date:'2026-12-28',link:'https://meli.la/teste',price:100,rating:4.2,soldLabel:'+100',seller:'Teste',notes:'Fixture fictícia',commission:14,windowHours:24}}]};
test('importação atômica, idempotência, separação de registros, histórico e revisão',()=>{const d=temp(),dbPath=path.join(d,'catalog.sqlite');let s=openCatalog(dbPath);
 try{assert.deepEqual(s.importPilot(fixture),{added:1,skipped:0,extra:1,total:1});assert.deepEqual(s.importPilot(fixture),{added:0,skipped:1,extra:0,total:1});
 let [p]=s.list();assert.equal(p.observations.length,2);assert.equal(p.affiliateHistory[0].commission,14);assert.equal(p.observations[0].reviewCount,null);assert.equal(p.status,'pesquisa');
 let next=s.save({product:{...p,status:'revisao'},revision:p.revision,affiliate:{url:'https://meli.la/teste',commission:6,windowHours:168,observedAt:'2027-01-11',effectiveFrom:'2027-01-11'}},p.id);assert.equal(next.affiliateHistory.length,2);assert.equal(next.affiliateHistory[1].commission,14);
 assert.throws(()=>s.save({product:p,revision:p.revision},p.id),/alterado/);
 assert.throws(()=>s.save({product:{...next,status:'conferido'},revision:next.revision},p.id),/ficha técnica/);
 assert.throws(()=>s.save({product:next,revision:next.revision,affiliate:{url:'https://example.com',observedAt:'2027-01-11'}},p.id),/Mercado Livre/);
 assert.throws(()=>s.importPilot({observacoes:[{...fixture.observacoes[0],observacao_id:'TEST-2'},{marketplace:'outro'}]}),/Apenas Mercado/);assert.equal(s.list().length,1);
 s.db.close();s=openCatalog(dbPath);assert.equal(s.list()[0].affiliateHistory.length,2);assert.equal(s.exportData().products.length,1);
 }finally{s.db.close();fs.rmSync(d,{recursive:true,force:true})}});
test('API privada, CSRF, importação, alteração, exportação e vitrine pública',async()=>{const d=temp(),pw='test-only-password-123456',port=32191;const proc=spawn(process.execPath,['-e',"require('./index.js')"],{cwd:path.dirname(new URL(import.meta.url).pathname),env:{...process.env,PORT:String(port),HOST:'127.0.0.1',CATALOG_STORAGE:d,ADMIN_PASSWORD:pw,NODE_ENV:'test'},stdio:['ignore','pipe','pipe']});let log='';proc.stderr.on('data',x=>log+=x);
 try{await Promise.race([once(proc.stdout,'data'),once(proc,'exit').then(()=>{throw Error(log)}),new Promise((_,reject)=>setTimeout(()=>reject(Error('timeout')),5000))]);
 const base='http://127.0.0.1:'+port,auth={'Authorization':'Basic '+Buffer.from('admin:'+pw).toString('base64')};
 const notification=base+'/api/mercadolivre/notificacoes';
 assert.equal((await fetch(notification)).status,200);
 assert.equal((await fetch(notification,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({topic:'orders',resource:'/orders/example'})})).status,200);
 assert.equal((await fetch(notification,{method:'PUT'})).status,405);
 const landing=await fetch(base+'/');assert.equal(landing.status,200);
 assert.match(landing.headers.get('content-security-policy'),/googletagmanager/);
 const analytics=await fetch(base+'/assets/analytics.js');assert.equal(analytics.status,200);assert.match(await analytics.text(),/affiliate_click/);
 const adminPage=await fetch(base+'/admin/',{headers:auth});assert.doesNotMatch(adminPage.headers.get('content-security-policy'),/googletagmanager/);assert.doesNotMatch(await adminPage.text(),/analytics.js|G-TT935L9RQP/);
assert.equal(landing.headers.get('x-robots-tag'),'index, follow');assert.match(await landing.text(),/Seu banheiro começa aqui/);assert.equal((await fetch(base+'/health')).status,200);assert.equal((await fetch(base+'/qualquer-rota')).status,404);assert.equal((await fetch(base+'/admin/api/products')).status,401);assert.equal((await fetch(base+'/admin/api/research/queue')).status,401);assert.equal((await fetch(base+'/admin/api/research/export')).status,401);assert.equal((await fetch(base+'/admin/api/indice')).status,401);assert.equal((await fetch(base+'/admin/api/indice/export')).status,401);assert.equal((await fetch(base+'/admin/indice.js')).status,401);
 assert.equal((await fetch(base+'/admin/',{headers:auth})).status,200);
 let r=await fetch(base+'/admin/api/products',{headers:auth}),a=await r.json();assert.equal(a.products.length,0);assert.equal(r.headers.get('x-robots-tag'),'noindex, nofollow');
 const write=(url,data,headers={})=>fetch(base+'/admin/api/'+url,{method:'POST',headers:{...auth,'Content-Type':'application/json',...headers},body:JSON.stringify(data)});
 assert.equal((await write('import',fixture)).status,403);
 const token={'X-CSRF-Token':a.csrf};
 assert.equal((await fetch(base+'/admin/api/market/status')).status,401);
 const ms=await (await fetch(base+'/admin/api/market/status',{headers:auth})).json();
 assert.equal(typeof ms.configured,'boolean');assert.equal('access_token' in ms,false);
 assert.equal((await write('market/oauth/start',{})).status,403);
 assert.equal((await fetch(base+'/admin/api/market/oauth/callback?code=TEST&state=invalid',{headers:auth,redirect:'manual'})).headers.get('location'),'/admin/?market=error');

 assert.equal((await write('import',fixture,{...token,Origin:'https://evil.test'})).status,403);
 assert.equal((await write('import',fixture,token)).status,200);
 a=await (await fetch(base+'/admin/api/products',{headers:auth})).json();assert.equal(a.products.length,1);
 let p=a.products[0];assert.equal((await write('products/'+p.id,{product:{...p,status:'revisao'},revision:p.revision},token)).status,200);
 assert.equal((await write('products/'+p.id,{product:p,revision:p.revision},token)).status,409);
 const queue=await (await fetch(base+'/admin/api/research/queue',{headers:auth})).json();assert.equal(queue.counts.active,1);assert.equal(queue.items[0].blocked,true);assert.equal('affiliateHistory' in queue.items[0],false);const bad={schema:'conecta-pesquisa-v1',records:[{externalId:'TEST',idType:'catalog_product_page'}]};assert.equal((await write('research/preview',bad)).status,403);const pv=await (await write('research/preview',bad,token)).json();assert.equal(pv.errors,1);assert.equal((await write('research/import',{batch:bad,token:pv.token},token)).status,400);
 const html=await (await fetch(base+'/admin/',{headers:auth})).text();assert.match(html,/Fila de curadoria/);assert.match(html,/research.js/);assert.match(html,/indice.js/);assert.equal((await fetch(base+'/admin/indice.js',{headers:auth})).status,200);assert.equal((await fetch(base+'/admin/research.js',{headers:auth})).status,200);assert.equal((await fetch(base+'/admin/research.js')).status,401);
 assert.equal((await write('import',researchFixture,token)).status,200);
 const good=batch([evidence,observation]);const preview=await (await write('research/preview',good,token)).json();assert.equal(preview.added,2);assert.equal((await write('research/import',{batch:good,token:'stale'},token)).status,409);assert.equal((await write('research/import',{batch:good,token:preview.token},{...token,Origin:'https://evil.test'})).status,403);const imported=await (await write('research/import',{batch:good,token:preview.token},token)).json();assert.deepEqual(imported,{added:2,duplicates:0,products:1});const second=await (await write('research/preview',good,token)).json();assert.equal(second.duplicates,2);const data=await (await fetch(base+'/admin/api/products',{headers:auth})).json();const target=data.products.find(x=>x.externalId===marketId);const pa=await (await fetch(base+'/admin/api/research/product/'+target.id,{headers:auth})).json();assert.ok(pa.suggestions.material);assert.equal(pa.blocked,true);const cal=await (await fetch(base+'/admin/api/indice',{headers:auth})).json();assert.equal(cal.planned,50);assert.equal(cal.validated,0);assert.equal(cal.publicationBlocked,true);const cp=await (await fetch(base+'/admin/api/indice/product/'+target.id,{headers:auth})).json();assert.equal(cp.experimentalCoverage,20);assert.equal(cp.indice,null);assert.ok(cp.review.points>0);assert.equal(cp.publishable,false);
 const listBefore=await (await fetch(base+'/ofertas/')).text();assert.doesNotMatch(listBefore,/Produto de teste/);
 const pp=(await (await fetch(base+'/admin/api/products',{headers:auth})).json()).products.find(x=>x.externalId==='TEST');
 let payload={action:'publish',revision:pp.revision,url:'https://meli.la/teste',width:60,confirmed:true,destination:'perfil_intermediario'};
 assert.equal((await write('products/'+pp.id+'/publication',payload)).status,403);
 assert.equal((await write('products/'+pp.id+'/publication',{...payload,confirmed:false},token)).status,400);
 assert.equal((await write('products/'+pp.id+'/publication',{...payload,url:'https://meli.la.evil.test/teste'},token)).status,400);
 assert.equal((await write('products/'+pp.id+'/publication',payload,{...token,Origin:'https://evil.test'})).status,403);
 const published=await (await write('products/'+pp.id+'/publication',payload,token)).json();assert.ok(published.product.publication);
 const page=await (await fetch(base+'/ofertas/')).text();assert.match(page,/Produto de teste/);assert.match(page,/rel="sponsored noopener noreferrer"/);assert.match(page,/https:\/\/meli.la\/teste/);assert.doesNotMatch(page,/Fixture fictícia|14%|TEST-1|affiliateHistory/);
 assert.match(await (await fetch(base+'/categorias/gabinetes/')).text(),/Produto de teste/);
 assert.doesNotMatch(await (await fetch(base+'/ofertas/?largura=90-100')).text(),/Produto de teste/);
 assert.match(await (await fetch(base+'/sitemap.xml')).text(),/ofertas\//);
 assert.equal((await fetch(base+'/admin/publish.js')).status,401);
 assert.equal((await write('products/'+pp.id+'/publication',{action:'unpublish',revision:published.product.revision},token)).status,200);
 assert.doesNotMatch(await (await fetch(base+'/ofertas/')).text(),/Produto de teste/);
 let backup=await (await fetch(base+'/admin/api/export',{headers:auth})).json();assert.equal(backup.products.find(x=>x.externalId==='TEST').status,'revisao');assert.equal(backup.products.find(x=>x.externalId===marketId).researchEvidence.length,1);
 }finally{proc.kill();await once(proc,'exit');fs.rmSync(d,{recursive:true,force:true})}});

test('migração aditiva e revisão editorial sem pontuação ou interferência comercial',()=>{const d=temp(),dbPath=path.join(d,'catalog.sqlite');let s=openCatalog(dbPath);
 try{ s.importPilot(fixture); const original=s.list()[0]; s.db.exec('DROP TABLE editorial_reviews');s.db.close();s=openCatalog(dbPath);let p=s.get(original.id);assert.deepEqual(p,original);assert.deepEqual(p.editorialHistory,[]);
 const review={date:'2026-12-28',criteria:{material:{status:'documentado',sourceUrl:'https://example.com/ficha',notes:'Evidência de teste'}},conflict:'vinculo_declarado',conflictNotes:'Vínculo fictício'};
 assert.throws(()=>s.save({product:p,revision:p.revision,review:{...review,criteria:{material:{status:'documentado'}}}},p.id),/exige fonte/);
 assert.throws(()=>s.save({product:p,revision:p.revision,review:{...review,conflictNotes:''}},p.id),/Descreva o vínculo/);
 assert.deepEqual(s.get(p.id),p);
 p=s.save({product:p,revision:p.revision,review},p.id);assert.equal(p.editorialHistory.length,1);assert.equal(p.editorialHistory[0].criteria.avaliacoes.status,'pendente');assert.equal(p.editorialHistory[0].criteria.material.status,'documentado');assert.equal('score' in p.editorialHistory[0],false);assert.deepEqual(p.observations,original.observations);assert.deepEqual(p.affiliateHistory,original.affiliateHistory);
 const first=p.editorialHistory[0];p=s.save({product:p,revision:p.revision,affiliate:{url:'https://meli.la/teste',commission:8,observedAt:'2026-12-28'}},p.id);assert.deepEqual(p.editorialHistory,[first]);
 p=s.save({product:p,revision:p.revision,review:{...review,criteria:{}}},p.id);assert.equal(p.editorialHistory.length,2);assert.deepEqual(p.editorialHistory[1],first);assert.equal(s.exportData().schemaVersion,4);
 s.db.close();s=openCatalog(dbPath);assert.deepEqual(s.get(p.id),p);assert.deepEqual(s.importPilot(fixture),{added:0,skipped:1,extra:0,total:1});
 }finally{s.db.close();fs.rmSync(d,{recursive:true,force:true})}});
const marketId='MLB12345678',marketUrl='https://www.mercadolivre.com.br/teste/p/'+marketId;
const researchFixture={observacoes:[{...fixture.observacoes[0],observacao_id:'TEST-RESEARCH',identificador_externo:marketId,url_fonte:marketUrl}]};
const evidence={kind:'technical',externalId:marketId,idType:'catalog_product_page',date:localDate(),sourceUrl:'https://example.com/modelo',criterion:'material',summary:'Ficha fictícia para testar o sistema',modelReference:'Teste',matchLevel:'candidato',matchNotes:'Não corresponde a produto real.'};
const observation={kind:'market',externalId:marketId,idType:'catalog_product_page',date:localDate(),sourceUrl:marketUrl,source:'anuncio_verificado',identityConfirmed:true,price:100,rating:4.5,reviewCount:30,reviewScope:'variante',seller:'Vendedor fictício',availability:'disponivel',notes:'Dados de teste'};
const batch=records=>({schema:'conecta-pesquisa-v1',records});
test('lote: prévia sem escrita, transação, deduplicação, pendências e preservação de afiliação/curadoria',()=>{
 const d=temp(),s=openCatalog(path.join(d,'catalog.sqlite'));try{
 s.importPilot(researchFixture);let p=s.list()[0];const initial=p,queue=s.queue();assert.equal(queue.counts.offer,1);assert.equal(queue.counts.reviews,1);assert.equal(queue.items[0].blocked,true);
 const input=batch([evidence,observation,evidence]),pv=s.previewResearch(input);assert.equal(pv.added,2);assert.equal(pv.duplicates,1);assert.equal(pv.errors,0);assert.deepEqual(s.get(p.id),p);
 assert.throws(()=>s.importResearch(input,'fake'),/desatualizada/);assert.deepEqual(s.get(p.id),p);
 const mixed=batch([evidence,{...observation,sourceUrl:'https://www.mercadolivre.com.br.evil.test/p/'+marketId}]);const bad=s.previewResearch(mixed);assert.equal(bad.errors,1);assert.throws(()=>s.importResearch(mixed,bad.token),/Corrija/);assert.deepEqual(s.get(p.id),p);
 assert.deepEqual(s.importResearch(input,pv.token),{added:2,duplicates:1,products:1});p=s.get(p.id);assert.equal(p.researchEvidence.length,1);assert.equal(p.observations.length,3);assert.equal(p.revision,initial.revision+1);assert.deepEqual(p.affiliateHistory,initial.affiliateHistory);assert.deepEqual(p.editorialHistory,[]);assert.deepEqual(p.specifications,initial.specifications);assert.equal(p.technicalConfirmed,false);assert.equal(p.status,'pesquisa');assert.equal(s.queue().counts.offer,0);assert.equal(s.queue().counts.reviews,0);assert.equal(s.queue().counts.technical,1);assert.ok(s.curation(p.id).suggestions.material.notes.includes('Candidato'));assert.equal(s.curation(p.id).suggestions.material.status,'em_analise');assert.equal(s.curation(p.id).blocked,true);
 const again=s.previewResearch(input);assert.equal(again.duplicates,3);assert.equal(again.added,0);assert.deepEqual(s.importResearch(input,again.token),{added:0,duplicates:3,products:0});assert.deepEqual(s.get(p.id),p);
 const indexed={...observation,source:'indice_web',reviewScope:'produto',date:localDate(),price:99,identityConfirmed:false};const ip=s.previewResearch(batch([indexed]));s.importResearch(batch([indexed]),ip.token);p=s.get(p.id);assert.equal(p.observations[0].availability,'desconhecida');assert.equal(p.observations[0].researchScope,'desconhecido');assert.equal(s.curation(p.id).lastVerifiedOffer.price,100);
 assert.ok(analyzeCuration(p,'2027-02-28').tasks.some(t=>t.code==='offer'));assert.equal(s.exportData().products[0].researchEvidence.length,1);
 const candidate2={...evidence,sourceUrl:'https://example.com/outro',summary:'Outra versão'};let next=batch([candidate2]);const np=s.previewResearch(next);s.importResearch(next,np.token);assert.equal(s.curation(p.id).suggestions.material,undefined); // competing sources require separate review
 }finally{s.db.close();fs.rmSync(d,{recursive:true,force:true})}
});
test('lote rejeita identidade ambígua, tipo trocado, data futura e fonte sem documentação',()=>{const d=temp(),s=openCatalog(path.join(d,'catalog.sqlite'));try{
 s.importPilot(researchFixture);const p=s.list()[0];s.save({product:{...p,name:'Duplicado de teste'}});
 assert.equal(s.previewResearch(batch([evidence])).errors,1);assert.equal(s.previewResearch(batch([{...evidence,productId:p.id}])).added,1);
 for(const r of [{...observation,productId:p.id,idType:'item'},{...observation,productId:p.id,identityConfirmed:false},{...evidence,productId:p.id,date:'2099-01-01'},{...evidence,productId:p.id,summary:''}])assert.equal(s.previewResearch(batch([r])).errors,1);
 assert.equal(exactMarketUrl('https://www.mercadolivre.com.br/foo/p/MLB123456789',marketId,'catalog_product_page'),false);assert.equal(exactMarketUrl('https://produto.mercadolivre.com.br/MLB-12345678-foo-_JM',marketId,'item'),true);assert.equal(exactMarketUrl('https://www.mercadolivre.com.br/foo/up/MLBU123','MLBU123','user_product_page'),true);
 }finally{s.db.close();fs.rmSync(d,{recursive:true,force:true})}});
test('backup online SQLite inclui transações WAL e é restaurável em cópia isolada',async()=>{const d=temp(),filename=path.join(d,'catalog.sqlite');const s=openCatalog(filename);try{s.importPilot(researchFixture);s.db.exec('PRAGMA user_version=3');const before=s.list(),backup=await backupBeforeMigration(filename,4);assert.ok(backup);assert.equal(fs.statSync(backup).mode&0o777,0o600);const copy=openCatalog(backup);try{assert.deepEqual(copy.list(),before)}finally{copy.db.close()}s.db.exec('PRAGMA user_version=4');assert.equal(await backupBeforeMigration(filename,4),null)}finally{s.db.close();fs.rmSync(d,{recursive:true,force:true})}});

test('LiteSpeed require() em produção migra base existente após backup síncrono',async()=>{
 const d=temp(),filename=path.join(d,'catalog.sqlite'),pw='test-only-password-123456',port=32192;
 const existing=openCatalog(filename);existing.importPilot(researchFixture);existing.db.exec('DROP TABLE research_evidence; PRAGMA user_version=3');existing.db.close();
 const proc=spawn(process.execPath,['-e',"require('./index.js')"],{cwd:path.dirname(new URL(import.meta.url).pathname),env:{...process.env,PORT:String(port),HOST:'127.0.0.1',CATALOG_STORAGE:d,ADMIN_PASSWORD:pw,ADMIN_ORIGIN:'https://example.com',NODE_ENV:'production'},stdio:['ignore','pipe','pipe']});let log='';proc.stderr.on('data',x=>log+=x);
 try{
  await Promise.race([once(proc.stdout,'data'),once(proc,'exit').then(()=>{throw Error(log)}),new Promise((_,reject)=>setTimeout(()=>reject(Error('timeout')),5000))]);
  const base='http://127.0.0.1:'+port,headers={Authorization:'Basic '+Buffer.from('admin:'+pw).toString('base64')};
  assert.deepEqual(await (await fetch(base+'/health')).json(),{status:'ok',version:'0.8.3'});
  const data=await (await fetch(base+'/admin/api/products',{headers})).json();
  assert.equal(data.products.length,1);assert.equal(data.products[0].observations.length,2);assert.equal(data.products[0].affiliateHistory.length,1);
  const backups=fs.readdirSync(path.join(d,'backups'));assert.equal(backups.length,1);
 }finally{if(proc.exitCode===null){proc.kill();await once(proc,'exit')}fs.rmSync(d,{recursive:true,force:true})}
});

test('metodologia 1.0: pesos, 24 subcritérios, 50 vagas e fórmulas verificáveis',()=>{
 assert.equal(METHOD.criteria.reduce((s,c)=>s+c.weight,0),100);
 assert.equal(METHOD.criteria.reduce((s,c)=>s+c.sub.length,0),24);
 for(const c of METHOD.criteria)assert.equal(c.sub.reduce((s,x)=>s+x[2],0),c.weight);
 assert.equal(METHOD.segments.reduce((s,x)=>s+x.target,0),50);
 assert.equal(adjustedRating(5,30).rating,4.6);assert.ok(Math.abs(adjustedRating(5,30).points-18)<1e-9);assert.equal(adjustedRating(5,0),null);assert.equal(adjustedRating(0,20),null);assert.equal(adjustedRating(4,300).volume,100);
 for(const [d,w] of [[0,1],[90,1],[91,.85],[180,.85],[181,.65],[365,.65],[366,.4]])assert.equal(temporalWeight(d),w);
 assert.equal(temporalWeight(-1),null);assert.equal(mountingPoints('pes_ou_puxadores'),3.5);assert.equal(mountingPoints('inexistente'),null);assert.equal(acquisitionValue(80,800),100);assert.equal(acquisitionValue(80,0),null);
 assert.equal(confidence({coverage:80,sources:95,reviewVolume:100,recency:100}),90.75);assert.equal(confidence({coverage:80,sources:95,reviewVolume:100}),null);
 const empty=aggregatePoints();assert.equal(empty.normalized,null);assert.equal(empty.coverage,0);
 const partial=aggregatePoints({material:{estrutura:0,acabamento:5}});assert.equal(partial.coverage,11);assert.equal(partial.earned,5);assert.equal(partial.normalized,100*5/11);assert.throws(()=>aggregatePoints({material:{estrutura:7}}),/limite/);
});
test('calibração não pontua buscas, fichas candidatas, dados agregados ou categorias fora do escopo',()=>{
 const d=temp(),s=openCatalog(path.join(d,'catalog.sqlite'));try{
 s.importPilot(researchFixture);let p=s.list()[0];const before=JSON.stringify(s.list());
 let x=productCalibration(p);assert.equal(x.experimentalCoverage,0);assert.equal(x.review.status,'pendente');assert.equal(x.indice,null);
 assert.equal(productCalibration({...p,category:'cubas'}).applicable,false);
 assert.equal(productCalibration({...p,status:'arquivado'}).applicable,false);
 let q=batch([evidence,observation]);s.importResearch(q,s.previewResearch(q).token);p=s.get(p.id);x=productCalibration(p);assert.equal(x.experimentalCoverage,20);assert.equal(x.criteria.find(c=>c.id==='material').candidateCount,1);assert.equal(x.criteria.find(c=>c.id==='material').earned,0);assert.equal(x.indice,null);assert.equal(x.confidence,null);assert.equal(x.validated,false);
 assert.equal(productCalibration({...p,observations:p.observations.map(o=>({...o,researchScope:'agregado'}))}).experimentalCoverage,0);
 assert.equal(productCalibration(p,'2027-03-01').experimentalCoverage,0);
 assert.equal(productCalibration({...p,externalId:'MLB999999'}).experimentalCoverage,0);
 const base={...p,modelKey:'grupo',specifications:{largura_cm:60}},other={...base,id:'another',externalId:'MLB12345679'};
 const overview=calibrationOverview([base,other]);assert.equal(overview.records,2);assert.equal(overview.distinctCandidateModels,1);assert.equal(overview.segments[1].candidateModels,1);assert.equal(overview.validated,0);assert.equal(overview.segments[1].remaining,15);assert.equal('affiliateHistory' in overview.items[0],false);assert.equal(calibrationOverview([base,{...other,specifications:{largura_cm:80}}]).distinctCandidateModels,0);
 const snapshot=JSON.stringify(s.list());calibrationOverview(s.list());assert.equal(JSON.stringify(s.list()),snapshot);assert.notEqual(snapshot,before);
 }finally{s.db.close();fs.rmSync(d,{recursive:true,force:true})}
});
test('consulta manual exige confirmação de identidade e escopo para cálculo experimental',()=>{
 const d=temp(),s=openCatalog(path.join(d,'catalog.sqlite'));try{
 s.importPilot(researchFixture);let p=s.list()[0];const obs={date:localDate(),source:'anuncio_verificado',sourceUrl:marketUrl,rating:4.5,reviewCount:40,researchScope:'variante'};
 assert.throws(()=>s.save({product:p,revision:p.revision,observation:obs},p.id),/identidade/);
 p=s.save({product:p,revision:p.revision,observation:{...obs,identityConfirmed:true}},p.id);assert.equal(p.observations[0].researchScope,'variante');assert.equal(productCalibration(p).experimentalCoverage,20);assert.equal(productCalibration(p).indice,null);
 }finally{s.db.close();fs.rmSync(d,{recursive:true,force:true})}
});

test('Publicação opt-in, sem sobrescrever evidências ou exigir nota; arquivamento e mudança de link ocultam a oferta',()=>{
 const s=openCatalog(':memory:');try{
 s.importPilot(researchFixture);let p=s.list()[0];const before=p;
 assert.deepEqual(s.publicItems(),[]);
 p=s.publish(p.id,{action:'publish',revision:p.revision,url:'https://meli.la/teste',width:60,confirmed:true});
 assert.ok(isPublicProduct(p));assert.deepEqual(p.observations,before.observations);assert.deepEqual(p.researchEvidence,before.researchEvidence);assert.equal(p.status,'pesquisa');
 assert.equal(s.publicItems().length,1);assert.deepEqual(Object.keys(s.publicItems()[0]).sort(),['attributes','category','description','descriptionSource','id','images','name','observedAt','price','rating','reviewCount','summary','url','width']);
 assert.throws(()=>s.publish(p.id,{action:'unpublish',revision:before.revision}),/alterado/);
 p=s.save({product:{...p,notes:'Anotação privada'},revision:p.revision},p.id);assert.ok(isPublicProduct(p));
 p=s.save({product:p,revision:p.revision,affiliate:{url:'https://meli.la/outro',observedAt:localDate()}},p.id);assert.equal(s.publicItems().length,0);
 p=s.publish(p.id,{action:'publish',revision:p.revision,url:'https://meli.la/outro',confirmed:true,width:null});assert.ok(isPublicProduct(p));
 p=s.save({product:{...p,status:'arquivado'},revision:p.revision},p.id);assert.equal(s.publicItems().length,0);assert.equal(p.publication,undefined);
 }finally{s.db.close()}
});

test('ML: consulta por link, autorização, dados incompletos e bloqueio de redirecionamentos externos',async()=>{
 const {marketplace,itemId,resolveItem,imageUrl}=await import('./market.mjs');
 const d=temp();try{
 const url='https://produto.mercadolivre.com.br/MLB-12345678-gabinete-_JM',id='MLB12345678';
 assert.equal(itemId(url),id);assert.equal(itemId('https://www.mercadolivre.com.br/gabinete/p/MLB12345678'),null);
 assert.throws(()=>itemId('https://mercadolivre.com.br.evil.test/MLB-12345678'),/oficiais/);
 assert.equal(imageUrl('https://evil.test/x.jpg'),'');assert.equal(imageUrl('https://http2.mlstatic.com/x.jpg'),'https://http2.mlstatic.com/x.jpg');
 const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json'}});
 assert.equal(await resolveItem('https://meli.la/abc',async()=>new Response(null,{status:302,headers:{location:url}})),id);
 assert.equal(await resolveItem('https://meli.la/abc',async()=>new Response(null,{status:302,headers:{location:'https://www.mercadolivre.com.br/social/alguem'}})),null);
 await assert.rejects(()=>resolveItem('https://meli.la/abc',async()=>new Response(null,{status:302,headers:{location:'https://127.0.0.1/test'}})),/oficiais/);
 const fake=async(u,options)=>{assert.equal(options.headers.Authorization,'Bearer test-only');if(u.endsWith('/description'))return reply({plain_text:'Descrição teste.'});if(u.includes('/reviews/'))return reply({rating_average:4.7,paging:{total:12}});return reply({id,title:'Gabinete teste',permalink:url,status:'active',currency_id:'BRL',price:543.01,pictures:[{secure_url:'https://http2.mlstatic.com/a.jpg'},{secure_url:'https://invalid.test/b.jpg'}],attributes:[{name:'Material',value_name:'MDF'}]})};
 const integration=marketplace(d,{ML_ACCESS_TOKEN:'test-only'},fake);const snap=await integration.preview('https://meli.la/abc',url);assert.equal(snap.externalId,id);assert.equal(snap.price,543.01);assert.equal(snap.rating,4.7);assert.deepEqual(snap.images,['https://http2.mlstatic.com/a.jpg']);
 await assert.rejects(()=>marketplace(d,{},fake).preview('https://meli.la/abc',url),/configurada/);
 const s=openCatalog(':memory:');try{
 const opts={url:'https://meli.la/abc',confirmed:true,publish:true,category:'gabinetes'};
 let p=s.importMarket(snap,opts);assert.equal(s.publicItems()[0].description,'');assert.deepEqual(s.publicItems()[0].images,[]);assert.equal(s.publicItems()[0].price,543.01);
 p=s.importMarket(snap,{...opts,contentRights:true,summary:'Dica original'});assert.equal(s.list().length,1);assert.equal(s.publicItems()[0].description,'Descrição teste.');assert.equal(s.publicItems()[0].images.length,1);
 const {publicRoute}=await import('./public.mjs');const base='https://conectaacabamentos.com.br';
 const home=publicRoute(new URL(base),s.publicItems()).body;assert.match(home,/Gabinete teste/);assert.match(home,/rel="sponsored noopener noreferrer"/);
 const detail=publicRoute(new URL(base+'/produto/'+p.id+'/'),s.publicItems());assert.equal(detail.noindex,false);assert.match(detail.body,/Ficha técnica/);assert.match(detail.body,/Dica original/);assert.match(detail.body,/MDF/);
 assert.match(publicRoute(new URL(base+'/sobre/'),s.publicItems()).body,/Rafael Mazzucco/);
 assert.match(publicRoute(new URL(base+'/sitemap.xml'),s.publicItems()).body,new RegExp(p.id));
 s.importMarket({...snap,observedAt:'2020-01-01T00:00:00.000Z'},opts);assert.equal(s.publicItems()[0].price,null);assert.equal(s.publicItems()[0].rating,null);
 }finally{s.db.close()}
 }finally{fs.rmSync(d,{recursive:true,force:true})}
});

test('OAuth Conecta: PKCE S256, state de uso único, persistência e rotação segura de refresh token',async()=>{
 const {marketplace}=await import('./market.mjs');
 const {createHash}=await import('node:crypto');
 const dir=temp(),settings={ADMIN_ORIGIN:'https://conectaacabamentos.com.br',ML_CLIENT_ID:'123456',ML_CLIENT_SECRET:'segredo-ficticio'};
 let verifier,authExchanges=0,refreshExchanges=0;
 const id='MLB12345678',sourceUrl='https://produto.mercadolivre.com.br/MLB-12345678-teste-_JM';
 const response=(v,status=200)=>new Response(JSON.stringify(v),{status});
 const fake=async(url,opts)=>{
  if(url.endsWith('/oauth/token')){
   assert.equal(opts.method,'POST');const p=opts.body;assert.equal(p.get('client_secret'),settings.ML_CLIENT_SECRET);
   if(p.get('grant_type')==='authorization_code'){authExchanges++;verifier=p.get('code_verifier');assert.equal(p.get('redirect_uri'),settings.ADMIN_ORIGIN+'/admin/api/market/oauth/callback');assert.equal(p.get('code'),'TG-test');return response({access_token:'expired-test',refresh_token:'refresh-first',expires_in:1,scope:'offline_access read write'})}
   refreshExchanges++;assert.equal(p.get('grant_type'),'refresh_token');assert.equal(p.get('refresh_token'),'refresh-first');return response({access_token:'new-access',refresh_token:'refresh-next',expires_in:21600,scope:'offline_access read write'});
  }
  assert.equal(opts.method,'GET');assert.match(url,/^https:\/\/api\.mercadolibre\.com\/(items\/MLB12345678(?:\/description)?|reviews\/item\/MLB12345678\?limit=1)$/);assert.equal(opts.headers.Authorization,'Bearer new-access');
  if(url.endsWith('/description'))return response({plain_text:'Descrição'});
  if(url.includes('/reviews/'))return response({rating_average:4.1,paging:{total:5}});
  return response({id,title:'Gabinete teste',status:'active',currency_id:'BRL',price:100,permalink:sourceUrl,pictures:[],attributes:[]});
 };
 try{
 const m=marketplace(dir,settings,fake);assert.deepEqual(m.status(),{configured:true,connected:false,temporary:false,redirectUri:settings.ADMIN_ORIGIN+'/admin/api/market/oauth/callback'});
 const u=new URL(m.oauthStart()),state=u.searchParams.get('state');
 assert.equal(u.origin,'https://auth.mercadolivre.com.br');assert.equal(u.searchParams.get('code_challenge_method'),'S256');assert.equal(u.searchParams.get('scope'),'read offline_access');assert.ok(!u.href.includes(settings.ML_CLIENT_SECRET));
 await assert.rejects(()=>m.oauthFinish(new URLSearchParams({state:'0'.repeat(64),code:'TG-test'})),/inválida/);
 assert.equal(await m.oauthFinish(new URLSearchParams({state,code:'TG-test'})),true);assert.equal(createHash('sha256').update(verifier).digest('base64url'),u.searchParams.get('code_challenge'));assert.equal(authExchanges,1);
 await assert.rejects(()=>m.oauthFinish(new URLSearchParams({state,code:'TG-test'})),/já utilizada/);
 assert.equal(m.status().connected,true);const tokenFile=path.join(dir,'market-token.json');assert.equal(fs.statSync(tokenFile).mode&0o777,0o600);
 const m2=marketplace(dir,settings,fake);const [p1,p2]=await Promise.all([m.preview('https://meli.la/abc',sourceUrl),m2.preview('https://meli.la/abc',sourceUrl)]);
 assert.equal(p1.externalId,id);assert.equal(p2.externalId,id);assert.equal(refreshExchanges,1);assert.equal(JSON.parse(fs.readFileSync(tokenFile,'utf8')).refresh_token,'refresh-next');
 const denied=new URL(m.oauthStart());assert.equal(await m.oauthFinish(new URLSearchParams({state:denied.searchParams.get('state'),error:'access_denied'})),false);
 assert.equal(JSON.stringify(m.status()).includes('refresh-next'),false);
 assert.equal(marketplace(dir,{},fake).status().configured,false);
 const noRead=marketplace(dir,settings,async()=>response({access_token:'bad-access',refresh_token:'bad-refresh',expires_in:21600,scope:'offline_access write'}));
 const noReadUrl=new URL(noRead.oauthStart());
 await assert.rejects(()=>noRead.oauthFinish(new URLSearchParams({state:noReadUrl.searchParams.get('state'),code:'TG-test'})),/não inclui leitura/);
 assert.equal(JSON.parse(fs.readFileSync(tokenFile,'utf8')).refresh_token,'refresh-next');
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});

test('Verificação AdSense e Search Console: opt-in por variável, ads.txt e segurança',async()=>{
 const {publicRoute}=await import('./public.mjs');
 const names=['GOOGLE_ADSENSE_PUBLISHER_ID','GOOGLE_SITE_VERIFICATION'],before=Object.fromEntries(names.map(k=>[k,process.env[k]]));
 try{
 const base='https://conectaacabamentos.com.br';const page=()=>publicRoute(new URL(base),[]).body,ads=()=>publicRoute(new URL(base+'/ads.txt'),[]);
 for(const k of names)delete process.env[k];assert.equal(ads().status,404);assert.doesNotMatch(page(),/google-adsense-account|google-site-verification/);
 process.env.GOOGLE_ADSENSE_PUBLISHER_ID='ca-pub-1234567890123456';process.env.GOOGLE_SITE_VERIFICATION='fictitious-verification_token-123';
 assert.equal(ads().status,200);assert.equal(ads().body,'google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0\n');
 assert.match(page(),/<meta name="google-adsense-account" content="ca-pub-1234567890123456">/);assert.match(page(),/<meta name="google-site-verification" content="fictitious-verification_token-123">/);
 assert.doesNotMatch(page(),/googlesyndication|adsbygoogle/);
 process.env.GOOGLE_ADSENSE_PUBLISHER_ID='invalid"><script>';process.env.GOOGLE_SITE_VERIFICATION='bad"><script>';assert.equal(ads().status,404);assert.doesNotMatch(page(),/google-adsense-account|google-site-verification/);
 }finally{for(const k of names){if(before[k]===undefined)delete process.env[k];else process.env[k]=before[k]}}
});

test('Analytics: consentimento antes de qualquer tag, page_view e clique afiliado sem URL completa',async()=>{
 const vm=await import('node:vm');const {publicRoute}=await import('./public.mjs');
 const base='https://conectaacabamentos.com.br',product={id:'12345678-1234-1234-1234-123456789012',name:'Gabinete teste',category:'gabinetes',url:'https://meli.la/teste',images:[],attributes:{},price:null,rating:null,reviewCount:null};
 const html=publicRoute(new URL(base+'/'),[product]).body;assert.match(html,/data-measurement="G-TT935L9RQP"/);assert.match(html,/data-affiliate-product="12345678/);assert.match(html,/data-analytics-choice="denied"/);assert.doesNotMatch(html,/src="https:\/\/www.googletagmanager.com/);
 const script=publicRoute(new URL(base+'/assets/analytics.js'),[]).body.toString();
 function env(initial=null){
  let stored=initial,reloaded=0;const scripts=[],handlers={},createdCookies=[];
  const button=v=>({dataset:{analyticsChoice:v},addEventListener(n,fn){this.clicked=fn},focus(){}});
  const reject=button('denied'),accept=button('granted'),panel={hidden:true,querySelectorAll(){return [reject,accept]},querySelector(){return reject}};
  const settings=button('settings');settings.hidden=true;
  const link={dataset:{affiliateProduct:product.id,productName:product.name,productCategory:product.category},href:product.url};
  const document={currentScript:{dataset:{measurement:'G-TT935L9RQP'}},title:'Produtos | Conecta Acabamentos',referrer:'https://example.com/a?private=yes',getElementById(id){return id==='analytics-consent'?panel:settings},querySelector(){return link},head:{appendChild(s){scripts.push(s)}},createElement(tag){return {tag}},addEventListener(name,fn){handlers[name]=fn}};
  Object.defineProperty(document,'cookie',{get(){return '_ga=abc; _ga_TT935L9RQP=def; other=keep'},set(v){createdCookies.push(v)}});
  const ctx={document,window:{},URL,URLSearchParams,encodeURIComponent,location:{origin:base,hostname:'conectaacabamentos.com.br',pathname:'/ofertas/',search:'?q=private-search',hash:'#private',reload(){reloaded++}},localStorage:{getItem(){return stored},setItem(k,v){stored=v}}};
  vm.runInNewContext(script,ctx);
  const events=()=>Array.from(ctx.window.dataLayer||[]).map(x=>Array.from(x));
  return {ctx,panel,settings,accept,reject,scripts,createdCookies,events,click(){handlers.click({type:'click',target:{closest(){return link}},defaultPrevented:false})},stored:()=>stored,reloads:()=>reloaded};
 }
 const a=env();assert.equal(a.panel.hidden,false);assert.equal(a.scripts.length,0);a.click();assert.equal(a.events().length,0);
 a.reject.clicked();assert.equal(a.stored(),'denied');assert.equal(a.scripts.length,0);assert.equal(a.panel.hidden,true);a.click();assert.equal(a.events().length,0);
 a.settings.clicked();assert.equal(a.panel.hidden,false);a.accept.clicked();assert.equal(a.scripts.length,1);assert.equal(a.stored(),'granted');assert.match(a.scripts[0].src,/G-TT935L9RQP/);
 a.click();const events=a.events();assert.ok(events.some(x=>x[0]==='event'&&x[1]==='page_view'));const click=events.find(x=>x[0]==='event'&&x[1]==='affiliate_click');assert.equal(click[2].product_id,product.id);assert.equal(click[2].page_location,base+'/ofertas/');
 assert.doesNotMatch(JSON.stringify(events),/private-search|private=yes|meli\.la\/teste/);
 a.settings.clicked();a.reject.clicked();assert.equal(a.reloads(),1);assert.equal(a.ctx.window['ga-disable-G-TT935L9RQP'],true);assert.ok(a.createdCookies.length>0);a.click();assert.equal(a.events().filter(x=>x[0]==='event'&&x[1]==='affiliate_click').length,1);
 assert.equal(env('denied').scripts.length,0);assert.equal(env('granted').scripts.length,1);
});

test('cadastro visual: validação, fotos privadas, publicação, preço, revisões e persistência',()=>{
 const dir=temp(),fn=path.join(dir,'catalog.sqlite');let s=openCatalog(fn);
 const data='/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAQABADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD3+iiigD//2Q==';
 const input={action:'draft',name:'Gabinete de teste',category:'gabinetes',width:60,description:'Descrição de teste',summary:'Dica de teste',attributes:{Material:'MDF'},images:[{data}],contentRights:true,url:'https://meli.la/teste',confirmed:true,price:123,priceConfirmed:true};
 try{
  assert.throws(()=>s.saveManual({...input,images:[{data:'c2NyaXB0'}]}),/JPEG/);
  assert.throws(()=>s.saveManual({...input,action:'publish',url:'https://meli.la.evil.test/teste'}),/Mercado Livre/);
  assert.throws(()=>s.saveManual({...input,action:'publish',contentRights:false}),/autorização/);
  assert.throws(()=>s.saveManual({...input,priceConfirmed:false}),/preço/);
  assert.equal(s.list().length,0);
  let p=s.saveManual(input);const id=p.id,hash=p.manualContent.images[0];
  assert.equal(s.publicItems().length,0);assert.equal(s.readMedia(id,hash),null);assert.deepEqual(Buffer.from(s.readMedia(id,hash,true)),Buffer.from(data,'base64'));
  assert.equal(s.exportData().media[0].data,data);
  s.db.close();s=openCatalog(fn);assert.equal(s.get(id).manualContent.description,input.description);
  const edit={...input,action:'publish',revision:p.revision,images:[hash],priceConfirmed:false};
  p=s.saveManual(edit,id);const pub=s.publicItems()[0];assert.equal(pub.price,123);assert.equal(pub.description,input.description);assert.equal(pub.attributes.Largura,'60 cm');assert.equal(pub.width,60);assert.equal(pub.images[0],'/media/'+id+'/'+hash+'.jpg');assert.equal(pub.rating,null);assert.ok(s.readMedia(id,hash));assert.throws(()=>s.saveManual(edit,id),/alterado/);
  const doc=JSON.parse(s.db.prepare('SELECT doc FROM products WHERE id=?').get(id).doc);doc.manualContent.observedAt=new Date(Date.now()-86400001).toISOString();s.db.prepare('UPDATE products SET doc=? WHERE id=?').run(JSON.stringify(doc),id);assert.equal(s.publicItems()[0].price,null);
  p=s.saveManual({...edit,revision:p.revision,action:'draft'},id);assert.equal(s.publicItems().length,0);assert.equal(s.readMedia(id,hash),null);
  p=s.saveManual({...edit,revision:p.revision,action:'draft',images:[]},id);assert.equal(s.readMedia(id,hash,true),null);assert.equal(s.exportData().media.length,0);
 }finally{s.db.close();fs.rmSync(dir,{recursive:true,force:true})}
});

test('Mercado Livre: catálogo PDP, User Product, parâmetros de anúncio e preços com origem explícita',async()=>{
 const {marketplace,marketTarget,resolveTarget}=await import('./market.mjs');
 const catalog='MLB12345678',offer='MLB876543210',up='MLBU76543210',catalogUrl='https://www.mercadolivre.com.br/gabinete/p/'+catalog,upUrl='https://www.mercadolivre.com.br/gabinete/up/'+up,offerUrl='https://produto.mercadolivre.com.br/MLB-876543210-gabinete-_JM';
 assert.deepEqual(marketTarget(catalogUrl),{item:null,catalog,userProduct:null});
 assert.equal(marketTarget(catalogUrl+'?pdp_filters=item_id%3A'+offer).item,offer);
 assert.equal(marketTarget(catalogUrl+'#wid='+offer).item,offer);
 assert.equal(marketTarget(upUrl).userProduct,up);
 assert.throws(()=>marketTarget(catalogUrl+'?wid='+offer+'#item_id=MLB11111111'),/diferentes/);
 assert.equal((await resolveTarget('https://meli.la/test',async()=>new Response(null,{status:302,headers:{location:catalogUrl}}))).catalog,catalog);
 const dir=temp();let denyOffer=false,wrong=false;
 const reply=(data,status=200)=>new Response(JSON.stringify(data),{status});
 try{
 const fake=async(url,opts)=>{
  assert.equal(opts.method,'GET');assert.equal(opts.headers.Authorization,'Bearer test-only');
  if(url.endsWith('/products/'+catalog))return reply({id:catalog,name:'Gabinete teste',status:'active',permalink:catalogUrl,pictures:[{url:'http://http2.mlstatic.com/foto.jpg'}],attributes:[{name:'Material',value_name:'MDF'}],short_description:{type:'text',content:'Descrição do catálogo'},buy_box_winner:{item_id:offer,currency_id:'BRL',price:345}});
  if(url.endsWith('/user-products/'+up))return reply({id:up,name:'Gabinete teste UP',attributes:[{name:'Marca',values:[{name:'Teste'}]}]});
  if(url.endsWith('/items/'+offer))return denyOffer?reply({},403):reply({id:offer,title:'Gabinete oferta',catalog_product_id:wrong?'MLB11111111':catalog,user_product_id:up,status:'active',currency_id:'BRL',price:319,permalink:offerUrl});
  if(url.endsWith('/description'))return reply({plain_text:'Descrição do anúncio'});
  if(url.includes('/reviews/'))return reply({rating_average:4.5,paging:{total:20}});
  throw Error('Rota não prevista: '+url);
 };
 const m=marketplace(dir,{ML_ACCESS_TOKEN:'test-only'},fake);
 const snap=await m.preview('https://meli.la/test',catalogUrl);assert.equal(snap.idType,'catalog_product_page');assert.equal(snap.price,345);assert.equal(snap.priceSource,'catalog_winner');assert.equal(snap.externalId,catalog);assert.equal(snap.images[0],'https://http2.mlstatic.com/foto.jpg');assert.equal(snap.description,'Descrição do catálogo');
 const exact=await m.preview('https://meli.la/test',catalogUrl+'?wid='+offer);assert.equal(exact.idType,'item');assert.equal(exact.price,319);assert.equal(exact.externalId,offer);
 wrong=true;await assert.rejects(()=>m.preview('https://meli.la/test',catalogUrl+'?wid='+offer),/pertencente/);wrong=false;
 denyOffer=true;const partial=await m.preview('https://meli.la/test',catalogUrl+'?wid='+offer);assert.equal(partial.price,null);assert.equal(partial.externalId,catalog);
 const user=await m.preview('https://meli.la/test',upUrl);assert.equal(user.price,null);assert.equal(user.active,null);assert.equal(user.attributes.Marca,'Teste');assert.equal(user.externalId,up);
 const db=openCatalog(':memory:');try{
  const opts={url:'https://meli.la/test',category:'gabinetes',confirmed:true,contentRights:true,publish:true};
  const p=db.importMarket(snap,opts);assert.equal(p.idType,'catalog_product_page');
  assert.equal(db.publicItems()[0].priceSource,'catalog_winner');
  const {publicRoute}=await import('./public.mjs');assert.match(publicRoute(new URL('https://conectaacabamentos.com.br/'),db.publicItems()).body,/Oferta em destaque no catálogo/);
  assert.equal(db.importMarket(snap,opts).id,p.id);
  assert.throws(()=>db.importMarket(user,opts),/Disponibilidade/);
  const draft=db.importMarket(user,{...opts,publish:false});assert.equal(draft.idType,'user_product_page');assert.equal(draft.publication,undefined);
 }finally{db.db.close()}
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});

test('galeria pública: seleciona todas as fotos sem links externos',async()=>{
 const {publicRoute}=await import('./public.mjs');
 const {runInNewContext}=await import('node:vm');
 const p={id:'12345678-1234-1234-1234-123456789abc',name:'Gabinete & cuba',category:'gabinetes',url:'https://meli.la/teste',images:['https://example.test/a.jpg','https://example.test/b.jpg','https://example.test/c.jpg']};
 const u=new URL('https://conecta.test/produto/'+p.id+'/');
 const html=publicRoute(u,[p]).body;
 const gallery=html.match(/<div class="gallery">([\s\S]*?)<\/div>/)[1];
 assert.equal((gallery.match(/<button /g)||[]).length,3);
 assert.equal((gallery.match(/aria-pressed="true"/g)||[]).length,1);
 assert.match(gallery,/aria-pressed="true"[^>]*><img src="https:\/\/example.test\/a.jpg"/);
 assert.doesNotMatch(gallery,/<a |target=|href=/);
 assert.match(html,/src="\/assets\/gallery\.js\?v=0\.8\.3"/);
 assert.doesNotMatch(publicRoute(u,[{...p,images:p.images.slice(0,1)}]).body,/class="gallery"|src="\/assets\/gallery\.js/);
 const script=publicRoute(new URL('https://conecta.test/assets/gallery.js'),[]);
 assert.match(script.type,/javascript/);
 const main={src:p.images[0],alt:p.name}; 
 const buttons=p.images.map((src,i)=>({pressed:String(i===0),dataset:{galleryAlt:'Foto '+(i+1)+' de '+p.name},querySelector:()=>({src}),addEventListener(type,fn){assert.equal(type,'click');this.click=fn},getAttribute(){return this.pressed},setAttribute(key,value){assert.equal(key,'aria-pressed');this.pressed=value}}));
 runInNewContext(script.body.toString(),{document:{querySelectorAll:()=>[{querySelector:()=>main,querySelectorAll:()=>buttons}]}});
 buttons[2].click();assert.equal(main.src,p.images[2]);assert.equal(main.alt,'Foto 3 de '+p.name);assert.deepEqual(buttons.map(b=>b.pressed),['false','false','true']);
 buttons[0].click();assert.equal(main.src,p.images[0]);assert.deepEqual(buttons.map(b=>b.pressed),['true','false','false']);
});
