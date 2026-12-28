// Índice Conecta v1.0 — proposta para calibração, exclusiva para gabinetes.
// No commercial inputs, fabricated scores, rankings or publication.
import {exactMarketUrl,validIdentity,localDate} from './curation.mjs';
export const METHOD=Object.freeze({
 version:'1.0',status:'proposta_para_calibracao',scope:'gabinetes',sample:50,
 criteria:[
  {id:'avaliacoes',name:'Avaliações dos compradores',weight:40,sub:[['media_ajustada','Média ajustada',20,'20 × (Rₐ − 1) / 4'],['sentimento','Sentimento por assunto',10,'10 × média de sentimentos; deduplicar comentários'],['gravidade','Gravidade dos problemas',7,'Agregação por comentário a calibrar'],['atualidade','Atualidade das avaliações',3,'3 × média dos pesos temporais das avaliações datadas']]},
  {id:'material',name:'Material e construção',weight:20,sub:[['estrutura','Estrutura',6,'Adequação ao ambiente; MDF não garante nota máxima'],['acabamento','Acabamento',5,'Vedação, proteção superficial e áreas expostas'],['ferragens','Ferragens',4,'Corrediças, dobradiças, carga e substituição'],['estabilidade','Estabilidade',3,'Espessura, reforços e fixação'],['garantia','Garantia',2,'Garantia e assistência técnica']]},
  {id:'custo_beneficio',name:'Custo-benefício',weight:15,sub:[['qualidade_preco','Qualidade x custo total',8,'Percentil de V entre equivalentes; empates a calibrar'],['componentes','Componentes inclusos',4,'Proporção dos requisitos atendidos'],['custos_adicionais','Custos adicionais',3,'Função de pontuação a calibrar']]},
  {id:'funcionalidade',name:'Funcionalidade',weight:10,sub:[['armazenamento','Armazenamento',3,'Capacidade relativa à largura e finalidade'],['organizacao','Organização',3,'Divisórias, gavetas, prateleiras e acesso'],['ergonomia','Ergonomia',2,'Uso, limpeza e manutenção'],['hidraulica','Hidráulica',2,'Compatibilidade com sifão e tubulações']]},
  {id:'instalacao',name:'Facilidade de instalação',weight:10,sub:[['montagem','Montagem',4,'Tabela de montagem definida na proposta'],['instrucoes','Instruções',2,'Qualidade das instruções'],['acessorios','Acessórios',2,'Acessórios de instalação inclusos'],['complexidade','Complexidade',2,'Fixação e instalação hidráulica']]},
  {id:'logistica',name:'Logística e disponibilidade',weight:5,sub:[['disponibilidade','Disponibilidade',2,'Verificar oferta e vendedor'],['prazo','Prazo',1.5,'Comparar mesmo CEP'],['frete','Frete',1,'Comparar mesmo CEP'],['devolucao','Devolução',0.5,'Condições de devolução']]}
 ],
 segments:[{id:'40-50',label:'40–50 cm',min:40,max:50,target:10},{id:'60',label:'60 cm',min:60,max:60,target:15},{id:'70-80',label:'70–80 cm',min:70,max:80,target:15},{id:'90-100',label:'90–100 cm',min:90,max:100,target:7},{id:'120+',label:'120 cm ou mais',min:120,max:null,target:3}],
 bayes:{m:30,C:4.2,status:'provisorio'},sources:{teste_independente:100,documentacao_oficial:95,avaliacao_verificada:90,especificacao_vendedor:75,descricao_comercial:50,inferencia_foto:25,sem_fonte:0},
 confidenceWeights:{coverage:.4,sources:.25,reviewVolume:.2,recency:.15},thresholds:{coverage:80,confidenceMain:85,confidenceCaveats:70,confidencePreliminary:50,sealMinimum:70,simulatorHighlight:85},
 temporal:[{maxDays:90,weight:1},{maxDays:180,weight:.85},{maxDays:365,weight:.65},{maxDays:null,weight:.4}],
 mounting:{montado:4,pes_ou_puxadores:3.5,parcial:2.5,desmontado_simples:2,desmontado_complexo:1},
 classification:[{min:90,label:'Excelente'},{min:80,label:'Muito bom'},{min:70,label:'Bom'},{min:60,label:'Regular'},{min:40,label:'Abaixo do esperado'},{min:0,label:'Insatisfatório'}],
 pending:['Calibrar parâmetros estatísticos e limiares.','Definir rubricas específicas e agregação da confiança de fontes e atualidade geral.','Definir requisitos essenciais por categoria e empates.','Verificar permissões de uso das fontes, avaliações, imagens e links.','Validar com 50 produtos reais.']
});
const num=(n,min,max)=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max;
const dayNumber=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s?Date.parse(s)/86400000:null;
export function adjustedRating(r,n){if(!num(r,1,5)||!Number.isSafeInteger(n)||n<1)return null;const {m,C}=METHOD.bayes;const rating=(n*r+m*C)/(n+m);return {rating,points:20*(rating-1)/4,volume:n>=300?100:100*Math.log1p(n)/Math.log(301)};}
export function temporalWeight(ageDays){return Number.isSafeInteger(ageDays)&&ageDays>=0?METHOD.temporal.find(t=>t.maxDays===null||ageDays<=t.maxDays).weight:null;}
export function mountingPoints(type){return Object.hasOwn(METHOD.mounting,type)?METHOD.mounting[type]:null;}
export function acquisitionValue(quality,totalPrice){return num(quality,0,100)&&typeof totalPrice==='number'&&Number.isFinite(totalPrice)&&totalPrice>0?1000*quality/totalPrice:null;}
export function confidence({coverage,sources,reviewVolume,recency}={}){
 const values={coverage,sources,reviewVolume,recency};if(Object.values(values).some(v=>!num(v,0,100)))return null;
 return Object.entries(METHOD.confidenceWeights).reduce((s,[k,w])=>s+w*values[k],0);
}
export function aggregatePoints(points={}){
 let earned=0,coverage=0;const criteria=METHOD.criteria.map(c=>{
  const sub=c.sub.map(([id,name,max,rule])=>{const value=points[c.id]?.[id];if(value!==undefined&&value!==null&&!num(value,0,max))throw Error('Pontuação fora do limite: '+c.id+'/'+id);if(value!=null){earned+=value;coverage+=max}return {id,name,max,rule,points:value??null};});
  return {id:c.id,name:c.name,weight:c.weight,sub,coverage:sub.reduce((s,x)=>s+(x.points===null?0:x.max),0),earned:sub.reduce((s,x)=>s+(x.points??0),0)};
 });
 return {earned,coverage,normalized:coverage?100*earned/coverage:null,criteria};
}
function declaredSegment(p){const w=p.specifications?.largura_cm;if(!num(w,1,1000))return {width:null,segmentId:null};const s=METHOD.segments.find(s=>w>=s.min&&(s.max===null||w<=s.max));return {width:w,segmentId:s?.id??null};}
// Use only the most recent direct, explicitly scoped observation of the exact catalog identity.
// Indexed search, affiliate screenshots, stale, aggregated or ambiguous reviews are never scored.
function reviewInput(p,today){
 const day=dayNumber(today);
 const direct=(p.observations||[]).filter(o=>o.source==='anuncio_verificado'&&exactMarketUrl(o.sourceUrl,p.externalId,p.idType)&&(!o.targetExternalId||o.targetExternalId===p.externalId)&&(!o.targetIdType||o.targetIdType===p.idType)).sort((a,b)=>String(b.date).localeCompare(String(a.date))||(b.seq||0)-(a.seq||0))[0];
 if(!direct)return {status:'pendente',reason:'Conferir anúncio direto e identidade; buscas indexadas e perfil de afiliado não pontuam.'};
 const exactScope={catalog_product_page:['produto','variante'],user_product_page:['variante'],item:['anuncio']}[p.idType]||[];
 if(!exactScope.includes(direct.researchScope))return {status:'pendente',reason:'Escopo exato das avaliações não confirmado.'};
 const observed=dayNumber(direct.date);if(day===null||observed===null||day-observed<0||day-observed>30)return {status:'pendente',reason:'Consulta inválida, futura ou há mais de 30 dias (política operacional).'};
 const calc=adjustedRating(direct.rating,direct.reviewCount);if(!calc)return {status:'pendente',reason:'Média entre 1 e 5 e quantidade positiva devem vir da mesma consulta.'};
 return {status:'provisorio',sourceUrl:direct.sourceUrl,date:direct.date,rating:direct.rating,count:direct.reviewCount,scope:direct.researchScope,...calc,reason:'Cálculo experimental; parâmetro C=4,2 ainda não calibrado.'};
}
export function productCalibration(p,today=localDate()){
 if(p.category!=='gabinetes'||p.status==='arquivado')return {applicable:false,reason:'Metodologia v1.0 foi definida somente para gabinetes ativos.'};
 const {width,segmentId}=declaredSegment(p), identity=validIdentity(p.externalId,p.idType),reviews=identity?reviewInput(p,today):{status:'pendente',reason:'Identificador inválido ou ausente.'};
 const computed=aggregatePoints({avaliacoes:{media_ajustada:reviews.points??null}}),sources=(p.researchEvidence||[]).filter(x=>x.targetExternalId===p.externalId&&x.targetIdType===p.idType);
 // Candidate documents are just research leads: they never become scoring points automatically.
 const criteria=computed.criteria.map(c=>({...c,candidateCount:sources.filter(s=>s.criterion===c.id).length}));
 return {applicable:true,version:METHOD.version,productId:p.id,name:p.name,externalId:p.externalId,idType:p.idType,modelKey:p.modelKey||'',width,segmentId,identity,technicalConfirmed:!!p.technicalConfirmed,review:reviews,criteria,
 experimentalCoverage:computed.coverage,experimentalPoints:computed.earned,indice:null,confidence:null,validated:false,publishable:false,
 blockers:['Metodologia ainda em calibração; não existe resultado validado.','Rubricas e agregação de confiança ainda não fechadas.','Candidatos de ficha técnica não comprovam subcritérios automaticamente.']};
}
export function calibrationOverview(products,today=localDate()){
 const items=products.map(p=>productCalibration(p,today)).filter(x=>x.applicable);
 const groups=new Map();
 for(const p of items){if(!p.identity||!p.modelKey)continue;const key=p.modelKey.trim().toLowerCase();if(!key)continue;const group=groups.get(key)||[];group.push(p);groups.set(key,group);}
 const eligibleGroups=[...groups.entries()].filter(([,list])=>list.every(p=>p.segmentId&&p.segmentId===list[0].segmentId));
 const segments=METHOD.segments.map(s=>({...s,candidateModels:eligibleGroups.filter(([,list])=>list[0].segmentId===s.id).length,validated:0,remaining:s.target}));
 return {schema:'conecta-indice-calibracao-v1',generatedAt:new Date().toISOString(),date:today,method:METHOD,planned:50,validated:0,records:items.length,distinctCandidateModels:eligibleGroups.length,segments,items,publicationBlocked:true};
}
