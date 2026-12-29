'use strict';
// This first-party script is inert until the visitor opts in. No Google request is made before that.
(function(){
 const id=document.currentScript?.dataset.measurement;
 if(!/^G-[A-Z0-9]{10}$/.test(id||''))return;
 const key='conecta_analytics_consent_v1',panel=document.getElementById('analytics-consent'),settings=document.getElementById('analytics-settings');
 if(!panel||!settings)return;
 let choice=null,started=false;
 function readChoice(){try{const v=localStorage.getItem(key);return v==='granted'||v==='denied'?v:null}catch{return null}}
 function saveChoice(v){choice=v;try{localStorage.setItem(key,v)}catch{}}
 function removeCookies(){
  for(const cookie of document.cookie.split(';')){
   const name=cookie.split('=')[0].trim();if(name!=='_ga'&&!/^_ga_[A-Z0-9]+$/i.test(name))continue;
   for(const domain of ['',location.hostname,'.'+location.hostname])document.cookie=name+'=; Max-Age=0; path=/; SameSite=Lax; Secure'+(domain?'; domain='+domain:'');
  }
 }
 // Never report search parameters, URL fragments, affiliate URL or referrer paths.
 const pageLocation=location.origin+location.pathname;
 let pageReferrer='';try{const r=new URL(document.referrer);if(['https:','http:'].includes(r.protocol))pageReferrer=r.origin+'/'}catch{}
 const pageTitle=document.title.slice(0,150);
 const pageFields={page_location:pageLocation,page_referrer:pageReferrer,page_title:pageTitle};
 function gtag(){window.dataLayer.push(arguments)}
 function track(name,params={}){if(started&&choice==='granted')gtag('event',name,{...pageFields,...params})}
 function productFields(a){return {product_id:a.dataset.affiliateProduct,product_name:(a.dataset.productName||'').slice(0,100),product_category:a.dataset.productCategory,merchant:'mercado_livre'}}
 function start(){
  if(started||choice!=='granted')return;
  started=true;window['ga-disable-'+id]=false;
  window.dataLayer=window.dataLayer||[];window.gtag=gtag;
  gtag('consent','default',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
  gtag('consent','update',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
  gtag('js',new Date());
  gtag('set',pageFields);
  gtag('config',id,{send_page_view:false,allow_google_signals:false,allow_ad_personalization_signals:false,...pageFields});
  track('page_view');
  if(/^\/produto\/[a-f0-9-]{36}\/$/.test(location.pathname)){
   const a=document.querySelector('a[data-affiliate-product]');
   if(a)track('product_view',productFields(a));
  }
  const script=document.createElement('script');script.async=true;script.src='https://www.googletagmanager.com/gtag/js?id='+encodeURIComponent(id);document.head.appendChild(script);
 }
 function decide(v){
  if(v!=='granted'&&v!=='denied')return;
  const reload=v==='denied'&&started;
  if(v==='denied'){window['ga-disable-'+id]=true;removeCookies()}
  saveChoice(v);panel.hidden=true;
  if(reload){location.reload();return}if(v==='granted')start();
 }
 choice=readChoice();settings.hidden=false;
 panel.hidden=choice!==null;
 settings.addEventListener('click',()=>{panel.hidden=false;panel.querySelector('button')?.focus()});
 panel.querySelectorAll('[data-analytics-choice]').forEach(b=>b.addEventListener('click',()=>decide(b.dataset.analyticsChoice)));
 function outbound(e){
  if(choice!=='granted'||!started||e.defaultPrevented)return;
  if(e.type==='auxclick'&&e.button!==1)return;
  const a=e.target?.closest?.('a[data-affiliate-product]');if(!a)return;
  track('affiliate_click',productFields(a));
 }
 document.addEventListener('click',outbound);
 document.addEventListener('auxclick',outbound);
 if(choice==='granted')start();else if(choice==='denied')window['ga-disable-'+id]=true;
})();
