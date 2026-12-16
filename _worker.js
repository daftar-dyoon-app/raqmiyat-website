// Cloudflare Pages advanced-mode worker. Bindings: SUBS (KV), DB (D1), ADMIN_PIN (secret: the admin panel PIN)
const J=(o,s=200)=>new Response(JSON.stringify(o),{status:s,headers:{'content-type':'application/json','cache-control':'no-store'}});
const EMAIL=/^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
const hex=async s=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))].map(b=>b.toString(16).padStart(2,'0')).join('');
function newToken(){const b=crypto.getRandomValues(new Uint8Array(24));return btoa(String.fromCharCode(...b)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
async function limited(env,req,prefix,max){const ip=req.headers.get('cf-connecting-ip')||'x';const k=prefix+ip;const n=parseInt(await env.SUBS.get(k)||'0',10);if(n>=max)return true;await env.SUBS.put(k,String(n+1),{expirationTtl:3600});return false}
function mask(e){const [u,d]=e.split('@');return (u.length<=2?u[0]:u.slice(0,2))+'***@'+d}
const cut=(s,n)=>String(s||'').trim().slice(0,n);

// --- D1 schema, created once per isolate ---
let schemaP=null;
function ensureSchema(env){
  if(!schemaP)schemaP=env.DB.batch([
    env.DB.prepare('CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY AUTOINCREMENT,service TEXT,name TEXT,contact TEXT,details TEXT,status TEXT DEFAULT \'new\',created_at TEXT)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS ratings(tool TEXT PRIMARY KEY,stars INTEGER DEFAULT 0,count INTEGER DEFAULT 0)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS kv(k TEXT PRIMARY KEY,v TEXT)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS stats(day TEXT,page TEXT,views INTEGER DEFAULT 0,PRIMARY KEY(day,page))'),
  ]);
  return schemaP;
}

async function hmac(key,msg){
  const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  return hex2(await crypto.subtle.sign('HMAC',k,new TextEncoder().encode(msg)));
}
const hex2=async b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
async function adminToken(env){const exp=Date.now()+12*3600*1000;return exp+'.'+await hmac(env.ADMIN_PIN,'adm:'+exp)}
async function checkAdmin(env,body){
  const t=String(body.token||'');
  const m=t.match(/^(\d{13,})\.([0-9a-f]{64})$/);
  if(!m)return false;
  if(+m[1]<Date.now())return false;
  return (await hmac(env.ADMIN_PIN,'adm:'+m[1]))===m[2];
}
async function subCount(env){
  let n=0,cursor;
  do{const r=await env.SUBS.list({prefix:'e:',cursor,limit:1000});n+=r.keys.length;cursor=r.list_complete?null:r.cursor}while(cursor);
  return n;
}

export default{async fetch(req,env){
const url=new URL(req.url);
const path=url.pathname;

// لعبة أبطال الرياضيات تُوزَّع كتطبيق أندرويد فقط: لا مسار عام يقدّم نسخة اللعب بالمتصفح.
if(path==='/abtal'||path==='/abtal/'||path.startsWith('/abtal/'))return Response.redirect(new URL('/app.html',url).toString(),301);

// ---------- existing subscribe/manage (KV), unchanged ----------
if(path==='/subscribe'||(path==='/manage'&&req.method==='POST')){
 if(req.method!=='POST')return J({ok:false},405);
 let b;try{b=await req.json()}catch{return J({ok:false},400)}
 if(path==='/subscribe'){
  if(b.website)return J({ok:true});
  const email=String(b.email||'').trim().toLowerCase();
  if(!EMAIL.test(email)||b.consent!==true)return J({ok:false},400);
  if(await limited(env,req,'rl:',10))return J({ok:false},429);
  const key='e:'+email;
  if(await env.SUBS.get(key))return J({ok:true,existing:true});
  const token=newToken(),h=await hex(token);
  await env.SUBS.put('k:'+h,email);
  await env.SUBS.put(key,JSON.stringify({t:new Date().toISOString(),consent:true,k:h}));
  return J({ok:true,token});
 }
 const token=String(b.token||'').trim();
 if(!/^[A-Za-z0-9_-]{20,64}$/.test(token))return J({ok:false},404);
 if(await limited(env,req,'rm:',30))return J({ok:false},429);
 const h=await hex(token),email=await env.SUBS.get('k:'+h);
 if(!email)return J({ok:false},404);
 if(b.action==='cancel'){await env.SUBS.delete('e:'+email);await env.SUBS.delete('k:'+h);return J({ok:true,cancelled:true})}
 return J({ok:true,email:mask(email)});
}

// ---------- public API ----------
if(path==='/api/order'&&req.method==='POST'){
 let b;try{b=await req.json()}catch{return J({ok:false},400)}
 if(b.website)return J({ok:true});
 const service=cut(b.service,80),name=cut(b.name,80),contact=cut(b.contact,120),details=cut(b.details,4000);
 if(!details||!contact)return J({ok:false},400);
 if(await limited(env,req,'ro:',6))return J({ok:false},429);
 await ensureSchema(env);
 const ins=await env.DB.prepare('INSERT INTO orders(service,name,contact,details,created_at) VALUES(?,?,?,?,?)')
   .bind(service,name,contact,details,new Date().toISOString()).run();
 return J({ok:true,id:ins.meta.last_row_id});
}

if(path==='/api/order-status'&&req.method==='GET'){
 const id=+url.searchParams.get('id')|0;
 const contact=cut(url.searchParams.get('contact'),120).trim();
 if(!id||!contact)return J({ok:false},400);
 if(await limited(env,req,'ros:',30))return J({ok:false},429);
 await ensureSchema(env);
 const row=await env.DB.prepare('SELECT status,contact FROM orders WHERE id=?').bind(id).first();
 if(!row||String(row.contact).trim()!==contact)return J({ok:false},404);
 return J({ok:true,status:row.status});
}

if(path==='/api/rate'&&req.method==='POST'){
 let b;try{b=await req.json()}catch{return J({ok:false},400)}
 const tool=cut(b.tool,30);
 const stars=+b.stars;
 if(!/^[a-z0-9-]{1,30}$/.test(tool)||!(stars>=1&&stars<=5))return J({ok:false},400);
 if(await limited(env,req,'rr:',20))return J({ok:false},429);
 await ensureSchema(env);
 await env.DB.prepare('INSERT INTO ratings(tool,stars,count) VALUES(?,?,1) ON CONFLICT(tool) DO UPDATE SET stars=stars+?,count=count+1')
   .bind(tool,stars,stars).run();
 const row=await env.DB.prepare('SELECT stars,count FROM ratings WHERE tool=?').bind(tool).first();
 return J({ok:true,avg:row.stars/row.count,count:row.count});
}

if(path==='/api/ratings'&&req.method==='GET'){
 const tool=cut(url.searchParams.get('tool'),30);
 if(!/^[a-z0-9-]{1,30}$/.test(tool))return J({ok:false},400);
 await ensureSchema(env);
 const row=await env.DB.prepare('SELECT stars,count FROM ratings WHERE tool=?').bind(tool).first();
 if(!row)return J({ok:true,avg:0,count:0});
 return J({ok:true,avg:row.stars/row.count,count:row.count});
}

if(path==='/api/stats'&&req.method==='POST'){
 let b;try{b=await req.json()}catch{return J({ok:true})}
 const p=cut(b.p,60);
 if(!/^\/[a-z0-9.\-\/]*$/.test(p))return J({ok:true});
 if(await limited(env,req,'rs:',60))return J({ok:true});
 await ensureSchema(env);
 const day=new Date().toISOString().slice(0,10);
 await env.DB.prepare('INSERT INTO stats(day,page,views) VALUES(?,?,1) ON CONFLICT(day,page) DO UPDATE SET views=views+1').bind(day,p).run();
 return J({ok:true});
}

if(path==='/api/ad'&&req.method==='GET'){
 await ensureSchema(env);
 const row=await env.DB.prepare('SELECT v FROM kv WHERE k=?').bind('ad').first();
 if(!row||!row.v)return J({ok:true,ad:null});
 try{return J({ok:true,ad:JSON.parse(row.v)})}catch{return J({ok:true,ad:null})}
}

// ---------- admin API ----------
if(path==='/api/admin/login'&&req.method==='POST'){
 let b;try{b=await req.json()}catch{return J({ok:false},400)}
 if(await limited(env,req,'ra:',8))return J({ok:false},429);
 const p=String(b.pin||'');
 if(!env.ADMIN_PIN)return J({ok:false},503);
 if(p.length!==env.ADMIN_PIN.length||(await hmac(env.ADMIN_PIN,p))!==(await hmac(env.ADMIN_PIN,env.ADMIN_PIN)))return J({ok:false},401);
 return J({ok:true,token:await adminToken(env)});
}

if(path.startsWith('/api/admin/')&&req.method==='POST'){
 let b;try{b=await req.json()}catch{return J({ok:false},400)}
 if(!env.ADMIN_PIN||!(await checkAdmin(env,b)))return J({ok:false},401);
 await ensureSchema(env);
 const op=path.slice('/api/admin/'.length);

 if(op==='overview'){
  const no=await env.DB.prepare("SELECT count(*) c FROM orders WHERE status='new'").first();
  const vw=await env.DB.prepare("SELECT coalesce(sum(views),0) v FROM stats WHERE day>=date('now','-30 day')").first();
  const rt=await env.DB.prepare('SELECT coalesce(sum(stars),0) s,coalesce(sum(count),0) c FROM ratings').first();
  const subs=await subCount(env);
  return J({ok:true,new_orders:no.c,subscribers:subs,views_30d:vw.v,avg_rating:rt.c?rt.s/rt.c:0,rated_tools:rt.c});
 }
 if(op==='orders'){
  const r=await env.DB.prepare('SELECT id,service,name,contact,details,status,created_at FROM orders ORDER BY id DESC LIMIT 100').all();
  return J({ok:true,orders:r.results});
 }
 if(op==='order-done'){
  await env.DB.prepare("UPDATE orders SET status='done' WHERE id=?").bind(+b.id|0).run();
  return J({ok:true});
 }
 if(op==='order-status'){
  const st=String(b.status||'');
  if(['new','working','done'].indexOf(st)<0)return J({ok:false},400);
  await env.DB.prepare('UPDATE orders SET status=? WHERE id=?').bind(st,+b.id|0).run();
  return J({ok:true});
 }
 if(op==='order-delete'){
  await env.DB.prepare('DELETE FROM orders WHERE id=?').bind(+b.id|0).run();
  return J({ok:true});
 }
 if(op==='stats'){
  const r=await env.DB.prepare("SELECT day,page,views FROM stats WHERE day>=date('now','-14 day') ORDER BY day DESC,views DESC LIMIT 300").all();
  return J({ok:true,days:r.results});
 }
 if(op==='ad-get'){
  const row=await env.DB.prepare('SELECT v FROM kv WHERE k=?').bind('ad').first();
  if(!row||!row.v)return J({ok:true});
  try{return J(Object.assign({ok:true},JSON.parse(row.v)))}catch{return J({ok:true})}
 }
 if(op==='ad-set'){
  const ad={title:cut(b.title,120),text:cut(b.text,200),link:cut(b.link,300)};
  if(ad.link&&!/^https?:\/\//.test(ad.link))ad.link='';
  await env.DB.prepare('INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=?').bind('ad',JSON.stringify(ad),JSON.stringify(ad)).run();
  return J({ok:true});
 }
 if(op==='sub-delete'){
  const email=String(b.email||'').trim().toLowerCase();
  if(!EMAIL.test(email))return J({ok:false},400);
  const rec=await env.SUBS.get('e:'+email);
  if(!rec)return J({ok:true,deleted:false});
  try{const j=JSON.parse(rec);if(j.k)await env.SUBS.delete('k:'+j.k)}catch{}
  await env.SUBS.delete('e:'+email);
  return J({ok:true,deleted:true});
 }
 return J({ok:false},404);
}

if(path.startsWith('/api/'))return J({ok:false},404);
return env.ASSETS.fetch(req);
}};
