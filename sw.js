const N='match-v6';
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(N).then(c=>c.addAll(['./','index.html'].map(u=>new Request(u,{cache:'reload'})))))});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('match-')&&x!==N).map(x=>caches.delete(x))))));
self.addEventListener('fetch',e=>e.respondWith(caches.open(N).then(c=>c.match(e.request)).then(r=>r||fetch(e.request))));
