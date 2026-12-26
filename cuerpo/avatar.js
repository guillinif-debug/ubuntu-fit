/* Avatar de Ubuntu Fit: separa a la persona del fondo. Todo ocurre en el dispositivo, con el mismo modelo que mide la silueta. */
(function(){
async function recorta(src){
  const im=new Image();im.src=src;await im.decode();
  const p=await UFCuerpo.listo(),k=Math.min(1,1100/Math.max(im.naturalWidth,im.naturalHeight)),W=Math.round(im.naturalWidth*k),H=Math.round(im.naturalHeight*k);
  const c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(im,0,0,W,H);
  p.reset();
  const r=await new Promise((ok,no)=>{p.onResults(x=>{if(!x.segmentationMask||!x.poseLandmarks)return ok(null);
    const m=document.createElement('canvas');m.width=W;m.height=H;const q=m.getContext('2d',{willReadFrequently:true});q.imageSmoothingQuality='high';q.drawImage(x.segmentationMask,0,0,W,H);
    ok({m:q.getImageData(0,0,W,H).data,l:x.poseLandmarks});});p.send({image:c}).catch(no);});
  if(!r)return null;
  const d=g.getImageData(0,0,W,H),D=d.data;let x0=W,x1=0,y0=H,n=0;
  // borde apenas metido hacia adentro, para que no quede una línea del fondo
  for(let i=0;i<W*H;i++){const a=r.m[i*4+3]/255,u=Math.max(0,Math.min(1,(a-.45)/.4)),v=u*u*(3-2*u);D[i*4+3]=Math.round(v*255);if(v>.6){const x=i%W,y=(i/W)|0;n++;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;}}
  if(n<W*H*.02)return null;
  g.putImageData(d,0,0);
  const P=i=>({x:r.l[i].x*W,y:r.l[i].y*H,v:r.l[i].visibility}),a=P(11),b=P(12),z=P(0),hom=Math.hypot(a.x-b.x,a.y-b.y),alto=Math.abs((a.y+b.y)/2-z.y);
  return {c,W,H,cx:(a.x+b.x)/2*.7+z.x*.3,top:y0,ancho:Math.max(hom*1.55,alto*2.6)};
}
window.UFAvatar={recorta};
})();
