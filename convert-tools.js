/* Client-side conversions to/from PDF. Needs: pdf-lib, pdf.js, mammoth, html2canvas, JSZip. Files never leave the browser. */
const MAXB=15*1024*1024,PAGE_W=794,PAGE_H=1123,MARG=48;
const AR=/[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/g;
const arRatio=s=>{const l=(s.match(/[A-Za-z\u0600-\u06FF]/g)||[]).length;return l?((s.match(AR)||[]).length/l):0};
function busy(el,on){$(el).innerHTML=on?'<div class="msg">جاري التحويل...</div>':''}
function rowBlank(ctx,y,w){const d=ctx.getImageData(0,y,w,1).data;for(let x=0;x<d.length;x+=16){if(d[x]<245||d[x+1]<245||d[x+2]<245)return false}return true}
async function htmlToPdfBytes(blocks,rtl){
  const doc=await PDFLib.PDFDocument.create();
  const sc=2,pageHpx=(PAGE_H-2*MARG)*sc;
  let i=0;
  while(i<blocks.length){
    const h=document.createElement('div');
    h.style.cssText='position:fixed;left:-10000px;top:0;width:'+PAGE_W+'px;padding:0 '+MARG+'px;box-sizing:border-box;background:#fff;color:#000;font:16px/1.8 Tahoma,"Noto Naskh Arabic",Arial,sans-serif;direction:'+(rtl?'rtl':'ltr')+';overflow-wrap:anywhere';
    h.setAttribute('data-noi18n','1');document.body.appendChild(h);
    while(i<blocks.length){h.appendChild(blocks[i].cloneNode(true));i++;if(h.offsetHeight>5500)break}
    h.querySelectorAll('li').forEach(li=>{const d=document.createElement('div');d.innerHTML='\u2022 '+li.innerHTML;d.style.margin='0 12px';li.replaceWith(d)});
    h.querySelectorAll('ul,ol').forEach(u=>{u.style.paddingInlineStart='0';u.style.listStyle='none'});
    h.querySelectorAll('img').forEach(im=>{im.style.maxWidth='100%';im.style.height='auto'});
    h.querySelectorAll('table').forEach(t=>{t.style.borderCollapse='collapse'});
    h.querySelectorAll('td,th').forEach(c=>{c.style.border='1px solid #999';c.style.padding='4px 6px'});
    h.querySelectorAll('p,li,td,th,h1,h2,h3,h4,h5,h6').forEach(e=>e.setAttribute('dir','auto'));
    const cv=await html2canvas(h,{scale:sc,backgroundColor:'#ffffff',logging:false});
    document.body.removeChild(h);
    const ctx=cv.getContext('2d',{willReadFrequently:true});
    let y=0;
    while(y<cv.height){
      let end=Math.min(y+pageHpx,cv.height);
      if(end<cv.height){for(let k=0;k<160*sc&&end-k>y+200;k+=2){if(rowBlank(ctx,end-k,cv.width)){end=end-k;break}}}
      const pc=document.createElement('canvas');pc.width=PAGE_W*sc;pc.height=PAGE_H*sc;
      const pcx=pc.getContext('2d');pcx.fillStyle='#fff';pcx.fillRect(0,0,pc.width,pc.height);
      pcx.drawImage(cv,0,y,cv.width,end-y,0,MARG*sc,cv.width,end-y);
      const blob=await new Promise(r=>pc.toBlob(r,'image/jpeg',0.88));
      const im=await doc.embedJpg(await blob.arrayBuffer());
      const pg=doc.addPage([595.28,841.89]);pg.drawImage(im,{x:0,y:0,width:595.28,height:841.89});
      y=end;
    }
  }
  return await doc.save();
}
async function docx2pdf(){try{
  const f=$('d2p').files[0];if(!f)return msg('o6','اختر ملفاً');
  if(!/\.docx$/i.test(f.name))return msg('o6','اختر ملف Word بصيغة docx');
  if(f.size>MAXB)return msg('o6','الملف كبير جداً');
  busy('o6',1);
  const r=await mammoth.convertToHtml({arrayBuffer:await rd(f)});
  const tmp=document.createElement('div');tmp.innerHTML=r.value;
  const blocks=[...tmp.children];if(!blocks.length)return msg('o6','لا يوجد نص في الملف');
  const rtl=arRatio(tmp.textContent)>0.5;
  const bytes=await htmlToPdfBytes(blocks,rtl);
  msg('o6','تم. راجع الملف: قد تظهر أخطاء مع العربي.');dl('o6',bytes,'document.pdf','application/pdf')
}catch(e){msg('o6','خطأ: '+e.message)}}
async function txt2pdf(){try{
  const f=$('t2p').files[0];if(!f)return msg('o7','اختر ملفاً');
  if(f.size>MAXB/10)return msg('o7','الملف كبير جداً');
  busy('o7',1);
  const t=new TextDecoder('utf-8').decode(await rd(f));
  const blocks=t.replace(/\r/g,'').split('\n').map(l=>{const p=document.createElement('p');p.style.margin='0';p.style.whiteSpace='pre-wrap';p.textContent=l||'\u00a0';return p});
  if(!t.trim())return msg('o7','لا يوجد نص في الملف');
  const bytes=await htmlToPdfBytes(blocks,arRatio(t)>0.5);
  msg('o7','تم. راجع الملف: قد تظهر أخطاء مع العربي.');dl('o7',bytes,'text.pdf','application/pdf')
}catch(e){msg('o7','خطأ: '+e.message)}}
const xe=s=>s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
async function pdf2docx(){try{
  const f=$('p2d').files[0];if(!f)return msg('o8','اختر ملفاً');
  if(f.size>MAXB)return msg('o8','الملف كبير جداً');
  busy('o8',1);
  const pdf=await pdfjsLib.getDocument({data:await rd(f)}).promise;
  const paras=[];let any=false;
  for(let p=1;p<=pdf.numPages;p++){
    const c=await(await pdf.getPage(p)).getTextContent();
    const its=c.items.filter(x=>x.str&&x.str.trim());
    const lines=[];
    its.sort((a,b)=>b.transform[5]-a.transform[5]);
    for(const it of its){const y=it.transform[5],h=it.height||10;const L=lines.find(l=>Math.abs(l.y-y)<h*0.5);if(L)L.items.push(it);else lines.push({y,h,items:[it]})}
    lines.sort((a,b)=>b.y-a.y);
    let cur=null,prevY=null,gaps=[];
    for(let k=1;k<lines.length;k++)gaps.push(lines[k-1].y-lines[k].y);
    gaps.sort((a,b)=>a-b);const p20=gaps.length>3?gaps[Math.floor(gaps.length*0.2)]:0;
    for(const l of lines){
      const txt0=l.items.map(i=>i.str).join('');
      const rtl=arRatio(txt0)>0.5;
      l.items.sort((a,b)=>rtl?b.transform[4]-a.transform[4]:a.transform[4]-b.transform[4]);
      const txt=l.items.map(i=>i.str).join(' ').replace(/\s+/g,' ').trim();
      if(!txt)continue;any=true;
      if(cur&&prevY!==null&&(prevY-l.y)<=Math.max(l.h*1.65,p20*1.4)&&cur.rtl===rtl)cur.t+=' '+txt;
      else{cur={t:txt,rtl};paras.push(cur)}
      prevY=l.y;
    }
    cur=null;prevY=null;if(p<pdf.numPages)paras.push({pb:true});
  }
  if(!any)return msg('o8','لا يوجد نص في الملف، غالباً صورة ممسوحة');
  const body=paras.map(p=>p.pb?'<w:p><w:r><w:br w:type="page"/></w:r></w:p>':'<w:p><w:pPr>'+(p.rtl?'<w:bidi/><w:jc w:val="left"/>':'')+'</w:pPr><w:r><w:rPr>'+(p.rtl?'<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:rtl/><w:szCs w:val="24"/>':'<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>')+'<w:sz w:val="24"/></w:rPr><w:t xml:space="preserve">'+xe(p.t)+'</w:t></w:r></w:p>').join('');
  const z=new JSZip();
  z.file('[Content_Types].xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  z.file('_rels/.rels','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  z.file('word/document.xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+body+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>');
  const out=await z.generateAsync({type:'uint8array',compression:'DEFLATE'});
  msg('o8','تم. النص فقط، بدون صور أو جداول. راجع الملف: قد تظهر أخطاء مع العربي.');dl('o8',out,'document.docx','application/vnd.openxmlformats-officedocument.wordprocessingml.document')
}catch(e){msg('o8','خطأ: '+e.message)}}
