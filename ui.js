/* رقميات — shared UI behaviors v2 */
(function(){
var reduced=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
var snap=/[?&]snap\b/.test(location.search); /* instant-final-state mode for screenshots */

/* ---- mobile nav ---- */
document.addEventListener('DOMContentLoaded',function(){
  var nav=document.querySelector('nav');
  var burger=document.getElementById('burger');
  if(burger&&nav)burger.addEventListener('click',function(){nav.classList.toggle('open')});

  /* ---- reveal on scroll ---- */
  if(snap){document.querySelectorAll('.rv').forEach(function(el){el.classList.add('vis')});document.querySelectorAll('[data-count]').forEach(function(el){el.textContent=el.dataset.count});}
  var io='IntersectionObserver'in window?new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('vis');io.unobserve(e.target)}})},{threshold:.12}):null;
  document.querySelectorAll('.rv').forEach(function(el){io?io.observe(el):el.classList.add('vis')});

  /* ---- card pointer glow (desktop) ---- */
  if(matchMedia('(pointer:fine)').matches&&!reduced){
    document.querySelectorAll('.card').forEach(function(c){
      c.addEventListener('pointermove',function(e){var r=c.getBoundingClientRect();var x=e.clientX-r.left,y=e.clientY-r.top;c.style.setProperty('--mx',x+'px');c.style.setProperty('--my',y+'px');
        var px=x/r.width,py=y/r.height;c.style.transform='translateY(-4px) perspective(800px) rotateX('+((0.5-py)*3)+'deg) rotateY('+((px-0.5)*3)+'deg)'});
      c.addEventListener('pointerleave',function(){c.style.transform=''},{passive:true});
    });
  }

  /* ---- animated counters ---- */
  document.querySelectorAll('[data-count]').forEach(function(el){
    var target=parseInt(el.dataset.count,10)||0;
    if(reduced||!io||snap){el.textContent=target;return}
    var done=false;
    var cio=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting&&!done){done=true;
      var t0=null;
      function step(ts){if(!t0)t0=ts;var p=Math.min((ts-t0)/1100,1);el.textContent=Math.round(target*(1-Math.pow(1-p,3)));if(p<1)requestAnimationFrame(step)}
      requestAnimationFrame(step);cio.disconnect()}})},{threshold:.4});
    cio.observe(el);
  });

  /* ---- hero typing rotator ---- */
  var rot=document.querySelector('.rotator [data-rot]');
  if(rot){
    var phrases=[];try{phrases=JSON.parse(rot.dataset.rot)}catch(_){}
    if(phrases.length&&!reduced){
      var pi=0,ci=0,del=false;
      (function tick(){
        var p=phrases[pi];
        rot.textContent=p.slice(0,ci);
        if(!del){ci++;if(ci>p.length){del=true;return setTimeout(tick,1700)}}
        else{ci--;if(ci===0){del=false;pi=(pi+1)%phrases.length}}
        setTimeout(tick,del?32:70);
      })();
    }else if(phrases.length){rot.textContent=phrases[0]}
  }

  /* ---- hero canvas constellation ---- */
  var cv=document.getElementById('heroCanvas');
  if(cv&&!reduced){
    var ctx=cv.getContext('2d'),W,H,pts=[];
    function size(){W=cv.width=cv.offsetWidth*devicePixelRatio;H=cv.height=cv.offsetHeight*devicePixelRatio;
      var n=Math.min(70,Math.floor(cv.offsetWidth/16));pts=[];
      for(var i=0;i<n;i++)pts.push({x:Math.random()*W,y:Math.random()*H,vx:(Math.random()-.5)*.22*devicePixelRatio,vy:(Math.random()-.5)*.22*devicePixelRatio});
    }
    size();addEventListener('resize',size);
    var mx=-9999,my=-9999,mact=false;
    var hero=cv.closest('.hero')||cv.parentElement;
    if(matchMedia('(pointer:fine)').matches){
      hero.addEventListener('pointermove',function(e){var r=cv.getBoundingClientRect();mx=(e.clientX-r.left)*devicePixelRatio;my=(e.clientY-r.top)*devicePixelRatio;mact=true},{passive:true});
      hero.addEventListener('pointerleave',function(){mact=false;mx=my=-9999},{passive:true});
    }
    (function frame(){
      if(document.hidden){requestAnimationFrame(frame);return}
      ctx.clearRect(0,0,W,H);
      for(var i=0;i<pts.length;i++){var p=pts[i];p.x+=p.vx;p.y+=p.vy;
        if(p.x<0||p.x>W)p.vx*=-1;if(p.y<0||p.y>H)p.vy*=-1;
        if(mact){var dxm=mx-p.x,dym=my-p.y,dm=Math.sqrt(dxm*dxm+dym*dym);
          if(dm<150*devicePixelRatio&&dm>1){var f=(1-dm/(150*devicePixelRatio))*.012;p.vx+=dxm*f;p.vy+=dym*f}}
        p.vx=Math.max(-.6*devicePixelRatio,Math.min(.6*devicePixelRatio,p.vx));
        p.vy=Math.max(-.6*devicePixelRatio,Math.min(.6*devicePixelRatio,p.vy));
        for(var j=i+1;j<pts.length;j++){var q=pts[j],dx=p.x-q.x,dy=p.y-q.y,d=dx*dx+dy*dy,max=(130*devicePixelRatio)**2;
          if(d<max){ctx.strokeStyle='rgba(34,195,238,'+(0.14*(1-d/max))+')';ctx.lineWidth=devicePixelRatio;ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.stroke()}}
        ctx.fillStyle='rgba(127,227,255,.5)';ctx.beginPath();ctx.arc(p.x,p.y,1.6*devicePixelRatio,0,7);ctx.fill()}
      if(mact){var g=ctx.createRadialGradient(mx,my,0,mx,my,120*devicePixelRatio);
        g.addColorStop(0,'rgba(34,195,238,.14)');g.addColorStop(1,'rgba(34,195,238,0)');
        ctx.fillStyle=g;ctx.fillRect(mx-120*devicePixelRatio,my-120*devicePixelRatio,240*devicePixelRatio,240*devicePixelRatio)}
      requestAnimationFrame(frame);
    })();
  }

  /* ---- visit beacon (anonymous count) ---- */
  try{
    var body=JSON.stringify({p:location.pathname});
    if(navigator.sendBeacon)navigator.sendBeacon('/api/stats',new Blob([body],{type:'application/json'}));
    else fetch('/api/stats',{method:'POST',body:body,headers:{'content-type':'application/json'},keepalive:true}).catch(function(){});
  }catch(_){}

  /* ---- rating widget ---- */
  document.querySelectorAll('.rate[data-tool]').forEach(function(box){
    var tool=box.dataset.tool;
    var stars=document.createElement('div');stars.className='stars';
    var sum=document.createElement('div');sum.className='rsum';
    var label=document.createElement('div');label.className='rsum';label.style.fontWeight='700';label.style.color='var(--ink)';
    label.textContent='قيّم هذه الأداة';
    box.appendChild(label);box.appendChild(stars);box.appendChild(sum);
    var voted=false,my=0;
    function render(avg,count){
      if(count>0)sum.textContent='التقييم: '+avg.toFixed(1)+' من 5 ('+count+' تقييم)';
      else sum.textContent='لا تقييمات بعد — كن أول من يقيّم';
    }
    for(var i=1;i<=5;i++)(function(v){
      var b=document.createElement('button');b.className='star';b.type='button';b.textContent='★';b.setAttribute('aria-label',v+'/5');
      b.onclick=function(){
        if(voted)return;voted=true;my=v;paint();
        fetch('/api/rate',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({tool:tool,stars:v})})
        .then(function(r){return r.json()}).then(function(d){if(d&&d.ok)render(d.avg,d.count);else sum.textContent='شكراً لتقييمك'})
        .catch(function(){sum.textContent='شكراً لتقييمك'});
      };
      stars.appendChild(b);
    })(i);
    function paint(){[].forEach.call(stars.children,function(b,idx){b.classList.toggle('on',idx<(my||0))})}
    fetch('/api/ratings?tool='+encodeURIComponent(tool)).then(function(r){return r.json()}).then(function(d){if(d&&d.ok)render(d.avg,d.count);else sum.textContent=''}).catch(function(){sum.textContent=''});
  });
});
})();
