// Програмата: първо от мрежата, при липса на интернет – последно запазената.
const N='tv-4';
self.addEventListener('install',e=>e.waitUntil((async()=>{
  const c=await caches.open(N);
  await c.addAll(['./','schedule.json','push.json','manifest.webmanifest','icons/192.png']);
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
self.addEventListener('push',e=>{
  let d={};try{d=e.data.json()}catch{}
  const at=d.s?new Intl.DateTimeFormat('bg-BG',{timeZone:'Europe/Sofia',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(d.s*6e4):'',m=d.s?Math.ceil(d.s-Date.now()/6e4):0;
  e.waitUntil(self.registration.showNotification(d.t||'BG TV Guide',{body:d.s?`${d.c}, ${at}, ${m>0?`започва след ${m} мин`:'вече започна'}`:'Предстои избрано предаване',tag:d.tag||'tv',icon:'icons/192.png',badge:'icons/192.png',lang:'bg'}));
});
