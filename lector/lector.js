/* Lector de capturas de Ubuntu Fit. Todo ocurre en el dispositivo: las imágenes no se envían a ningún lado.
   Motor: Tesseract (Apache 2.0). Dos pasos: 1) ubicar los rótulos; 2) recortar y releer cada número por separado. */
(function(){
const BASE=new URL('.',document.currentScript.src).href;let wk=null;
async function motor(aviso){
  if(!wk)wk=(async()=>{
    if(!window.Tesseract)await new Promise((ok,no)=>{const s=document.createElement('script');s.src=BASE+'tesseract.min.js';s.onload=ok;s.onerror=()=>no(new Error('motor'));document.head.appendChild(s);});
    return Tesseract.createWorker('spa',1,{workerPath:BASE+'worker.min.js',corePath:BASE.replace(/\/$/,''),langPath:BASE.replace(/\/$/,''),workerBlobURL:false,logger:m=>{if(aviso&&/load/i.test(m.status))aviso('Preparando el lector…');}});
  })().catch(e=>{wk=null;throw e;});
  return wk;
}
const nz=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
async function lienzo(file){
  const u=URL.createObjectURL(file);
  try{
    const im=await new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>no(new Error('imagen'));i.src=u;});
    const k=1080/im.naturalWidth,W=1080,H=Math.min(30000,Math.round(im.naturalHeight*k));
    return {im,k,W,H,u};
  }catch(e){URL.revokeObjectURL(u);throw e;}
}
/* Recorte en gris, con contraste estirado y siempre tinta oscura sobre fondo claro */
function gris(L,x,y,w,h,esc,estirar){
  const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w*esc));c.height=Math.max(1,Math.round(h*esc));
  const g=c.getContext('2d',{willReadFrequently:true});g.imageSmoothingQuality='high';g.drawImage(L.im,x/L.k,y/L.k,w/L.k,h/L.k,0,0,c.width,c.height);
  const d=g.getImageData(0,0,c.width,c.height),p=d.data,n=p.length/4,hi=new Uint32Array(256);
  for(let i=0;i<n;i++){const v=(p[i*4]*77+p[i*4+1]*151+p[i*4+2]*28)>>8;p[i*4]=v;hi[v]++;}
  let a=0,med=0;while((a+=hi[med])<n/2)med++;
  let lo=0,al=255,ac=0;if(estirar){while((ac+=hi[lo])<n*.004)lo++;ac=0;while((ac+=hi[al])<n*.004)al--;}
  const inv=med<128,r=Math.max(24,al-lo);
  for(let i=0;i<n;i++){let v=Math.max(0,Math.min(255,(p[i*4]-lo)*255/r));if(inv)v=255-v;p[i*4]=p[i*4+1]=p[i*4+2]=v;p[i*4+3]=255;}
  g.putImageData(d,0,0);return {c,p,w:c.width,h:c.height};
}
function tinta(L,x,y,w,h){
  const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d',{willReadFrequently:true});g.imageSmoothingQuality='high';g.drawImage(L.im,x/L.k,y/L.k,w/L.k,h/L.k,0,0,w,h);
  const f=36,b=document.createElement('canvas');b.width=Math.ceil(w/f);b.height=Math.ceil(h/f);const q=b.getContext('2d',{willReadFrequently:true});
  const d=g.getImageData(0,0,w,h),p=d.data,G=new Uint8Array(w*h);for(let i=0;i<G.length;i++)G[i]=(p[i*4]*77+p[i*4+1]*151+p[i*4+2]*28)>>8;
  // fondo: mediana de cada bloque
  const B=[];for(let j=0;j<b.height;j++)for(let i=0;i<b.width;i++){const v=[];for(let yy=j*f;yy<Math.min(h,j*f+f);yy+=4)for(let xx=i*f;xx<Math.min(w,i*f+f);xx+=4)v.push(G[yy*w+xx]);v.sort((m,n)=>m-n);B.push(v[v.length>>1]);}
  const bw=b.width,bh=b.height;
  for(let yy=0;yy<h;yy++){const fy=Math.min(bh-1,Math.max(0,yy/f-.5)),j=fy|0,j2=Math.min(bh-1,j+1),ty=fy-j;for(let xx=0;xx<w;xx++){const fx=Math.min(bw-1,Math.max(0,xx/f-.5)),i=fx|0,i2=Math.min(bw-1,i+1),tx=fx-i;
    const bg=(B[j*bw+i]*(1-tx)+B[j*bw+i2]*tx)*(1-ty)+(B[j2*bw+i]*(1-tx)+B[j2*bw+i2]*tx)*ty,k=yy*w+xx,e=bg<128?G[k]-bg:bg-G[k];
    const v=255-Math.max(0,Math.min(255,(e-9)*4.2));p[k*4]=p[k*4+1]=p[k*4+2]=v;p[k*4+3]=255;}}
  g.putImageData(d,0,0);return c;
}
async function palabras(w,L,aviso){
  const T=1400,S=160,out=[],n=Math.max(1,Math.ceil((L.H-S)/(T-S)));
  await w.setParameters({tessedit_pageseg_mode:'11',tessedit_char_whitelist:''});
  for(let i=0;i<n;i++){
    const y=i*(T-S),h=Math.min(T,L.H-y);aviso&&aviso(i/n);
    const {data}=await w.recognize(tinta(L,0,y,L.W,h));
    (data.words||[]).forEach(q=>{const cy=(q.bbox.y0+q.bbox.y1)/2;if((i&&cy<S/2)||(i<n-1&&cy>h-S/2)||!q.text.trim())return;
      out.push({t:q.text.trim(),c:q.confidence,x0:q.bbox.x0,x1:q.bbox.x1,y0:q.bbox.y0+y,y1:q.bbox.y1+y});});
  }
  return out;
}
/* Une las palabras en renglones y corta donde hay un espacio grande (columnas distintas) */
function tramos(ps){
  const R=[];ps.slice().sort((a,b)=>(a.y0+a.y1)-(b.y0+b.y1)).forEach(p=>{
    const h=p.y1-p.y0,cy=(p.y0+p.y1)/2,r=R.slice(-14).find(r=>{const o=Math.min(r.y1,p.y1)-Math.max(r.y0,p.y0);return o>Math.min(r.y1-r.y0,h)*.6&&Math.max(r.y1-r.y0,h)<Math.min(r.y1-r.y0,h)*2.4&&cy>r.y0&&cy<r.y1;});
    if(r){r.p.push(p);r.y0=Math.min(r.y0,p.y0);r.y1=Math.max(r.y1,p.y1);}else R.push({p:[p],y0:p.y0,y1:p.y1});
  });
  const out=[];
  R.forEach(r=>{r.p.sort((a,b)=>a.x0-b.x0);let g=null;const hs=Math.max(...r.p.map(p=>p.y1-p.y0));
    r.p.forEach(p=>{if(g&&p.x0-g.x1<Math.max(24,hs*.85)){g.p.push(p);g.x1=Math.max(g.x1,p.x1);g.y0=Math.min(g.y0,p.y0);g.y1=Math.max(g.y1,p.y1);}else{g={p:[p],x0:p.x0,x1:p.x1,y0:p.y0,y1:p.y1};out.push(g);}});});
  out.forEach(s=>{s.t=s.p.map(p=>p.t).join(' ');s.n=nz(s.t);});
  // orden de lectura: renglón por renglón, de izquierda a derecha
  out.sort((a,b)=>(a.y0+a.y1)-(b.y0+b.y1));let f=0,c=null;out.forEach(s=>{const y=(s.y0+s.y1)/2;if(c==null||y-c>Math.max(12,(s.y1-s.y0)*.45)){f++;c=y;}s.f=f;});
  return out.sort((a,b)=>a.f-b.f||a.x0-b.x0);
}
/* Dentro de una zona, encuentra el renglón con el número más alto y devuelve su caja (sin la unidad, que es más chica) */
function cajaNumero(L,x,y,w,h,desde,ancla){
  x=Math.max(0,x);y=Math.max(0,y);w=Math.min(w,L.W-x);h=Math.min(h,L.H-y);if(w<20||h<12)return null;
  const G=gris(L,x,y,w,h,1,true),ink=(i,j)=>G.p[(j*G.w+i)*4]<128;
  const fil=[];for(let j=0;j<G.h;j++){let s=0;for(let i=0;i<G.w;i++)s+=ink(i,j);fil.push(s>0&&s<G.w*.7);}
  const ban=[];let ini=-1;for(let j=0;j<=G.h;j++){if(j<G.h&&fil[j]){if(ini<0)ini=j;}else if(ini>=0){if(j-ini>=16)ban.push([ini,j]);ini=-1;}}
  if(!ban.length)return null;const b=desde==='arriba'?ban[ban.length-1]:ban[0];
  const cols=[];ini=-1;for(let i=0;i<=G.w;i++){let a=-1,z=-1;if(i<G.w)for(let j=b[0];j<b[1];j++)if(ink(i,j)){if(a<0)a=j;z=j+1;}
    if(a>=0){if(ini<0){ini=i;cols.push({x0:i,x1:i+1,y0:a,y1:z});}else{const c=cols[cols.length-1];c.x1=i+1;c.y0=Math.min(c.y0,a);c.y1=Math.max(c.y1,z);}}else ini=-1;}
  const mx=Math.max(...cols.map(c=>c.y1-c.y0)),alt=cols.filter(c=>c.y1-c.y0>=mx*.80);if(!alt.length)return null;
  // cifras altas contiguas; entre dos puede haber un punto, una coma o dos puntos, que son angostos
  const base=Math.max(...alt.map(c=>c.y1)),entre=(u,c)=>cols.some(q=>q.x0>=u.x1&&q.x1<=c.x0&&q.x1-q.x0<mx*.2&&q.y1-q.y0<mx*.78);
  let gr=[[alt[0]]];alt.slice(1).forEach(c=>{const g=gr[gr.length-1],u=g[g.length-1];if(c.x0-u.x1<mx*(entre(u,c)?1.05:.5))g.push(c);else gr.push([c]);});
  const an=ancla||[0,0],lej=g=>Math.min(Math.abs(x+g[0].x0-an[0]),Math.abs(x+g[g.length-1].x1-an[1]));
  const g=ancla?gr.sort((a,b)=>lej(a)-lej(b))[0]:gr.sort((a,b)=>b.length-a.length)[0];let x0=g[0].x0,x1=g[g.length-1].x1;const y0=Math.min(...g.map(c=>c.y0)),y1=Math.max(...g.map(c=>c.y1));
  const sig=cols.find(c=>c.x1<=x0&&x0-c.x1<mx*.5&&c.y1-c.y0<mx*.72&&c.x1-c.x0>mx*.22);let signo='';
  if(sig){signo=(sig.y1-sig.y0)>mx*.25?'+':'-';}
  return {x:x+x0,y:y+y0,w:x1-x0,h:y1-y0,signo};
}
async function numero(w,L,c){
  if(!c)return null;const V={},m=Math.round(c.h*.32);
  await w.setParameters({tessedit_pageseg_mode:'7',tessedit_char_whitelist:'0123456789.,:'});
  for(const alto of [38,52,30,68]){
    const G=gris(L,c.x-m,c.y-m,c.w+2*m,c.h+2*m,alto/c.h,true);
    // borde limpio: que no se cuele la unidad ni otro texto
    const q=G.c.getContext('2d'),e=alto/c.h,z=(m-Math.max(2,c.h*.05))*e;q.fillStyle='#fff';q.fillRect(0,0,G.w,z);q.fillRect(0,G.h-z,G.w,z);q.fillRect(0,0,z,G.h);q.fillRect(G.w-z,0,z,G.h);
    const {data}=await w.recognize(G.c),t=data.text.replace(/[^\d.,:]/g,'').replace(/^[.,:]+|[.,:]+$/g,'');
    if(t){V[t]=(V[t]||0)+1+data.confidence/200;if(V[t]>2.4)break;}
  }
  const o=Object.entries(V).sort((a,b)=>b[1]-a[1]);return o.length?{t:c.signo.replace('+','')+o[0][0],seguro:o[0][1]>=2}:null;
}
/* Rótulo → número. donde: 'abajo' o 'arriba' del rótulo */
async function junto(w,L,S,s,donde){
  const h=Math.max(20,Math.min(44,s.y1-s.y0)),vec=S.filter(o=>o!==s&&Math.min(o.y1,s.y1)-Math.max(o.y0,s.y0)>0);
  let a=Math.min(s.x0,s.x1-430)-14,b=Math.max(s.x1,s.x0+430)+14;
  vec.forEach(o=>{if(o.x0>s.x1)b=Math.min(b,o.x0-8);if(o.x1<s.x0)a=Math.max(a,o.x1+8);});
  const c=donde==='derecha'?cajaNumero(L,s.x1+12,s.y0-h*.7,Math.max(0,(vec.filter(o=>o.x0>s.x1&&/[a-z]{4}/.test(o.n)).reduce((m,o)=>Math.min(m,o.x0),L.W))-s.x1-16),(s.y1-s.y0)+h*1.4,'abajo'):donde==='abajo'?cajaNumero(L,a,s.y1+5,b-a,h*4.2,'abajo',[s.x0,s.x1]):cajaNumero(L,a,s.y0-h*3.3,b-a,h*3.3-5,'arriba',[s.x0,s.x1]);
  return numero(w,L,c);
}
const num=(t,miles)=>{t=String(t);if(miles){const x=t.replace(/[.,:]/g,'');return x===''||x==='-'?null:Number(x);}const x=Number(t.replace(/:/g,'.').replace(/,/g,'.').replace(/\.(?=.*\.)/g,''));return Number.isFinite(x)?x:null;};
window.UFLector={
  /* Lee una o más imágenes: devuelve los textos, y permite pedir el número de cada rótulo */
  async abrir(files,aviso){
    const w=await motor(m=>aviso&&aviso(m)),hojas=[];
    for(let i=0;i<files.length;i++){
      const L=await lienzo(files[i]),ps=await palabras(w,L,p=>aviso&&aviso(`Leyendo ${files.length>1?'captura '+(i+1)+' de '+files.length:'la captura'}… ${Math.round(p*70)} %`));
      hojas.push({L,S:tramos(ps)});
    }
    const api=hojas=>({hojas,texto:hojas.map(h=>h.S.map(s=>s.t).join('\n')).join('\n'),hoja:i=>api([hojas[i]]),
      async valor(re,donde,o={}){
        for(const {L,S} of hojas){
          for(const s of S){
            if(!re.test(s.n)||(o.no&&o.no.test(s.n)))continue;
            const r=await junto(w,L,S,s,donde);if(!r)continue;if(o.crudo){if(!o.re||o.re.test(r.t))return {v:r.t,seguro:r.seguro};continue;}
            const ok=v=>v!=null&&(!o.r||(v>=o.r[0]&&v<=o.r[1]));let v=num(r.t,o.miles);if(ok(v))return {v,seguro:r.seguro};
            v=r.t.length>2?num(r.t.slice(1),o.miles):null;if(ok(v))return {v,seguro:false};
          }
        }
        return null;
      },
      /* «8.234 pasos»: relee el número que está a la izquierda de la unidad */
      async conUnidad(re,o={}){
        for(const {L,S} of hojas)for(const s of S)for(const p of s.p){
          if(!re.test(nz(p.t))||(o.no&&o.no.test(s.n)))continue;
          const h=p.y1-p.y0,m=p.t.search(/[a-z]/i),dx=m>0?(p.x1-p.x0)*m/p.t.length:0;
          const c=cajaNumero(L,p.x0+dx-(o.ancho||420),p.y1-h*4.4,(o.ancho||420)+(dx?4:-2),h*4.4+6,'arriba',[-1e6,p.x0+dx]),r=await numero(w,L,c);if(!r)continue;
          const v=num(r.t,o.miles);if(v!=null&&(!o.r||(v>=o.r[0]&&v<=o.r[1])))return {v,seguro:r.seguro,s};
        }
        return null;
      },
      /* «11.326/10.000 pasos»: el valor es el primero, más grande que el objetivo */
      async fraccion(re,o={}){
        for(const {L,S} of hojas)for(const q of S){
          if(!re.test(q.n)||!/\d\s*\/\s*\d/.test(q.t))continue;const h=q.y1-q.y0;
          const c=cajaNumero(L,q.x0-10,q.y0-8,q.x1-q.x0+20,h+16,'abajo',[q.x0,-1e6]),R=await numero(w,L,c),m=q.t.match(/([\d.,]+)\s*\/\s*([\d.,]+)/),t=m?num(m[1],o.miles):null,v=R?num(R.t,o.miles):null;
          const ok=x=>x!=null&&(!o.r||(x>=o.r[0]&&x<=o.r[1]));if(ok(v))return {v,seguro:R.seguro&&(v===t||t==null||!ok(t))};if(ok(t))return {v:t,seguro:false};
        }
        return null;
      },
      /* «7 h 35 min» debajo de un rótulo → horas en decimal */
      async horas(re){
        for(const {L,S} of hojas)for(const q of S){
          if(!re.test(q.n))continue;const h=Math.max(20,Math.min(44,q.y1-q.y0)),y=q.y1+5;
          const a=cajaNumero(L,Math.min(q.x0,q.x1-430)-14,y,600,h*4.2,'abajo',[q.x0,q.x1]);if(!a)continue;
          const H=await numero(w,L,a),v=H&&num(H.t);if(v==null||v<0||v>16)continue;if(v%1)return {v,seguro:H.seguro};
          const x=a.x+a.w+a.h*.35,b=cajaNumero(L,x,a.y-6,a.h*4.5,a.h+12,'abajo',[x,-1e6]),M=b&&b.h>a.h*.7?await numero(w,L,b):null,m=M?num(M.t):null,ok=m!=null&&m%1===0&&m<60;
          return {v:Math.round((v+(ok?m/60:0))*100)/100,seguro:H.seguro&&ok&&M.seguro};
        }
        return null;
      },
      /* Número destacado, el más grande de la parte de arriba */
      async grande(){
        const {L,S}=hojas[0],c=S.filter(s=>s.y1<L.H*.82&&s.y1-s.y0>58&&/\d/.test(s.t)).sort((a,b)=>(b.y1-b.y0)-(a.y1-a.y0))[0];if(!c)return null;
        const r=await numero(w,L,cajaNumero(L,c.x0-14,c.y0-14,Math.min(c.x1-c.x0+40,L.W*.55),c.y1-c.y0+28,'abajo',[c.x0,-1e6]));return r&&{...r,y:c.y0};
      },
      /* Curva del pulso: se sigue la línea roja, columna por columna, entre las dos líneas de escala */
      curva(){
        const {L,S}=hojas[0],E=S.filter(s=>s.x1<L.W*.2&&/^\d{2,3}$/.test(s.t.trim())).map(s=>({v:+s.t,y:(s.y0+s.y1)/2,x1:s.x1})),t=S.filter(s=>/cardiaca/.test(s.n)).pop();if(!t)return null;
        const A=E.filter(e=>e.y>t.y1&&e.y<t.y1+520&&e.v>=35&&e.v<=230);if(A.length<2)return null;const top=A[0],bot=A[A.length-1];if(top.v<=bot.v)return null;
        const c=document.createElement('canvas'),x0=Math.round(Math.max(...A.map(a=>a.x1))+4),y0=Math.round(top.y),h=Math.round(bot.y+70-y0);c.width=L.W-x0;c.height=h;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(L.im,x0/L.k,y0/L.k,c.width/L.k,h/L.k,0,0,c.width,h);
        const p=g.getImageData(0,0,c.width,h).data,W=c.width,at=(i,j)=>(j*W+i)*4,gr=[];
        const med=(()=>{const q=[];for(let i=0;i<p.length;i+=4*97)q.push(p[i]);q.sort((a,b)=>a-b);return q[q.length>>1];})();
        for(let j=0;j<h;j++){let n=0;for(let i=0;i<W;i+=3){const k=at(i,j);if(Math.abs(p[k]-p[k+1])<14&&Math.abs(p[k]-p[k+2])<14&&Math.abs(p[k]-med)>22)n++;}if(n>W/3*.62)gr.push(j);}
        if(gr.length<2)return null;const ya=gr[0],yb=gr[gr.length-1];if(yb-ya<80)return null;
        const C=[];for(let i=0;i<W;i++){let y=-1;for(let j=Math.max(0,ya-6);j<yb-1;j++){const k=at(i,j),k2=at(i,j+1);if(p[k]-p[k+1]>80&&p[k]-p[k+2]>45&&p[k2]-p[k2+1]>60){y=j;break;}}C.push(y);}
        const a=C.findIndex(y=>y>=0);let b=C.length-1;while(b>a&&C[b]<0)b--;if(a<0||b-a<W*.4)return null;
        const V=y=>bot.v+(yb-y-1)/(yb-ya)*(top.v-bot.v),n=90,o=[];for(let i=0;i<n;i++){const u=a+Math.floor(i*(b-a+1)/n),z=Math.max(u+1,a+Math.floor((i+1)*(b-a+1)/n)),q=C.slice(u,z).filter(y=>y>=0);if(!q.length){if(!o.length)return null;o.push(o[o.length-1]);continue;}const m=o.length?o[o.length-1]:null,hi=V(Math.min(...q)),lo=V(Math.max(...q));o.push(Math.round(m==null||Math.abs(hi-m)>=Math.abs(lo-m)?hi:lo));}
        return o;
      },
      /* Recorrido dibujado en el mapa: se guarda solo la forma de la línea, sin calles ni lugares.
         o.tope: hasta qué altura buscar. Devuelve trazos entre 0 y 1000, salida y llegada */
      ruta(o={}){
        const {L}=hojas[0],W=640,k=W/L.W,H=Math.round(Math.min(L.H,o.tope||L.H)*k);if(H<160)return null;
        const c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d',{willReadFrequently:true});g.imageSmoothingQuality='high';g.drawImage(L.im,0,0,L.im.naturalWidth,H/k/L.k,0,0,W,H);
        const p=g.getImageData(0,0,W,H).data,N=W*H,M=new Uint8Array(N),O=new Uint8Array(N);
        for(let i=0;i<N;i++){const r=p[i*4],v=p[i*4+1],b=p[i*4+2];if(v>105&&v-r>55&&v-b>32)M[i]=1;else if(r>200&&v>70&&v<150&&b<90)O[i]=1;}
        // Grupos conectados
        const gru=(A,sep)=>{const id=new Int32Array(N),G=[];for(let s=0;s<N;s++)if(A[s]&&!id[s]){const q=[s];id[s]=G.length+1;let x0=W,x1=0,y0=H,y1=0;for(let h=0;h<q.length;h++){const i=q[h],x=i%W,y=(i/W)|0;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);for(let dy=-sep;dy<=sep;dy++)for(let dx=-sep;dx<=sep;dx++){const a=x+dx,b=y+dy;if(a<0||b<0||a>=W||b>=H)continue;const j=b*W+a;if(A[j]&&!id[j]){id[j]=G.length+1;q.push(j);}}}G.push({q,x0,x1,y0,y1});}return G.sort((a,b)=>b.q.length-a.q.length);};
        // Marcador: un disco blanco encerrado por el color. La punta queda debajo del centro
        const B=new Uint8Array(N);for(let i=0;i<N;i++)if(p[i*4]>200&&p[i*4+1]>200&&p[i*4+2]>195)B[i]=1;
        const dis=gru(B,1).filter(z=>{const w=z.x1-z.x0+1,h=z.y1-z.y0+1;return w>14&&w<60&&h>14&&h<60&&Math.abs(w-h)<w*.3;}).map(z=>({x:(z.x0+z.x1)/2,y:(z.y0+z.y1)/2,r:(z.x1-z.x0+1)/2}));
        let ini=null,fin=null;const alr=(A,d)=>{let n=0;for(let a=0;a<24;a++){const x=Math.round(d.x+Math.cos(a/12*Math.PI)*d.r*1.13),y=Math.round(d.y+Math.sin(a/12*Math.PI)*d.r*1.13);if(x>=0&&y>=0&&x<W&&y<H&&A[y*W+x])n++;}return n;};
        dis.forEach(d=>{const t={x:d.x,y:d.y+d.r*1.75};if(!ini&&alr(M,d)>14)ini={...t,d};else if(!fin&&alr(O,d)>14)fin={...t,d};});
        if(ini){const d=ini.d;for(let y=Math.max(0,d.y-d.r*1.6|0);y<Math.min(H,d.y+d.r*1.7);y++)for(let x=Math.max(0,d.x-d.r*1.6|0);x<Math.min(W,d.x+d.r*1.6);x++){const an=y<=d.y?d.r*1.45:d.r*1.45*(1-(y-d.y)/(d.r*2.1));if(Math.hypot(x-d.x,y-d.y)<d.r*1.42||y>d.y&&Math.abs(x-d.x)<an)M[y*W+x|0]=0;}}
        const G=gru(M,5).filter(z=>z.q.length>120);if(!G.length)return null;
        const cerca=(z,t)=>!t?1e9:z.q.reduce((m,i)=>Math.min(m,Math.hypot(i%W-t.x,((i/W)|0)-t.y)),1e9),R=G.filter(z=>z.q.length>G[0].q.length*.12&&(z===G[0]||cerca(z,ini)<16||cerca(z,fin)<16));
        if(Math.max(R[0].x1-R[0].x0,R[0].y1-R[0].y0)<40||R[0].q.length>N*.12)return null;
        // Línea de un punto de ancho (Zhang-Suen), con los huecos chicos cerrados antes
        let A=new Uint8Array(N);R.forEach(z=>z.q.forEach(i=>{A[i]=1;}));const pasa=(A,v)=>{const Z=new Uint8Array(N);for(let y=3;y<H-3;y++)for(let x=3;x<W-3;x++){let s=v?1:0;for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++)if(dx*dx+dy*dy<10){const q=A[(y+dy)*W+x+dx];if(v?!q:q){s=v?0:1;dy=9;break;}}Z[y*W+x]=s;}return Z;};A=pasa(pasa(A,0),1);
        const V=[-W,-W+1,1,W+1,W,W-1,-1,-W-1];let cam=true,vu=0;const lista=[];for(let i=0;i<N;i++)if(A[i])lista.push(i);
        while(cam&&vu++<60){cam=false;for(const f of [0,1]){const q=[];for(const i of lista){if(!A[i])continue;const n=V.map(d=>A[i+d]||0),s=n.reduce((a,b)=>a+b,0);if(s<2||s>6)continue;let t=0;for(let k=0;k<8;k++)if(!n[k]&&n[(k+1)%8])t++;if(t!==1)continue;if(f?n[0]*n[2]*n[6]||n[0]*n[4]*n[6]:n[0]*n[2]*n[4]||n[2]*n[4]*n[6])continue;q.push(i);}q.forEach(i=>{A[i]=0;});if(q.length)cam=true;}}
        const ve=i=>V.map(d=>i+d).filter(j=>A[j]),P=lista.filter(i=>A[i]);if(P.length<30)return null;
        // Del extremo más cercano a la salida, se recorre la línea; en una vuelta cerrada, hasta volver
        const XY=i=>[i%W,(i/W)|0],usa=new Set(),T=[];const des=ini||fin,di=i=>{const [x,y]=XY(i);return des?Math.hypot(x-des.x,y-des.y):0;};
        let ex=P.filter(i=>ve(i).length===1);const sig=()=>{const L=(ex.filter(i=>!usa.has(i)).length?ex:P).filter(i=>!usa.has(i));return L.length?L.reduce((a,b)=>di(b)<di(a)?b:a):null;};
        for(let s=sig();s!=null&&T.length<12;s=sig()){const q=[s];usa.add(s);let a=s,dx=0,dy=0;for(;;){const L=ve(a).filter(j=>!usa.has(j));if(!L.length)break;const [x,y]=XY(a),b=L.reduce((m,j)=>{const [u,v]=XY(j),w=(u-x)*dx+(v-y)*dy;return w>m.w?{j,w}:m;},{j:L[0],w:-1e9}).j,[u,v]=XY(b);dx=dx*.8+(u-x);dy=dy*.8+(v-y);usa.add(b);L.forEach(j=>{if(j!==b&&ve(j).length<3)usa.add(j);});q.push(b);a=b;}if(q.length>14)T.push(q.map(XY));ex=ex.filter(i=>!usa.has(i));}
        if(!T.length)return null;
        const rdp=(L,e)=>{if(L.length<3)return L;const [a,b]=[L[0],L[L.length-1]],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1;let m=0,k=0;for(let i=1;i<L.length-1;i++){const d=l<2?Math.hypot(L[i][0]-a[0],L[i][1]-a[1]):Math.abs((b[0]-a[0])*(a[1]-L[i][1])-(a[0]-L[i][0])*(b[1]-a[1]))/l;if(d>m){m=d;k=i;}}return m>e?[...rdp(L.slice(0,k+1),e).slice(0,-1),...rdp(L.slice(k),e)]:[a,b];};
        // Los nombres de las calles tapan la línea: se unen los trazos que siguen uno al otro
        if(ini&&T.length){const f=T[0],D=(q,t)=>Math.hypot(q[0]-t.x,q[1]-t.y);if(D(f[f.length-1],ini)<D(f[0],ini))f.reverse();}
        for(let q=true;q&&T.length>1;){q=false;const a=T[0],u=a[a.length-1];let b=null;T.slice(1).forEach((t,i)=>{[[t[0],0],[t[t.length-1],1]].forEach(([e,r])=>{const d=Math.hypot(e[0]-u[0],e[1]-u[1]);if(d<W*.17&&(!b||d<b.d))b={d,i:i+1,r};});});if(b){const t=T.splice(b.i,1)[0];T[0]=a.concat(b.r?t.reverse():t);q=true;}}
        if(ini)T[0].unshift([ini.x,ini.y]);if(fin&&T.length){const u=T.map(t=>Math.hypot(t[t.length-1][0]-fin.x,t[t.length-1][1]-fin.y)),k=u.indexOf(Math.min(...u));if(u[k]<40)T[k].push([fin.x,fin.y]);}
        const S=T.map(t=>rdp(t,1.6)),F=S.flat(),x0=Math.min(...F.map(q=>q[0])),x1=Math.max(...F.map(q=>q[0])),y0=Math.min(...F.map(q=>q[1])),y1=Math.max(...F.map(q=>q[1])),e=1000/Math.max(x1-x0,y1-y0,1),n=q=>[Math.round((q[0]-x0)*e),Math.round((q[1]-y0)*e)];
        return {t:S.map(t=>t.map(n)),w:Math.round((x1-x0)*e),h:Math.round((y1-y0)*e),i:ini?n([ini.x,ini.y]):null,f:fin?n([fin.x,fin.y]):null};
      },
      /* Los títulos muy grandes se leen mejor achicados */
      async titulos(){
        let t='';for(const {L} of hojas)for(const e of [.5,.32]){const h=Math.min(620,L.H);await w.setParameters({tessedit_pageseg_mode:'11',tessedit_char_whitelist:''});const {data}=await w.recognize(gris(L,0,0,L.W,h,e,true).c);t+='\n'+data.text;}
        return t;
      },
      cerrar(){hojas.forEach(h=>URL.revokeObjectURL(h.L.u));}});
    return api(hojas);
  }
};
})();
