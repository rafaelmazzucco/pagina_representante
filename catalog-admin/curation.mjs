// Operational checks only. Not a score, recommendation, or automated fact verification.
export const POLICY=Object.freeze({offerAgeDays:7,reviewAgeDays:30});
export const ID_TYPES=['catalog_product_page','user_product_page','item'];
export const REVIEW_SCOPES=['produto','variante','anuncio','agregado','desconhecido'];
export const localDate=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date());
export const validIdentity=(id,type)=>ID_TYPES.includes(type)&&typeof id==='string'&&(type==='user_product_page'?/^MLBU\d+$/:/^MLB\d+$/).test(id);
export function exactMarketUrl(value,id,type){
 if(!validIdentity(id,type))return false;
 try{const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password||u.port||!(u.hostname==='mercadolivre.com.br'||u.hostname.endsWith('.mercadolivre.com.br')))return false;
 if(type==='catalog_product_page'&&u.searchParams.has('product_trigger_id')&&u.searchParams.get('product_trigger_id')!==id)return false;
 if(type==='catalog_product_page')return u.pathname.split('/').some((part,i,arr)=>part===id&&arr[i-1]==='p');
 if(type==='user_product_page')return u.pathname.split('/').some((part,i,arr)=>part===id&&arr[i-1]==='up');
 return u.hostname==='produto.mercadolivre.com.br'&&new RegExp('^/'+id.replace('MLB','MLB-')+'(?:-|_JM|/|$)').test(u.pathname);
 }catch{return false}
}
const days=(d,t)=>Math.floor((Date.parse(t)-Date.parse(d))/86400000);
const recent=(d,t,max)=>typeof d==='string'&&Number.isFinite(days(d,t))&&days(d,t)>=0&&days(d,t)<=max;
const ordered=(arr)=>[...(arr||[])].sort((a,b)=>String(b.date).localeCompare(String(a.date))||(b.seq||0)-(a.seq||0));
const task=(code,label,description)=>({code,label,description});
export function analyzeCuration(p,today=localDate()){
 const obs=ordered(p.observations),verified=obs.filter(o=>o.source==='anuncio_verificado'&&exactMarketUrl(o.sourceUrl,p.externalId,p.idType)),offer=verified[0],review=p.editorialHistory?.[0],candidates=(p.researchEvidence||[]).filter(c=>c.targetExternalId===p.externalId&&c.targetIdType===p.idType),tasks=[],commerce=[];
 const identity=validIdentity(p.externalId,p.idType),latestIndexed=obs.find(o=>o.source==='indice_web'&&exactMarketUrl(o.sourceUrl,p.externalId,p.idType));
 if(!identity)tasks.push(task('identity','Identificar produto','Informe o identificador e o tipo exato de página.'));
 if(!p.compareGroup)tasks.push(task('group','Definir grupo comparável','Não compare kits, dimensões ou finalidades diferentes.'));
 if(!offer)tasks.push(task('offer','Conferir anúncio','Resultados indexados e páginas de afiliado não confirmam a oferta ou a variante atual.'));
 else if(!recent(offer.date,today,POLICY.offerAgeDays))tasks.push(task('offer','Atualizar oferta','A última consulta direta tem mais de 7 dias ou data inválida.'));
 else if(offer.price==null||!offer.seller||offer.availability!=='disponivel')tasks.push(task('offer','Completar oferta','Confirme preço, vendedor e disponibilidade, sem presumir estoque.'));
 if(!offer||offer.rating==null||offer.reviewCount==null||offer.reviewCount===0||!['produto','variante','anuncio'].includes(offer.researchScope)||!recent(offer.date,today,POLICY.reviewAgeDays))tasks.push(task('reviews','Conferir avaliações','Nota, quantidade e escopo devem vir da mesma consulta identificada; avaliações agrupadas ou desconhecidas não são comparáveis.'));
 if(!p.technicalConfirmed||!p.technicalSource)tasks.push(task('technical',candidates.length?'Revisar fichas encontradas':'Buscar ficha técnica','Confirme código, variante, composição e medidas; o material encontrado não altera o cadastro automaticamente.'));
 const documented=Object.values(review?.criteria||{}).filter(c=>c.status==='documentado').length;
 if(documented!==6||!recent(review?.date,today,POLICY.reviewAgeDays))tasks.push(task('evidence','Revisar evidências',documented+'/6 critérios documentados pelo operador; não equivale a nota.'));
 if(!review||review.conflict==='pendente')tasks.push(task('conflict','Verificar vínculo comercial','Registre eventual relação com fabricante ou vendedor.'));
 if(p.imageRights!=='autorizado')tasks.push(task('images','Verificar imagens','Não publique imagens sem autorização.'));
 const a=p.affiliateHistory?.[0];
 if(!a)commerce.push(task('affiliate','Gerar link oficial','Use a conta de afiliado do Mercado Livre.'));
 else if(a.eligibility!=='confirmada'||a.destination==='pendente'||!a.commissionSource||a.commission==null||a.windowHours==null||(a.effectiveUntil&&a.effectiveUntil<today)||(a.effectiveFrom&&a.effectiveFrom>today))commerce.push(task('affiliate','Conferir condições comerciais','Elegibilidade, destino, vigência, janela e comissão não afetam a avaliação editorial.'));
 const suggestions={};
 for(const c of ordered(candidates)){
  if(candidates.filter(x=>x.criterion===c.criterion).length===1&&!suggestions[c.criterion])suggestions[c.criterion]={status:'em_analise',sourceUrl:c.sourceUrl,notes:`Candidato de pesquisa (${c.date}; ${c.matchLevel==='codigo_coincidente'?'código coincidente':'identidade a confirmar'}). ${c.summary} Verificação necessária: ${c.matchNotes}`};
 }
 const reviewObs=verified.find(o=>o.rating!=null)||obs.find(o=>exactMarketUrl(o.sourceUrl,p.externalId,p.idType)&&o.rating!=null);
 if(reviewObs&&!suggestions.avaliacoes)suggestions.avaliacoes={status:'em_analise',sourceUrl:reviewObs.sourceUrl,notes:`Consulta ${reviewObs.date} (${reviewObs.source}). Nota ${reviewObs.rating}/5; quantidade ${reviewObs.reviewCount??'não informada'}. Escopo: ${reviewObs.reviewScope||'não confirmado'}. Validar identidade, escopo e atualidade.`};
 if(offer?.price!=null&&!suggestions.custo_beneficio)suggestions.custo_beneficio={status:'em_analise',sourceUrl:offer.sourceUrl,notes:`Preço observado R$ ${offer.price.toFixed(2)} em ${offer.date}. Comparar ofertas equivalentes, frete e características antes de avaliar custo-benefício.`};
 if(offer&&offer.availability!=='desconhecida'&&!suggestions.logistica)suggestions.logistica={status:'em_analise',sourceUrl:offer.sourceUrl,notes:`Disponibilidade informada: ${offer.availability}; consulta ${offer.date}. Frete e entrega dependem da região, não foram generalizados.`};
 return {tasks,commerce,documented,candidateCount:candidates.length,suggestions,lastVerifiedOffer:offer?{date:offer.date,price:offer.price,availability:offer.availability}:null,marketUrl:offer?.sourceUrl||latestIndexed?.sourceUrl||null,blocked:true};
}
export function buildQueue(products,today=localDate()){
 const items=products.filter(p=>p.status!=='arquivado').map(p=>{const a=analyzeCuration(p,today);return {productId:p.id,name:p.name,category:p.category,externalId:p.externalId,idType:p.idType,compareGroup:p.compareGroup,marketUrl:a.marketUrl,tasks:a.tasks,commerce:a.commerce,candidateCount:a.candidateCount,documented:a.documented,lastVerifiedOffer:a.lastVerifiedOffer,blocked:true}});
 // Priority is evidence completeness (never a product-ranking score or revenue estimate).
 items.sort((a,b)=>b.tasks.length-a.tasks.length||a.name.localeCompare(b.name,'pt-BR'));
 const counts={active:items.length,offer:items.filter(x=>x.tasks.some(t=>t.code==='offer')).length,technical:items.filter(x=>x.tasks.some(t=>t.code==='technical')).length,reviews:items.filter(x=>x.tasks.some(t=>t.code==='reviews')).length,candidates:items.filter(x=>x.candidateCount>0).length,researchEntries:items.reduce((n,x)=>n+x.candidateCount,0),affiliate:items.filter(x=>x.commerce.length).length};
 return {schema:'conecta-fila-v1',generatedAt:new Date().toISOString(),date:today,policy:POLICY,counts,items};
}
