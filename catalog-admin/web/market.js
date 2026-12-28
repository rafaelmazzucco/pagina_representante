'use strict';
let marketKey=null;
const marketDialog=$('market-dialog'),marketError=$('market-error'),marketPreview=$('market-preview'),marketForm=$('market-form');
function marketMessage(msg){marketError.textContent=msg;marketError.hidden=!msg}
function resetMarket(){marketKey=null;marketPreview.hidden=true;marketMessage('');$('market-confirm').checked=false;$('market-rights').checked=false}
$('market-new').onclick=()=>{marketForm.reset();resetMarket();marketDialog.showModal()};
$('market-close').onclick=()=>marketDialog.close();
$('market-link').oninput=$('market-direct').oninput=resetMarket;
$('market-category').innerHTML=Object.entries(categories).map(([k,v])=>'<option value="'+esc(k)+'">'+esc(v)+'</option>').join('');
marketForm.onsubmit=async e=>{e.preventDefault();resetMarket();const b=$('market-preview-button');b.disabled=true;b.textContent='Consultando…';try{
 const {snapshot:s,key}=await call('market/preview',{url:$('market-link').value.trim(),direct:$('market-direct').value.trim()});
 marketKey=key;$('market-name').value=s.name;$('market-category').value=s.category;$('market-summary').value='';
 $('market-data').innerHTML='<div class="market-preview-images">'+s.images.slice(0,5).map(src=>'<img src="'+esc(src)+'" alt="" width="100" height="100" referrerpolicy="no-referrer">').join('')+'</div><h3>'+esc(s.name)+'</h3><p>'+esc(s.externalId)+' · '+(s.active?'Anúncio ativo':'Anúncio inativo')+' · '+(s.price===null?'Preço não disponível':money(s.price))+'</p><p>'+(s.rating===null?'Avaliação não disponível':'Avaliação de compradores: '+s.rating+' ('+s.reviewCount+')')+'</p><p>'+Object.keys(s.attributes).length+' características · '+s.images.length+' fotos · '+(s.description?'Descrição recebida':'Descrição não disponível')+'</p><a href="'+esc(s.sourceUrl)+'" target="_blank" rel="noopener noreferrer">Conferir anúncio ↗</a>';marketPreview.hidden=false;
 }catch(e){marketMessage(e.message)}finally{b.disabled=false;b.textContent='Consultar produto'}};
async function marketSave(publish){if(!marketKey)return;if(!$('market-confirm').checked){marketMessage('Confirme a correspondência do link e anúncio.');return}const buttons=marketPreview.querySelectorAll('button');buttons.forEach(b=>b.disabled=true);marketMessage('');
 try{await call('market/import',{key:marketKey,name:$('market-name').value,category:$('market-category').value,summary:$('market-summary').value,contentRights:$('market-rights').checked,confirmed:true,publish});marketDialog.close();await load();notify(publish?'Produto publicado na vitrine.':'Produto importado como rascunho.');resetMarket()}catch(e){marketMessage(e.message)}finally{buttons.forEach(b=>b.disabled=false)}}
$('market-publish').onclick=()=>marketSave(true);$('market-save').onclick=()=>marketSave(false);
