'use strict';
(() => {
 const el=id=>document.getElementById('manual-'+id),form=el('form'),editor=el('editor'),allowed=['gabinetes','cubas','torneiras','espelhos'];
 let current=null,photos=[],changed=false,busy=false,adding=false;
 const urlOk=value=>{try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&(['meli.la','www.mercadolivre.com.br','mercadolivre.com.br'].includes(u.hostname))}catch{return false}};
 const mediaSrc=x=>typeof x==='object'?'data:image/jpeg;base64,'+x.data:/^[a-f0-9]{64}$/.test(x)?'/admin/media/'+current.id+'/'+x+'.jpg':x;
 const msg=m=>{el('error').hidden=!m;el('error').textContent=m||''};
 el('category').innerHTML='<option value="">Escolher categoria</option>'+allowed.map(k=>'<option value="'+k+'">'+esc(categories[k])+'</option>').join('');
 function preview(){
  el('preview-name').textContent=el('name').value||'Nome do produto';
  el('preview-category').textContent=categories[el('category').value]||'Categoria';
  el('preview-price').textContent=el('price').value!==''?money(Number(el('price').value)):'Consultar preço';
  el('cover').innerHTML=photos.length?'<img src="'+esc(mediaSrc(photos[0]))+'" alt="">':'<span>Sem foto</span>';
  const link=el('link').value.trim();el('check-link').hidden=!urlOk(link);if(urlOk(link))el('check-link').href=link;else el('check-link').removeAttribute('href');
 }
 function images(){
  el('images').innerHTML=photos.map((x,i)=>'<div class="manual-image"><img src="'+esc(mediaSrc(x))+'" alt="Foto '+(i+1)+'"><div class="photo-actions">'+(i===0?'<span class="cover-tag">Capa</span>':'<button type="button" class="secondary" data-cover="'+i+'">Tornar capa</button>')+'<button type="button" class="secondary" data-remove="'+i+'" aria-label="Remover foto '+(i+1)+'">Remover</button></div></div>').join('');
  el('drop').hidden=photos.length>0;el('pick').disabled=photos.length>=6||adding;preview();
 }
 function visible(show){editor.hidden=!show;$('catalog').hidden=show;$('advanced-panels').hidden=show;$('stats').hidden=show;document.querySelector('.intro').hidden=show;document.querySelector('.market-connection').hidden=show}
 window.openManual=(p=null,link='')=>{
  if(dirty){notify('Salve ou feche o cadastro avançado primeiro.',true);return}
  if(!$('editor').hidden){$('editor').hidden=true;editing=null;dirty=false;$('research-panel').hidden=false;$('indice-panel').hidden=false}current=p;changed=false;form.reset();msg('');
  const c=p?.manualContent,m=p?.marketSnapshot;
  photos=[...(c?.images||(m?.contentRights?m.images:[])||[])].slice(0,6);
  el('title').textContent=p?'Editar produto':'Novo produto';el('status').textContent=p?.publiclyVisible?'Publicado':'Rascunho';
  el('name').value=p?.name||'';el('category').value=allowed.includes(p?.category)?p.category:'';
  el('width').value=c?.width??p?.publication?.width??'';
  el('description').value=c?.description??(m?.contentRights?m.description:'')??'';
  el('summary').value=c?.summary??m?.summary??'';
  el('specs').value=Object.entries(c?.attributes||m?.attributes||{}).filter(([k,v])=>typeof v==='string'&&v).map(([k,v])=>k+': '+v).join('\n');
  el('price').value=c?.price??'';el('link').value=link||p?.publication?.url||c?.link||p?.affiliateHistory?.[0]?.url||'';
  el('rights').checked=!!(c?.contentRights??m?.contentRights);
  el('confirm').checked=false;el('publish').textContent=p?.publiclyVisible?'Salvar e atualizar site':'Publicar produto';el('draft').textContent=p?.publication?'Retirar e salvar rascunho':'Salvar rascunho';el('technical').hidden=!p;
  if(p&&!allowed.includes(p.category))msg('Essa categoria está fora do foco atual em banheiro. Escolha outra apenas se corresponder ao produto; caso contrário, mantenha o cadastro nos dados avançados.');
  if(p?.status==='arquivado')msg('Cadastro arquivado. Reative-o nos dados avançados antes de publicar.');
  images();visible(true);window.scrollTo(0,0);el('name').focus();
 };
 $('new').onclick=()=>window.openManual();
 $('market-manual').onclick=()=>{const link=$('market-link').value.trim();$('market-dialog').close();window.openManual(null,link)};
 function leave(){if(busy||adding)return false;if(changed&&!confirm('Descartar alterações não salvas?'))return false;changed=false;visible(false);photos=[];current=null;return true}
 el('back').onclick=leave;
 el('technical').onclick=()=>{const p=current;if(leave())openEditor(p)};
 form.addEventListener('input',e=>{changed=true;if(e.target===el('link'))el('confirm').checked=false;if(e.target===el('price'))el('price-confirm').checked=false;preview()});
 el('images').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.remove!==undefined)photos.splice(Number(b.dataset.remove),1);else if(b.dataset.cover!==undefined)photos.unshift(...photos.splice(Number(b.dataset.cover),1));changed=true;images()};
 async function compress(file){
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>20e6)throw Error('Escolha JPG, PNG ou WebP de até 20 MB.');
  const bitmap=await createImageBitmap(file);
  try{
   const scale=Math.min(1,1400/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');
   canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
   const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
   for(const quality of [.86,.73,.60,.45,.30]){const data=canvas.toDataURL('image/jpeg',quality).split(',')[1];if(data.length<=320000)return {data}}
   throw Error('Não foi possível compactar esta foto. Tente uma imagem menor.');
  }finally{bitmap.close()}
 }
 async function add(files){if(adding||busy||!files.length)return;const remaining=6-photos.length;if(files.length>remaining){msg('Você pode adicionar mais '+remaining+' foto(s).');return}adding=true;el('pick').disabled=true;el('pick').textContent='Preparando fotos…';msg('');
  try{const next=[];for(const file of files)next.push(await compress(file));photos.push(...next);changed=true}catch(e){msg(e.message)}finally{adding=false;el('pick').textContent='+ Adicionar fotos';el('files').value='';images()}
 }
 el('pick').onclick=()=>el('files').click();el('files').onchange=()=>add([...el('files').files]);
 for(const event of ['dragover','drop'])el('drop').addEventListener(event,e=>{e.preventDefault();if(event==='drop')add([...e.dataTransfer.files])});
 function specifications(){const entries=[];for(const line of el('specs').value.split('\n')){if(!line.trim())continue;const i=line.indexOf(':');if(i<1||!line.slice(i+1).trim())throw Error('Na ficha técnica, use “Característica: valor”, uma por linha.');entries.push([line.slice(0,i).trim(),line.slice(i+1).trim()])}return Object.fromEntries(entries)}
 form.onsubmit=async e=>{
  e.preventDefault();if(busy||adding)return;
  const action=e.submitter?.value||'draft';
  try{
   if(action==='publish'&&(!urlOk(el('link').value.trim())||!el('confirm').checked))throw Error('Informe e confira o link de afiliado antes de publicar.');
   if(action==='publish'&&(photos.length||el('description').value.trim()||el('summary').value.trim())&&!el('rights').checked)throw Error('Confirme a autorização de uso das fotos e dos textos.');
   if(action==='publish'&&!photos.length&&!confirm('O produto ainda não tem foto. Publicar mesmo assim?'))return;
   if(action==='draft'&&current?.publication&&!confirm('Retirar o produto do site e salvar como rascunho?'))return;
   const input={action,revision:current?.revision,name:el('name').value,category:el('category').value,width:el('width').value===''?null:Number(el('width').value),description:el('description').value,summary:el('summary').value,attributes:specifications(),images:photos,contentRights:el('rights').checked,url:el('link').value.trim(),confirmed:el('confirm').checked,price:el('price').value===''?null:Number(el('price').value),priceConfirmed:el('price-confirm').checked};
   busy=true;el('publish').disabled=el('draft').disabled=true;msg('');
   await call('manual'+(current?'/'+current.id:''),input);
   changed=false;visible(false);current=null;photos=[];await load();notify(action==='publish'?'Produto publicado no site.':'Rascunho salvo.');
  }catch(e){msg(e.message);if(!editor.hidden)el('error').scrollIntoView({block:'nearest'});else notify(e.message,true)}finally{busy=false;el('publish').disabled=el('draft').disabled=false}
 };
 window.addEventListener('beforeunload',e=>{if(changed)e.preventDefault()});
})();
