// Програмата: първо от мрежата, при липса на интернет – последно запазената.
const N='tv-3';
self.addEventListener('install',e=>e.waitUntil((async()=>{
  const c=await caches.open(N);
  await c.addAll(['./','schedule.json','manifest.webmanifest','icons/192.png']);
  const j=await(await c.match('schedule.json')).json();
  await Promise.allSettled(j.channels.map(x=>c.add(`logos/${x.id}.png`)));
  await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const k of await caches.keys())if(k!=N&&k.startsWith('tv-'))await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
  const r=e.request,u=new URL(r.url);if(r.method!='GET')return;
  const own=u.origin==location.origin,font=/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  if(!own&&!font)return;
  e.respondWith((async()=>{
    const c=await caches.open(N),key=r.mode=='navigate'?'./':r,old=await c.match(key);
    if(old&&(font||u.pathname.includes('/logos/')))return old;
    const net=fetch(r).then(async x=>{if(x.ok||x.type=='opaque')await c.put(key,x.clone());return x});
    if(!old)return net;
    net.catch(()=>{});
    return Promise.race([net.then(x=>x.ok?x:old).catch(()=>old),new Promise(f=>setTimeout(()=>f(old),5000))]);
  })());
});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil((async()=>{
  const w=(await clients.matchAll({type:'window',includeUncontrolled:true}))[0];return w?w.focus():clients.openWindow('./');
})())});
