const key='openwave-BUILDID'
self.oninstall=e=>e.waitUntil((async()=>{const c=await caches.open(key);await c.addAll(['./','./manifest.webmanifest','./icon.svg','./192.png','./512.png',...ASSETS])})())
self.onactivate=e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith('openwave-')&&k!==key)await caches.delete(k);await clients.claim()})())
self.onfetch=e=>{const u=new URL(e.request.url);if(u.origin===location.origin&&u.protocol.startsWith('http')&&e.request.method==='GET')e.respondWith(caches.open(key).then(c=>c.match(e.request,{ignoreVary:true})).then(r=>r||fetch(e.request)))}

