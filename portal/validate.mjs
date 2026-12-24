const slug=s=>typeof s==='string'&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s);
const str=(s,max=6000)=>typeof s==='string'&&s.length<=max;
const https=s=>{try{return new URL(s).protocol==='https:'}catch{return false}};
const image=s=>s===''||typeof s==='string'&&/^[A-Za-z0-9_-]+\.(png|jpe?g|webp)$/i.test(s);
export function validate(d){
  if(!d||typeof d!=='object'||!d.site||!Array.isArray(d.brands)||!Array.isArray(d.categories)||!Array.isArray(d.articles)||!Array.isArray(d.products))throw Error('Formato de conteúdo inválido.');
  const s=d.site;if(!str(s.name,100)||!s.name.trim()||!/^\d{10,15}$/.test(s.whatsapp)||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.email))throw Error('Nome, telefone ou e-mail inválido.');
  if(s.domain&&(!https(s.domain)||new URL(s.domain).pathname!=='/'||new URL(s.domain).search||new URL(s.domain).hash))throw Error('Domínio deve ser uma origem HTTPS, sem caminhos ou parâmetros.');
  if(s.ga4&&!/^G-[A-Z0-9]+$/.test(s.ga4))throw Error('ID GA4 inválido.');
  if(s.adsEnabled&&(!/^ca-pub-\d+$/.test(s.adsensePublisher)||!/^\d+$/.test(s.adsenseSlot)))throw Error('Informe publisher e slot válidos do AdSense antes de ativá-lo.');
  for(const arr of [d.brands,d.categories,d.products,d.articles]){const keys=new Set();for(const x of arr){if(!slug(x.slug)||keys.has(x.slug))throw Error('Identificador duplicado ou inválido: '+x.slug);keys.add(x.slug)}}
  const categoryKeys=new Set(d.categories.map(c=>c.slug)),brandKeys=new Set(d.brands.map(b=>b.slug));
  for(const b of d.brands){if(!str(b.name,200)||!str(b.headline)||!str(b.description)||!image(b.image)||!Array.isArray(b.categories)||!b.categories.every(x=>categoryKeys.has(x))||(b.catalogUrl&&!https(b.catalogUrl)))throw Error('Marca inválida: '+b.slug);}
  for(const c of d.categories){if(!brandKeys.has(c.brand)||!str(c.name,200)||!str(c.short,100)||!str(c.description)||!str(c.alt)||!image(c.image)||!Array.isArray(c.criteria)||!c.criteria.every(x=>str(x))||!Array.isArray(c.questions)||!c.questions.every(x=>Array.isArray(x)&&x.length===2&&x.every(y=>str(y)))||!str(c.retail)||!str(c.marketSearch))throw Error('Categoria inválida: '+c.slug);}
  for(const p of d.products){if(!p.name?.trim()||!str(p.name,200)||!str(p.description)||!str(p.specifications||'')||!categoryKeys.has(p.category)||!image(p.image||'')||(p.affiliateUrl&&!https(p.affiliateUrl)))throw Error('Produto inválido: '+p.slug);}
  for(const a of d.articles){if(!a.title?.trim()||!str(a.title,200)||!str(a.summary)||!categoryKeys.has(a.category)||!Array.isArray(a.sections)||a.sections.length<1||!a.sections.every(x=>Array.isArray(x)&&x.length===2&&x.every(y=>str(y))))throw Error('Guia inválido: '+a.slug);}
  return d;
}
