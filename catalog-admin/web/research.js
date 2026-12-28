'use strict';
// This script is loaded after app.js; shared calls use the existing authenticated session and CSRF token.
let researchQueue=null,researchBatch=null,previewToken=null,productResearch=null;
$('queue-category').innerHTML+=options(categories,'');
const queueLink=source=>source?'<a href="'+esc(source)+'" target="_blank" rel="noopener noreferrer">Abrir fonte</a>':'';
function renderResearchQueue(){
 if(!researchQueue)return;
 const c=researchQueue.counts;
 $('research-stats').innerHTML=[['Ofertas a conferir',c.offer],['Fichas a revisar',c.technical],['Avaliações a conferir',c.reviews],['Produtos com fichas encontradas',c.candidates]].map(([label,n])=>'<div><strong>'+n+'</strong><span>'+esc(label)+'</span></div>').join('');
 const filter=$('queue-filter').value,category=$('queue-category').value;
 const rows=researchQueue.items.filter(p=>(!category||p.category===category)&&(filter==='all'?p.tasks.length+p.commerce.length:filter==='affiliate'?p.commerce.length:filter==='candidates'?p.candidateCount:p.tasks.some(t=>t.code===filter)));
 $('research-queue').innerHTML='<p>'+rows.length+' produtos nesta fila</p>'+ (rows.length?rows.map(p=>'<article class="queue-item"><div><h3>'+esc(p.name)+'</h3><p>'+esc(categories[p.category]||p.category)+' · '+esc(p.externalId||'Sem ID externo')+'</p><div class="queue-tags">'+p.tasks.map(t=>'<span class="badge pending">'+esc(t.label)+'</span>').join('')+(p.candidateCount?'<span class="badge">'+p.candidateCount+' fontes/critério pendentes</span>':'')+'</div>'+(p.commerce.length?'<p>Monetização: '+esc(p.commerce.map(t=>t.label).join(', '))+'</p>':'')+'</div><button type="button" class="secondary" data-product="'+esc(p.productId)+'">Revisar produto</button></article>').join(''):'<div class="empty">Nenhuma pendência neste filtro.</div>');
}
window.refreshResearch=async()=>{try{researchQueue=await call('research/queue');renderResearchQueue()}catch(e){$('research-stats').textContent='Não foi possível carregar as pendências. '+e.message}};
$('queue-filter').onchange=renderResearchQueue;$('queue-category').onchange=renderResearchQueue;
$('research-queue').onclick=e=>{const id=e.target.dataset.product;if(id){const p=products.find(p=>p.id===id);if(p)openEditor(p)}};
function clearPreview(){researchBatch=null;previewToken=null;$('research-preview').hidden=true;$('research-preview').innerHTML='';$('research-file').value=''}
function renderPreview(p){
 previewToken=p.token;
 $('research-preview').hidden=false;
 $('research-preview').innerHTML='<div class="preview-head"><h3>Confira o lote antes de importar</h3><p>'+p.added+' novos registros · '+p.duplicates+' duplicados · '+p.errors+' erros. Nenhum produto, comissão ou nota será alterado.</p></div><div class="preview-list">'+p.rows.map(r=>'<div class="preview-row"><b>'+esc(r.name||r.externalId||'Registro '+r.index)+'</b> <span class="badge '+(r.status==='erro'?'pending':'')+'">'+esc(r.status)+'</span><p>'+esc(r.error||r.description||'')+'</p>'+queueLink(r.sourceUrl)+'</div>').join('')+'</div><div class="actions">'+(!p.errors&&p.added?'<button class="primary" id="research-confirm" type="button">Confirmar importação</button>':'')+'<button type="button" id="research-cancel" class="secondary">Fechar prévia</button></div>';
 $('research-cancel').onclick=clearPreview;
 if($('research-confirm'))$('research-confirm').onclick=async()=>{const btn=$('research-confirm');btn.disabled=true;try{const result=await call('research/import',{batch:researchBatch,token:previewToken});clearPreview();await load();notify(result.added+' evidências/consultas incorporadas a '+result.products+' cadastros. Nada foi publicado.')}catch(e){notify(e.message,true);btn.disabled=false}};
}
$('research-import').onclick=()=>$('research-file').click();
$('research-file').onchange=async()=>{let f=$('research-file').files[0];if(!f)return;try{if(f.size>1800000)throw Error('Lote muito grande; divida em arquivos menores.');researchBatch=JSON.parse(await f.text());const p=await call('research/preview',researchBatch);renderPreview(p)}catch(e){clearPreview();notify(e.message,true)}finally{$('research-file').value=''}};
window.openResearchProduct=async p=>{
 productResearch=null;$('product-research').hidden=!p;$('apply-suggestions').hidden=true;if(!p)return;
 $('product-research-info').textContent='Calculando pendências…';
 try{const a=await call('research/product/'+p.id);if(editing?.id!==p.id)return;productResearch=a;
 const candidates=p.researchEvidence||[];
 $('product-research-info').innerHTML='<div class="research-tasks">'+a.tasks.map(t=>'<div><b>'+esc(t.label)+'</b><p>'+esc(t.description)+'</p></div>').join('')+'</div>'+(a.marketUrl?'<p>'+queueLink(a.marketUrl)+' para verificar o anúncio original.</p>':'')+(candidates.length?'<h3>Fichas e evidências candidatas</h3>'+candidates.map(c=>'<details class="history"><summary>'+esc(criteria[c.criterion]?.[0]||c.criterion)+' · '+esc(date(c.date))+' · '+(c.targetExternalId!==p.externalId||c.targetIdType!==p.idType?'ID anterior · histórico':c.matchLevel==='codigo_coincidente'?'Código coincidente':'Identidade a conferir')+'</summary><p>'+esc(c.modelReference)+' — '+esc(c.summary)+'</p><p><b>Ressalva:</b> '+esc(c.matchNotes)+'</p>'+queueLink(c.sourceUrl)+'</details>').join(''):'<p>Nenhuma ficha candidata importada.</p>')+'<p>As sugestões não validam um critério, não substituem a revisão humana e nunca geram nota.</p>';
 $('apply-suggestions').hidden=!Object.keys(a.suggestions||{}).length;
 }catch(e){if(editing?.id===p.id)$('product-research-info').textContent=e.message}
};
$('apply-suggestions').onclick=()=>{
 if(!productResearch)return;let n=0;
 for(const [key,s] of Object.entries(productResearch.suggestions)){
  const status=$('c_'+key+'_status'),source=$('c_'+key+'_url'),notes=$('c_'+key+'_notes');
  if(status.value!=='pendente'||source.value||notes.value)continue;
  status.value='em_analise';source.value=s.sourceUrl;notes.value=s.notes;n++;
 }
 if(n){$('review-enabled').checked=true;toggleFields();dirty=true;$('review-enabled').scrollIntoView({block:'center'});notify(n+' sugestões incluídas em campos vazios. Confira antes de salvar.')}else notify('Não há campos vazios para preencher. Suas revisões foram preservadas.');
};

if(csrf)window.refreshResearch();
