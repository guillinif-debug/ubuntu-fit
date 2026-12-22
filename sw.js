/* Ubuntu Fit sin internet: guarda la app (no los datos) en el dispositivo.
   Con conexión siempre se usa la versión publicada; sin conexión, la última guardada. */
const CACHE='ubuntu-fit-v2';
const BASE=['./','manifest.json','icon.svg','img/neo-chico3.webp','img/neo-cuerpo.webp','img/neo-bol.webp','img/neo-descanso.webp','img/icono-192.png','img/icono-512.png'];
const LIB='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js';
const EXTERNOS=['cdn.jsdelivr.net','fonts.googleapis.com','fonts.gstatic.com'];
self.addEventListener('install',e=>{e.waitUntil((async()=>{
  const c=await caches.open(CACHE);await c.addAll(BASE);
  try{const r=await fetch(LIB,{mode:'no-cors'});await c.put(LIB,r);}catch(x){}
  self.skipWaiting();
})());});
self.addEventListener('activate',e=>{e.waitUntil((async()=>{
  for(const k of await caches.keys())if(k.startsWith('ubuntu-fit-')&&k!==CACHE)await caches.delete(k);
  await self.clients.claim();
})());});
async function pagina(req){
  const c=await caches.open(CACHE);
  try{
    const r=await fetch(req,{signal:AbortSignal.timeout(6000)});
    if(r.ok&&r.type==='basic')await c.put('./',r.clone());
    return r;
  }catch(x){return (await c.match('./'))||Response.error();}
}
async function archivo(req,ev){
  const c=await caches.open(CACHE),g=await c.match(req);
  // El lector de capturas pesa unos MB y casi no cambia: se baja una sola vez por versión.
  if(g&&/\/lector\/.+\.(wasm\.js|gz|min\.js)$/.test(req.url))return g;
  const red=fetch(req).then(async r=>{if(r.ok||r.type==='opaque')await c.put(req,r.clone());return r;});
  if(g){ev.waitUntil(red.catch(()=>{}));return g;}
  return red;
}
self.addEventListener('fetch',e=>{
  const q=e.request,u=new URL(q.url);
  if(q.method!=='GET')return;
  if(q.mode==='navigate'){if(u.origin===location.origin)e.respondWith(pagina(q));return;}
  // Las consultas a la cuenta (Supabase) nunca se guardan acá.
  if(u.origin===location.origin||EXTERNOS.includes(u.hostname))e.respondWith(archivo(q,e));
});
