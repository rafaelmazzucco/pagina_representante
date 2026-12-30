'use strict';
let marketKey=null,marketCanPublish=false;
const marketDialog=$('market-dialog'),marketError=$('market-error'),marketPreview=$('market-preview'),marketForm=$('market-form');
function marketMessage(msg){marketError.textContent=msg;marketError.hidden=!msg}
function resetMarket(){marketKey=null;marketCanPublish=false;marketPreview.hidden=true;marketMessage('');$('market-confirm').checked=false;$('market-rights').checked=false}
$('market-new').onclick=()=>{marketForm.reset();resetMarket();marketDialog.showModal()};
$('market-close').onclick=()=>marketDialog.close();
$('market-link').oninput=$('market-direct').oninput=resetMarket;
$('market-category').innerHTML=Object.entries(categories).filter(([k])=>['gabinetes','cubas','torneiras','espelhos'].includes(k)).map(([k,v])=>'<option value="'+esc(k)+'">'+esc(v)+'</option>').join('');
marketForm.onsubmit=async e=>{e.preventDefault();resetMarket();const b=$('market-preview-button');b.disabled=true;b.textContent='Consultando…';try{
 const {snapshot:s,key}=await call('market/preview',{url:$('market-link').value.trim(),direct:$('market-direct').value.trim()});
 marketKey=key;marketCanPublish=s.active===true;$('market-name').value=s.name;$('market-category').value=s.category;$('market-summary').value='';
 $('market-data').innerHTML='<div class="market-preview-images">'+s.images.slice(0,5).map(src=>'<img src="'+esc(src)+'" alt="" width="100" height="100" referrerpolicy="no-referrer">').join('')+'</div><h3>'+esc(s.name)+'</h3><p>'+esc(s.externalId)+' · '+(s.idType==='user_product_page'?'Produto do vendedor · disponibilidade não confirmada':s.idType==='catalog_product_page'?(s.active?'Catálogo ativo':'Catálogo inativo'):(s.active?'Anúncio ativo':'Anúncio inativo'))+' · '+(s.price===null?'Preço não disponível':money(s.price)+(s.priceSource==='catalog_winner'?' · oferta em destaque no catálogo':''))+'</p><p>'+(s.rating===null?'Avaliação não disponível':'Avaliação de compradores: '+s.rating+' ('+s.reviewCount+')')+'</p><p>'+Object.keys(s.attributes).length+' características · '+s.images.length+' fotos · '+(s.description?'Descrição recebida':'Descrição não disponível')+'</p><a href="'+esc(s.sourceUrl)+'" target="_blank" rel="noopener noreferrer">Conferir produto ↗</a>';$('market-publish').disabled=!marketCanPublish;marketPreview.hidden=false;
 }catch(e){marketMessage(e.message)}finally{b.disabled=false;b.textContent='Consultar produto'}};
async function marketSave(publish){if(!marketKey||publish&&!marketCanPublish)return;if(!$('market-confirm').checked){marketMessage('Confirme a correspondência do link e anúncio.');return}const buttons=marketPreview.querySelectorAll('button');buttons.forEach(b=>b.disabled=true);marketMessage('');
 try{const result=await call('market/import',{key:marketKey,name:$('market-name').value,category:$('market-category').value,summary:$('market-summary').value,contentRights:$('market-rights').checked,confirmed:true,publish});marketDialog.close();await load();notify(publish?'Produto publicado na vitrine.':'Produto importado como rascunho.');resetMarket();if(!publish&&result.product)window.openManual?.(products.find(p=>p.id===result.product.id)||result.product)}catch(e){marketMessage(e.message)}finally{buttons.forEach(b=>b.disabled=false);$('market-publish').disabled=!marketCanPublish}}
$('market-publish').onclick=()=>marketSave(true);$('market-save').onclick=()=>marketSave(false);
const connectButton=$('market-connect'),connectStatus=$('market-connection-status');
async function loadMarketStatus(){
 try{const s=await call('market/status');connectButton.disabled=!s.configured;connectButton.textContent=s.connected?'Reconectar Mercado Livre':'Conectar Mercado Livre';connectStatus.textContent=s.connected?'Conexão autorizada. A renovação do acesso é automática.':s.temporary?'Token temporário ativo. Conecte para renovar automaticamente.':s.configured?'Aplicação configurada. Autorize sua conta do Conecta.':'Configure ML_CLIENT_ID e ML_CLIENT_SECRET na Hostinger.'}
 catch(e){connectStatus.textContent='Não foi possível verificar a conexão.'}
}
connectButton.onclick=async()=>{connectButton.disabled=true;try{const {authorizationUrl}=await call('market/oauth/start',{});const url=new URL(authorizationUrl);if(url.origin!=='https://auth.mercadolivre.com.br')throw Error('Endereço de autorização inválido.');location.assign(url.href)}catch(e){notify(e.message,true);connectButton.disabled=false}};
const authResult=new URLSearchParams(location.search).get('market');
if(authResult){const messages={connected:'Mercado Livre conectado. Você já pode consultar produtos.',denied:'Autorização cancelada.',permissions:'A autorização não inclui leitura. Confira as permissões da aplicação.',error:'Não foi possível concluir a autorização. Inicie novamente.'};notify(messages[authResult]||'Verifique a conexão.',authResult!=='connected');history.replaceState(null,'','/admin/')}
loadMarketStatus();
