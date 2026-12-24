// The heat map and distance projection read the same FFT cells. No target positions are injected.
const palette=[[6,18,40],[10,37,74],[14,76,118],[0,147,170],[36,214,193],[255,234,119],[255,134,55],[255,247,221]];
const colors=Array.from({length:256},(_,i)=>{
  const x=i/255*(palette.length-1),k=Math.min(Math.floor(x),palette.length-2);
  return palette[k].map((v,j)=>Math.round(v+(palette[k+1][j]-v)*(x-k)));
});
export function projectRange(d){
  const power=new Float64Array(d.cols);
  for(let k=0;k<d.db.length;k++)power[k%d.cols]+=10**(d.db[k]/10);
  const max=Math.max(...power);
  return Array.from(power,v=>max?10*Math.log10(Math.max(1e-12,v/max)):-120);
}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const fmt=(v,digits=2)=>Math.abs(v)<1e-7?'0':Math.abs(v)>9999||Math.abs(v)<.001?v.toExponential(2):String(+v.toFixed(digits));
export function rangePeaks(d){
  if(d.empty)return [];
  const y=projectRange(d);
  const peaks=[];
  for(let j=0;j<y.length;j++){
    if(y[j]<-22||y[j]<=(y[j-1]??-Infinity)||y[j]<(y[j+1]??-Infinity))continue;
    peaks.push({i:d.rows/2,j,range:j*d.dr,db:y[j]});
  }
  return peaks.sort((a,b)=>b.db-a.db).slice(0,5);
}
export const at=(d,i,j)=>({i,j,range:j*d.dr,speed:(i-d.rows/2)*d.dv,db:d.db[i*d.cols+j]});
function raster(d){
  const c=document.createElement('canvas');c.width=d.cols;c.height=d.rows;
  const g=c.getContext('2d'),image=g.createImageData(c.width,c.height);
  for(let i=0;i<d.rows;i++)for(let j=0;j<d.cols;j++){
    const value=d.db[i*d.cols+j];
    const color=colors[d.empty?0:clamp(Math.round((value+55)*255/55),0,255)];
    const offset=((d.rows-1-i)*d.cols+j)*4;
    for(let k=0;k<3;k++)image.data[offset+k]=color[k];
    image.data[offset+3]=255;
  }
  g.putImageData(image,0,0);return c;
}
const cache=new WeakMap();
export function drawMap(canvas,d,{mini=false,line=false,spot=null,ratio=Math.min(2,window.devicePixelRatio||1),w=canvas.clientWidth,h=canvas.clientHeight}={}){
  if(!w||!h)return;
  if(!cache.has(d))cache.set(d,{raster:raster(d),profile:projectRange(d)});
  const data=cache.get(d);
  const left=mini?29:w<480?37:48,right=w-(mini?10:w<480?14:28),top=mini?6:28,bottom=h-(mini?17:30);
  const W=right-left,H=bottom-top;
  const px=Math.round(w*ratio),py=Math.round(h*ratio);
  if(canvas.width!==px||canvas.height!==py){canvas.width=px;canvas.height=py}
  const g=canvas.getContext('2d');g.setTransform(ratio,0,0,ratio,0,0);g.clearRect(0,0,w,h);
  const color='#b3cbdc',font=mini?10:w<480?11:12;
  function txt(t,x,y,align='left',c=color,s=font){
    g.textAlign=align;g.textBaseline='middle';g.font='500 '+s+'px "Segoe UI","Microsoft YaHei",sans-serif';g.fillStyle=c;g.fillText(t,x,y);
  }
  function stroke(x,y,a,b,c,weight=1){
    g.beginPath();g.strokeStyle=c;g.lineWidth=weight;g.moveTo(x,y);g.lineTo(a,b);g.stroke();
  }
  const X=j=>left+(j+.5)*W/d.cols,Y=i=>bottom-(i+.5)*H/d.rows;
  const P=db=>bottom-clamp(1+db/55,0,1)*H;
  if(!mini){g.fillStyle='#0b2337';g.fillRect(0,0,w,h)}
  if(!line){
    g.imageSmoothingEnabled=true;g.drawImage(data.raster,left,top,W,H);
  }else{
    g.fillStyle='#091e33';g.fillRect(left,top,W,H);
    if(!d.empty){
      g.beginPath();
      data.profile.forEach((v,j)=>{if(j)g.lineTo(X(j),P(v));else g.moveTo(X(j),P(v))});
      g.strokeStyle='#56efcf';g.lineWidth=2;g.stroke();
      g.lineTo(X(d.cols-1),bottom);g.lineTo(X(0),bottom);g.closePath();
      const grad=g.createLinearGradient(0,top,0,bottom);
      grad.addColorStop(0,'#37d7bd81');grad.addColorStop(1,'#37d7bd06');g.fillStyle=grad;g.fill();
    }
  }
  const slices=w>550?6:3;
  for(let n=0;n<=slices;n++){
    const x=left+W*n/slices;
    stroke(x,top,x,bottom,'#8db7ca28');
    txt(fmt(Math.max(0,d.cols*n/slices-.5)*d.dr,1)+(n===slices?' m':''),x,bottom+(mini?10:14),n===0?'left':n===slices?'right':'center');
  }
  for(const k of (mini?[-.375,0,.375]:[-.375,-.25,-.125,0,.125,.25,.375])){
    const y=line?P((k-.375)*64):Y((k+.5)*d.rows);
    if(y<top-1||y>bottom)continue;
    stroke(left,y,right,y,k===0&&!line?'#9bc6e05a':'#8ab3cc26');
    const val=line?(k-.375)*64:d.rows*k*d.dv;
    txt((val>0?'+':'')+fmt(val,1),left-5,y,'right');
  }
  if(!mini){
    txt(line?'相对功率 (dB)':'径向速度 (m/s)',8,14);
    if(!line){
      const grad=g.createLinearGradient(right-89,0,right-21,0);palette.forEach((v,n)=>grad.addColorStop(n/(palette.length-1),'rgb('+v.join(',')+')'));
      g.fillStyle=grad;g.fillRect(right-89,11,68,6);
      txt('−55',right-93,14,'right',color,11);txt('0 dB',right-17,14,'left',color,11);
    }
  }
  if(d.empty){txt('未发现明显候选峰',(left+right)/2,(top+bottom)/2,'center','#c4e3eb',mini?11:14)}
  if(!line&&!d.empty) for(const t of d.peaks.slice(0,mini?2:5)){
    g.beginPath();g.arc(X(t.j),Y(t.i),mini?3.5:8,0,Math.PI*2);g.strokeStyle='#d2fff6';g.lineWidth=mini?1:1.25;g.stroke();
  }
  if(spot&&!mini&&!d.empty){
    const x=X(spot.j),y=line?P(data.profile[spot.j]):Y(spot.i);
    g.setLineDash([3,4]);stroke(x,top,x,bottom,'#f0f7ff85');if(!line)stroke(left,y,right,y,'#f0f7ff85');g.setLineDash([]);
    g.beginPath();g.arc(x,y,3,0,Math.PI*2);g.fillStyle='#fff';g.fill();
  }
  function lookup(x,y){
    const j=clamp(Math.floor((x-left)*d.cols/W),0,d.cols-1),i=clamp(Math.floor((bottom-y)*d.rows/H),0,d.rows-1);
    return at(d,i,j);
  }
  return {lookup,profile:data.profile};
}
