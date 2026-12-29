// 第一次打開後，沒有網路也能用
const V='pdfkey-6',CORE=['./','index.html','app.js?v=6','key.js?v=6','zip.js?v=6','lib/template.bin','lib/title.woff2','lib/pdf.min.mjs','lib/pdf.worker.min.mjs','lib/pptxgen.bundle.js'];
addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(CORE.map(u=>new Request(u,{cache:'reload'})))).then(()=>skipWaiting())));
addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('pdfkey-')&&x!==V).map(x=>caches.delete(x)))).then(()=>clients.claim())));
addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
  e.respondWith(fetch(e.request.mode==='navigate'?new Request(e.request.url,{cache:'no-cache'}):e.request,e.request.mode==='navigate'?{}:{cache:'no-cache'}).then(r=>{if(r.ok){const c=r.clone();caches.open(V).then(x=>x.put(e.request,c))}return r}).catch(()=>caches.match(e.request,{ignoreSearch:true})))});
