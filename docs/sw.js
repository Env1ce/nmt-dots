const cacheName='nmt-dots-3'
const files=['./','./index.html','./app.js','./course.js','./progress.js','./style.css','./manifest.webmanifest','./starter.json',
  ...['app192.png','app512.png','icons.svg','mark.svg','cyrillic.woff2','cyrillic-ext.woff2','latin.woff2','subjects.webp','trail.webp'].map(file=>'./assets/'+file)]
self.addEventListener('install',event=>event.waitUntil(
  caches.open(cacheName).then(c=>c.addAll(files.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())
))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const name of await caches.keys()) if(name.startsWith('nmt-dots-') && name!==cacheName) await caches.delete(name)
  await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url)
  if(!url.href.startsWith(self.registration.scope)||event.request.method!=='GET') return
  event.respondWith(caches.open(cacheName).then(async c=>
    await c.match(event.request,{ignoreSearch:true}) || fetch(event.request)))
})
