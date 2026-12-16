// Local ad slots. Tries the site API (admin-managed ad) first, falls back to ads.json. Each slot: null (shows "advertise with us") or {title,text,link,image}. No tracking, no third-party scripts.
(async()=>{let d={};try{const r=await fetch('/api/ad',{cache:'no-store'});const j=await r.json();if(j&&j.ok&&j.ad&&j.ad.title){d={home:j.ad,tools:j.ad,services:j.ad}}}catch(e){}
if(!Object.keys(d).length){try{d=await (await fetch('ads.json',{cache:'no-store'})).json()}catch(e){}}
document.querySelectorAll('[data-ad]').forEach(el=>{const a=d[el.dataset.ad];const box=document.createElement('div');box.className='ad';
const tag=document.createElement('span');tag.className='adtag';tag.textContent='إعلان';box.appendChild(tag);
if(a&&a.title){const b=document.createElement(a.link?'a':'div');if(a.link){b.href=a.link;b.rel='sponsored noopener';b.target='_blank'}
if(a.image){const i=document.createElement('img');i.src=a.image;i.alt=a.title;b.appendChild(i)}
const t=document.createElement('strong');t.textContent=a.title;b.appendChild(t);const p=document.createElement('p');p.textContent=a.text||'';b.appendChild(p);box.appendChild(b)}
else{const p=document.createElement('p');p.innerHTML='<strong>مساحة إعلانية</strong><br><small><a href="mailto:contact@example.com?subject='+encodeURIComponent(tr('أعلن معنا'))+'">أعلن معنا</a></small>';box.appendChild(p)}
el.appendChild(box)})})();
