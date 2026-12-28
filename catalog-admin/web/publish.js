'use strict';
let publishing=null;
const dialog=$('publish-dialog'),error=$('publish-error'),pubForm=$('publish-form');
function publicationError(message){error.hidden=!message;error.textContent=message||''}
function syncOpenLink(){
 let ok=false,url=$('publish-link').value.trim();try{const u=new URL(url);ok=u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&['meli.la','www.mercadolivre.com.br','mercadolivre.com.br'].includes(u.hostname)}catch{}
 $('publish-open').hidden=!ok;if(ok)$('publish-open').href=url;else $('publish-open').removeAttribute('href');
}
function openPublication(p){
 publishing=p;const a=p.affiliateHistory?.[0];
 $('publish-name').textContent=p.name;
 $('publish-meta').textContent=categories[p.category]+' · '+(p.publiclyVisible?'Publicado':'Ainda não publicado');
 $('publish-link').value=p.publiclyVisible?p.publication.url:a?.url||'';
 // The indexed width is not automatically published. The owner may enter it after confirming.
 $('publish-width').value=p.publication?.width??'';
 $('publish-destination').value=a?.destination==='pendente'?'':(a?.destination||'');
 $('publish-confirm').checked=false;$('unpublish').hidden=!p.publication;
 publicationError('');syncOpenLink();dialog.showModal();
}
$('list').addEventListener('click',e=>{const button=e.target.closest('[data-publish]');if(!button)return;const p=products.find(x=>x.id===button.dataset.publish);if(p)openPublication(p)});
$('publish-close').onclick=()=>dialog.close();$('publish-link').oninput=()=>{syncOpenLink();$('publish-confirm').checked=false};
$('publish-width').oninput=()=>$('publish-confirm').checked=false;
dialog.addEventListener('close',()=>publishing=null);
async function applyPublication(action){
 if(!publishing)return;const id=publishing.id;
 const payload={action,revision:publishing.revision,url:$('publish-link').value.trim(),width:$('publish-width').value===''?null:Number($('publish-width').value),destination:$('publish-destination').value,confirmed:$('publish-confirm').checked};
 const buttons=pubForm.querySelectorAll('button');buttons.forEach(b=>b.disabled=true);publicationError('');
 try{await call('products/'+id+'/publication',payload);dialog.close();await load();notify(action==='publish'?'Produto publicado na vitrine pública.':'Produto retirado da vitrine. Cadastro preservado.')}
 catch(e){publicationError(e.message)}finally{buttons.forEach(b=>b.disabled=false)}
}
pubForm.onsubmit=e=>{e.preventDefault();applyPublication('publish')};
$('unpublish').onclick=()=>{if(confirm('Retirar este produto da vitrine pública? O cadastro e o link serão preservados.'))applyPublication('unpublish')};
