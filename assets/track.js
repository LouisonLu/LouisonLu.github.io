(()=>{
 'use strict';
 try {
  const safe=fn=>(...args)=>{ try { fn(...args); } catch (_) {} };
  const startTime=performance.now(),queue=[];
  let webgl='none',lcp=0,longtasks=0,errors=0;
  const now=()=>performance.now();
  const secs=ms=>Math.min(1800,Math.max(0,Math.floor(ms / 1000)));
  const listen=(el,type,fn,opts)=>el&&el.addEventListener(type,safe(fn),opts);
  listen(window,'site:webgl',e=>{ webgl=e.detail.ok?'ok':'fallback'; });
  const observe=(type,fn)=>{ try { const o=new PerformanceObserver(safe(list=>list.getEntries().forEach(fn))); o.observe({ type,buffered: true }); return o; } catch (_) { return null; } };
  const lp=observe('largest-contentful-paint',e=>{ lcp=Math.round(e.startTime); });
  const lt=observe('longtask',e=>{ if (e.startTime<startTime+10000&&e.duration>50) longtasks++; });
  let ret='new';
  try { if (localStorage.getItem('lv_seen')) ret='returning'; else localStorage.setItem('lv_seen',new Date().toISOString().slice(0,10)); } catch (_) {}
  function source() {
   let host='',utm='';
   try { host=new URL(document.referrer).hostname.toLowerCase(); } catch (_) {}
   try { utm=(new URLSearchParams(location.search).get('utm_source')||'').toLowerCase(); } catch (_) {}
   const s=host+' '+utm;
   if (host && host===location.hostname) return 'internal';
   if (/scholar\.google|\bscholar\b/.test(s)) return 'scholar';
   if (/google/.test(s)) return 'google';
   if (/arxiv/.test(s)) return 'arxiv';
   if (/linkedin/.test(s)) return 'linkedin';
   if (/pwp-360\.github\.io|anonymoususer020\.github\.io|pwp_page/.test(s)) return 'pwp_page';
   if (/heaveho-humanoid\.github\.io|heaveho_page/.test(s)) return 'heaveho_page';
   if (/github/.test(s)) return 'github';
   return host||utm?'other':'direct';
  }
  const src=source();
  function common() {
   const width=innerWidth,coarse=matchMedia('(pointer: coarse)').matches;
   return { dev: width<768?'mobile':(width<1100&&coarse?'tablet':'desktop'),theme: document.documentElement.dataset.theme==='dark'?'dark':'light',ret,src };
  }
  function flush() {
   try {
    if (!window.umami||typeof window.umami.track!=='function') return;
    while (queue.length) { const item=queue.shift(); try { window.umami.track(item[0],item[1]); } catch (_) {} }
   } catch (_) {}
  }
  function send(name,data) { try { if (now()-startTime>30000 && !window.umami) return; queue.push([name,Object.assign(common(),data)]); flush(); } catch (_) {} }
  let retry=0;
  const timer=setInterval(safe(()=>{ flush(); if (++retry>=15) { clearInterval(timer); queue.length=0; } }),2000);
  listen(window,'error',e=>{
   if (errors++>=3) return;
   const msg=String(e.message||'error').replace(/(?:https?:\/\/|file:\/\/)[^\s)]+/gi,'[url]').replace(/(?:\/?[\w.-]+\/)+[\w.-]+/g,'[path]').slice(0,80);
   let file=''; try { file=new URL(e.filename).pathname.split('/').pop().slice(0,60); } catch (_) {}
   send('js_error',{ msg,src_file: file });
  });
  function start() {
   const ids=['intro','pwp','heaveho','engineering','about'];
   const visible={},times={},sent={},plays={},counts={},prevs={},intersecting=new Set();
   let depth='',last='',part=0,ended=false,dead=0,rage=0,clicks=[],dir=0,scrollY=window.scrollY,drag=false,moveAt=0;
   ids.forEach(id=>{ times[id]=0; sent[id]=0; });
   function section(el) { const s=el&&el.closest&&el.closest('section'); return s&&ids.includes(s.id)?s.id:''; }
   function mark(t) { ids.forEach(id=>{ if (visible[id]) { times[id] += t-visible[id]; visible[id]=t; } }); }
   function end(w,t) {
    const s=plays[w]; if (!s) return;
    clearTimeout(s.timer); delete plays[w];
    const dur=secs((s.video?s.elapsed:s.last-s.start));
    if (dur<1) return;
    counts[w]=(counts[w]||0)+1;
    send('play',{ w,sec: dur,nth: counts[w],returned: !!s.returned,after_sec: secs(s.start-startTime) });
    prevs[w]={ section: s.section,at: t }; return true;
   }
   function input(w,id,video) {
    if (document.hidden) return;
    const t=now(); let s=plays[w];
    if (!s) {
     let returned=false,prev=prevs[w];
     if (prev) ids.forEach(x=>{ if (x!==prev.section&&(times[x]-(prev.times[x]||0)+(visible[x]?t-visible[x]:0))>=3000) returned=true; });
     s=plays[w]={ start: t,last: t,section: id,returned,video,elapsed: 0 };
    }
    s.last=t;
    if (!video) { clearTimeout(s.timer); s.timer=setTimeout(safe(()=>finish(w)),3000); }
   }
   function finish(w) { const t=now(); if (end(w,t)) { mark(t); prevs[w].times=Object.assign({},times); } }
   const io='IntersectionObserver' in window&&new IntersectionObserver(safe(entries=>{
    const t=now(); mark(t);
    entries.forEach(e=>{
     const id=e.target.id;
     if (e.isIntersecting&&!document.hidden) intersecting.add(id);
     else intersecting.delete(id);
    });
    // At a shared edge the line can intersect both adjacent sections.
    const current=Array.from(intersecting).pop();
    Object.keys(visible).forEach(id=>{
     if (id===current) return;
     delete visible[id]; Object.keys(plays).forEach(w=>{ if (plays[w].section===id) finish(w); });
    });
    if (current) { visible[current]=t; last=current; if (ids.indexOf(current)>ids.indexOf(depth)) depth=current; }
   }),{ rootMargin: '-50% 0px -50% 0px', threshold: 0 });
   ids.forEach(id=>{ const el=document.getElementById(id); if (el&&io) io.observe(el); });
   function leave() {
    if (ended) return; ended=true;
    const t=now(); mark(t); Object.keys(plays).forEach(finish);
    const data={ maxdepth: depth,last }; ids.forEach(id=>{ data['s_'+id]=secs(times[id]-sent[id]); sent[id]=times[id]; });
    if (++part>1) data.part=part; send('dwell',data); flush();
    ids.forEach(id=>{ delete visible[id]; });
    intersecting.clear();
   }
   listen(window,'pagehide',leave);
   listen(document,'visibilitychange',()=>{
    if (document.hidden) leave(); else { ended=false; if (io) { io.disconnect(); ids.forEach(id=>{ const el=document.getElementById(id); if (el) io.observe(el); }); } }
   });
   listen(document,'pointerdown',e=>{ if (e.target.closest('#pwp-pano canvas')) drag=true; },{ passive: true });
   listen(window,'pointerup',()=>{ drag=false; },{ passive: true });
   listen(window,'pointercancel',()=>{ drag=false; },{ passive: true });
   listen(document,'pointermove',e=>{
    const t=now(); if (t-moveAt<200) return; moveAt=t;
    if (drag&&e.target.closest('#pwp-pano canvas')) input('pwp_pano','pwp');
    else if (!drag && !e.target.closest('p,h1,h2,h3,li,a,button,video,figure,img,.word-links,.site-header')) input('gaze',last||'intro');
   },{ passive: true });
   listen(window,'scroll',()=>{
    const y=window.scrollY,d=Math.sign(y-scrollY); scrollY=y;
    if (visible.heaveho&&d&&dir&&d!==dir) input('heaveho','heaveho');
    if (d) dir=d;
   },{ passive: true });
   ['pwp-teaser','team-video','pano-video'].forEach(id=>{
    const video=document.getElementById(id),w='video_'+id.replace(/-/g,'_'),sec=id==='team-video'?'heaveho':'pwp';
    let tick=0;
    listen(video,'playing',()=>{ input(w,sec,true); tick=now(); });
    listen(video,'timeupdate',()=>{ if (plays[w]&&tick&&!video.paused) { const t=now(); plays[w].elapsed += Math.min(t-tick,1500); tick=t; } });
    ['pause','ended','waiting'].forEach(event=>listen(video,event,()=>{ if (plays[w]&&tick) plays[w].elapsed += Math.min(now()-tick,1500); tick=0; if (event!=='waiting') finish(w); }));
   });
   listen(document,'click',e=>{
    const el=e.target,from=section(el),tag=el.tagName.toLowerCase(),cls=String(el.classList&&el.classList[0]||'').slice(0,30);
    clicks=clicks.filter(c=>now()-c.t<=800); clicks.push({ t: now(),x: e.clientX,y: e.clientY });
    if (rage<3&&clicks.length>=3&&clicks.slice(-3).every(c=>Math.hypot(c.x-e.clientX,c.y-e.clientY)<=30)) { rage++; clicks=[]; send('rage_click',{ from,tag }); }
    if (el.closest('.theme-toggle')) { setTimeout(safe(()=>send('theme_toggle',{ to: document.documentElement.dataset.theme==='dark'?'dark':'light' })),0); return; }
    if (el.closest('.look-around')) { send('click',{ to: 'pano_open', from }); return; }
    if (el.closest('.copy-email')) { send('click',{ to: 'email_copy',from }); return; }
    const a=el.closest('a[href]');
    if (a) {
     const url=new URL(a.getAttribute('href'),document.baseURI),host=url.hostname.toLowerCase();
     let to='other_out';
     if (url.protocol==='mailto:') to='email';
     else if (/Louison_Lu_CV\.pdf$/i.test(url.pathname)) to='cv';
     else if (host===location.hostname) to='internal';
     else if (from==='pwp'||from==='heaveho') { const prefix=from; if (host.includes('arxiv.org')) to=prefix+'_arxiv'; else if (host==='github.com') to=prefix+'_code'; else to=prefix+'_page'; }
     else if (host==='github.com') to='github'; else if (host.includes('linkedin.com')) to='linkedin';
     send('click',{ to,from }); return;
    }
    if (!el.closest('a,button,input,video,canvas,[role="button"],label')&&dead++<10) send('dead_click',{ from,tag,cls });
   },{ passive: true });
  }
  listen(window,'load',()=>{
   const launch=safe(start);
   if ('requestIdleCallback' in window) requestIdleCallback(launch,{ timeout: 1500 }); else setTimeout(launch,1500);
   let frames=[],lastFrame=0;
   function frame(t) { if (t>=startTime+10000) return; if (t>=startTime+2000&&lastFrame) frames.push(t-lastFrame); lastFrame=t; requestAnimationFrame(frame); }
   requestAnimationFrame(frame);
   setTimeout(safe(()=>{
    if (lp) lp.disconnect(); if (lt) lt.disconnect();
    const nav=performance.getEntriesByType('navigation')[0]||{},sorted=frames.sort((a,b)=>a-b);
    if (webgl==='none') { try { const c=document.createElement('canvas'); const gl=c.getContext('webgl'); webgl=gl?'ok':'fallback'; if (gl) gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch (_) { webgl='fallback'; } }
    send('perf',{ ttfb: Math.round(nav.responseStart||0),dcl: Math.round(nav.domContentLoadedEventEnd||0),load: Math.round(nav.loadEventEnd||0),lcp,fps: sorted.length?Math.round(1000 / sorted[Math.floor(sorted.length / 2)]):0,webgl,longtasks });
   }),Math.max(0,12000-(now()-startTime)));
  });
 } catch (_) {}
})();
