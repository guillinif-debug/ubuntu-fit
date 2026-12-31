/* Ubuntu Fit sin internet: guarda la app (no los datos) en el dispositivo.
   Abre al instante con la última guardada y busca la nueva por detrás.
   VER cambia en cada publicación: así el teléfono descubre que hay una versión nueva. */
const VER='31/12 · 21:05';
const CACHE='ubuntu-fit-v3';
const BASE=['manifest.json','letra/sora.woff2','icon.svg','img/neo-chico3.webp','img/neo-chico3-todos.webp','img/neo-cuerpo-todos.webp','img/neo-descanso-todos.webp','img/neo-cuerpo.webp','img/pesa-3d.webp','img/cocora.webp','img/cocora-ancho.webp','img/fondos.webp','img/neo-bol.webp','img/neo-descanso.webp','img/icono-192.png','img/icono-512.png'];
const LIB='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js';
const EXTERNOS=['cdn.jsdelivr.net','fonts.googleapis.com','fonts.gstatic.com'];
self.addEventListener('install',e=>{e.waitUntil((async()=>{
  const c=await caches.open(CACHE);await c.addAll(BASE);
  // La página y el lector se piden al servidor, sin pasar por la copia del navegador
  const p=await fetch('./',{cache:'no-store'});if(!p.ok)throw new Error('página');
  // Si el servidor todavía entrega la página anterior, se reintenta más tarde
  if(!(await p.clone().text()).includes("APP_VER='"+VER+"'"))throw new Error('versión');await c.put('./',p);
  try{if(await c.match('lector/lector.js'))await c.put('lector/lector.js',await fetch('lector/lector.js',{cache:'no-store'}));}catch(x){}
  try{const r=await fetch(LIB,{mode:'no-cors'});await c.put(LIB,r);}catch(x){}
  self.skipWaiting();
})());});
self.addEventListener('activate',e=>{e.waitUntil((async()=>{
  for(const k of await caches.keys())if(k.startsWith('ubuntu-fit-')&&k!==CACHE)await caches.delete(k);
  await self.clients.claim();
})());
  // Sin esperarla: recargar una pantalla necesita que esta versión ya esté activa
  setTimeout(recargarViejas,300);
});
/* Las versiones nuevas se actualizan solas; una pantalla vieja no sabe hacerlo, así que se recarga desde acá */
async function recargarViejas(){
  for(const w of await self.clients.matchAll({type:'window'})){
    const v=await new Promise(ok=>{const m=new MessageChannel();m.port1.onmessage=x=>ok(x.data);w.postMessage('estas',[m.port2]);setTimeout(()=>ok(null),2500);});
    if(v===null)w.navigate(w.url).catch(()=>{});
  }
}
async function pagina(){
  const c=await caches.open(CACHE),g=await c.match('./');if(g)return g;
  try{const r=await fetch(new URL('./',self.registration.scope),{cache:'no-store'});if(r.ok)await c.put('./',r.clone());return r;}catch(x){return Response.error();}
}
async function archivo(req,ev){
  const c=await caches.open(CACHE),g=await c.match(req);
  // El lector de capturas y el de fotos pesan unos MB y casi no cambian: se bajan una sola vez.
  if(g&&/\/lector\/.+\.(wasm\.js|gz|min\.js)$|\/cuerpo\/(?!cuerpo\.js).+|\/ej\/.+/.test(req.url))return g;
  const red=fetch(req).then(async r=>{if(r.ok||r.type==='opaque')await c.put(req,r.clone());return r;});
  if(g){ev.waitUntil(red.catch(()=>{}));return g;}
  return red;
}
self.addEventListener('fetch',e=>{
  const q=e.request,u=new URL(q.url);
  if(q.method!=='GET')return;
  if(q.mode==='navigate'){if(u.origin===location.origin&&(u.pathname===new URL(self.registration.scope).pathname||u.pathname.endsWith('/index.html')))e.respondWith(pagina());return;}
  // Lo que dice si hay algo nuevo se pregunta siempre al servidor
  if(u.origin===location.origin&&/\/(sw\.js|apk\.json)$/.test(u.pathname))return;
  // Las consultas a la cuenta (Supabase) nunca se guardan acá.
  if(u.origin===location.origin||EXTERNOS.includes(u.hostname))e.respondWith(archivo(q,e));
});
/* Recordatorios con la app cerrada */
self.addEventListener('push',e=>{
  let m={};try{m=e.data.json();}catch(x){}
  e.waitUntil(self.registration.showNotification(m.t||'Ubuntu Fit',{body:m.b||'',icon:'img/icono-192.png',tag:m.id||'ubuntu-fit',data:{v:m.v||'perfil'}}));
});
self.addEventListener('notificationclick',e=>{
  e.notification.close();const v=(e.notification.data||{}).v||'perfil';
  e.waitUntil((async()=>{
    const L=await self.clients.matchAll({type:'window',includeUncontrolled:true}),w=L.find(x=>x.url.startsWith(self.registration.scope));
    if(w){try{await w.focus();w.postMessage({abrir:v});return;}catch(x){}}
    await self.clients.openWindow('./?ver='+encodeURIComponent(v));
  })());
});
