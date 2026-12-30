/* Lector de fotos de progreso de Ubuntu Fit. Todo ocurre en el dispositivo: las fotos no se envían a ningún lado.
   Modelo: MediaPipe Pose (Google, Apache 2.0). Ubica el cuerpo, recorta la silueta y mide anchos relativos. */
(function(){
const BASE=new URL('.',document.currentScript.src).href;let mo=null;
function motor(){
  if(!mo)mo=(async()=>{
    if(!window.Pose)await new Promise((ok,no)=>{const s=document.createElement('script');s.src=BASE+'pose.js';s.onload=ok;s.onerror=()=>no(new Error('motor'));document.head.appendChild(s);});
    const p=new Pose({locateFile:f=>BASE+f});p.setOptions({modelComplexity:1,smoothLandmarks:false,enableSegmentation:true,smoothSegmentation:false,minDetectionConfidence:.5,minTrackingConfidence:.5});
    await p.initialize();return p;
  })().catch(e=>{mo=null;throw e;});
  return mo;
}
const med=a=>{a=[...a].sort((x,y)=>x-y);return a[a.length>>1];};
/* Devuelve {vista,hombros,cintura,cadera,abdomen,torso,brazos} en proporción al largo del torso, o {error} */
async function medir(src){
  const im=new Image();im.src=src;await im.decode();
  const p=await motor(),k=Math.min(1,900/Math.max(im.naturalWidth,im.naturalHeight)),W=Math.round(im.naturalWidth*k),H=Math.round(im.naturalHeight*k);
  const c=document.createElement('canvas');c.width=W;c.height=H;c.getContext('2d').drawImage(im,0,0,W,H);
  p.reset();const r=await new Promise((ok,no)=>{p.onResults(x=>{let A=null;
    if(x.segmentationMask&&x.poseLandmarks){const m=document.createElement('canvas');m.width=W;m.height=H;const g=m.getContext('2d',{willReadFrequently:true});g.drawImage(x.segmentationMask,0,0,W,H);const d=g.getImageData(0,0,W,H).data;A=new Uint8Array(W*H);for(let i=0;i<A.length;i++)A[i]=d[i*4+3];}
    ok({l:x.poseLandmarks,A});});p.send({image:c}).catch(no);});
  if(!r.l||!r.A)return {error:'cuerpo'};
  const L=r.l.map(q=>({x:q.x*W,y:q.y*H,v:q.visibility})),A=r.A;
  if(Math.min(L[11].v,L[12].v,L[23].v,L[24].v)<.5||Math.max(L[23].y,L[24].y)>H*1.01)return {error:'torso'};
  const mi=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2}),S=mi(L[11],L[12]),C=mi(L[23],L[24]),T=Math.hypot(C.x-S.x,C.y-S.y);
  if(T<60)return {error:'lejos'};
  const an=Math.abs(L[11].x-L[12].x)/T,giro=Math.atan2(C.x-S.x,C.y-S.y)*180/Math.PI;
  const vista=an<.38?'perfil':L[11].x>L[12].x?'frente':'espalda';
  const u=x=>x,al=(x,y)=>x<0||x>=W?0:A[y*W+x];
  // tramo de silueta que contiene el eje del torso, con borde interpolado
  const tramo=t=>{const y=Math.round(S.y+(C.y-S.y)*t),x0=Math.round(S.x+(C.x-S.x)*t);if(y<0||y>=H||al(x0,y)<128)return null;
    let a=x0,b=x0;while(al(a-1,y)>=128)a--;while(al(b+1,y)>=128)b++;
    const ia=(al(a,y)-128)/Math.max(1,al(a,y)-al(a-1,y)),ib=(al(b,y)-128)/Math.max(1,al(b,y)-al(b+1,y));
    return {y,a:a-ia,b:b+ib,w:b-a+ia+ib,corta:a<=0||b>=W-1};};
  const brazoEn=(y,q)=>{for(const [i,j] of q){const p1=L[i],p2=L[j],lo=Math.min(p1.y,p2.y),hi=Math.max(p1.y,p2.y);if(y>=lo&&y<=hi&&hi-lo>2)return p1.x+(p2.x-p1.x)*(y-p1.y)/(p2.y-p1.y);}return null;};
  const libre=s=>s&&!s.corta&&![[[11,13],[13,15],[15,19]],[[12,14],[14,16],[16,20]]].some(q=>{const x=brazoEn(s.y,q);return x!=null&&x>s.a-2&&x<s.b+2;});
  const F=(d,h,n=17)=>Array.from({length:n},(_,i)=>tramo(d+(h-d)*i/(n-1)));
  const o={vista,giro:Math.round(giro),torso:Math.round(T),alto:H};
  // de la cabeza a los pies, en largos de torso: con la altura de la persona permite pasar los anchos a centímetros
  const pies=[27,28,29,30,31,32].map(i=>L[i]),nz=L[0];
  if(nz.v>.5&&nz.y>0&&Math.max(L[29].v,L[30].v)>.5){const pi=Math.max(...pies.map(q=>q.y));let y0=-1;
    for(let y=0;y<nz.y&&y0<0;y++)for(let x=Math.round(nz.x-T*.18);x<=nz.x+T*.18;x++)if(al(x,y)>=128){y0=y;break;}
    if(y0>1&&pi<H*.995&&(pi-y0)/T>2.8&&(pi-y0)/T<4.6)o.ta=(pi-y0)/T;}
  if(vista==='perfil'){
    // un brazo adelantado o hacia atrás ensancha la silueta: esas alturas no cuentan
    const lim=T*.34,eje=y=>S.x+(C.x-S.x)*(y-S.y)/(C.y-S.y),sin=s=>s&&!s.corta&&![[[11,13],[13,15],[15,19]],[[12,14],[14,16],[16,20]]].some(q=>{const x=brazoEn(s.y,q);return x!=null&&Math.abs(x-eje(s.y))>lim;});
    const v=F(.45,.95).filter(sin);if(v.length<9)return {error:'brazos',vista};
    const pe=F(.2,.4,9).filter(sin);o.abdomen=med(v.map(s=>s.w).sort((a,b)=>b-a).slice(0,5))/T;o.pecho=pe.length?med(pe.map(s=>s.w))/T:null;
    const me=F(.5,.8,9).filter(sin);if(me.length)o.fondo=med(me.map(s=>s.w))/T;
  }else{
    const ho=F(.02,.2,10).filter(s=>s&&!s.corta);o.hombros=ho.length?med(ho.map(s=>s.w).sort((a,b)=>b-a).slice(0,3))/T:null;
    const ci=F(.42,.92,26).filter(libre);if(ci.length>=8)o.cintura=med(ci.map(s=>s.w).sort((a,b)=>a-b).slice(0,5))/T;else o.brazos=true;
    const ca=F(.95,1.22,12).filter(libre);if(ca.length>=5)o.cadera=med(ca.map(s=>s.w).sort((a,b)=>b-a).slice(0,3))/T;
    o.ancho=an;
  }
  return o;
}
window.UFCuerpo={medir,listo:motor};
})();
