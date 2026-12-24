import {fmt} from './rd-plot.mjs';
export const signed=v=>(v>0?'+':'')+fmt(v);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const mint='#55e6cc',amber='#ffb462',paper='#eaf6ff',muted='#acc5d7';
const speedColor=v=>v<0?mint:v>0?amber:muted;
function ctx(canvas){
  const w=canvas.clientWidth,h=canvas.clientHeight,r=Math.min(2,window.devicePixelRatio||1);
  if(!w||!h)return {};
  const c=canvas.getContext('2d');
  if(canvas.width!==Math.round(w*r)||canvas.height!==Math.round(h*r)){
    canvas.width=Math.round(w*r);canvas.height=Math.round(h*r);
  }
  c.setTransform(r,0,0,r,0,0);c.clearRect(0,0,w,h);
  const line=(x,y,u,v,col,weight=1)=>{
    c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.strokeStyle=col;c.lineWidth=weight;c.stroke();
  };
  const text=(msg,x,y,col=muted,align='center',size=w>540?12:11)=>{
    c.fillStyle=col;c.textAlign=align;c.textBaseline='middle';c.font='500 '+size+'px "Segoe UI","Microsoft YaHei",sans-serif';c.fillText(msg,x,y);
  };
  const dot=(x,y,r,col,inside)=>{
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.lineWidth=1.5;
    if(inside){c.fillStyle=inside;c.fill()}
    c.strokeStyle=col;c.stroke();
  };
  return {c,w,h,line,text,dot};
}
function trace(c,n,X,Y,col,width=1.6){
  c.beginPath();let start=true;
  for(let k=0;k<n;k++){
    const y=Y(k);if(!Number.isFinite(y)){start=true;continue}
    if(start)c.moveTo(X(k),y);else c.lineTo(X(k),y);start=false;
  }
  c.lineJoin='round';c.strokeStyle=col;c.lineWidth=width;c.stroke();
}
const colors=[[7,22,46],[11,50,83],[13,98,136],[16,181,186],[89,231,194],[255,204,87],[255,252,221]];
const ramp=Array.from({length:256},(_,k)=>{
  const x=6*k/255,i=Math.min(5,Math.floor(x));return colors[i].map((f,j)=>f+(x-i)*(colors[i+1][j]-f));
});
const rasters=new WeakMap();
function heat(d){
  if(!rasters.has(d)){
    const img=document.createElement('canvas');img.width=d.cols;img.height=d.rows;
    const c=img.getContext('2d'),a=c.createImageData(d.cols,d.rows);
    for(let i=0;i<d.rows;i++)for(let j=0;j<d.cols;j++){
      const k=((d.rows-1-i)*d.cols+j)*4;
      const rgb=ramp[clamp(Math.round((d.db[i*d.cols+j]+65)*255/65),0,255)];
      a.data.set(rgb,k);a.data[k+3]=255;
    }
    c.putImageData(a,0,0);rasters.set(d,img);
  }
  return rasters.get(d);
}
export function drawSignal(canvas,s){
  const {c,w,h,line,text,dot}=ctx(canvas);if(!c)return;
  const {d,stage,det,probe:t,channels,channel,chirp,cfg,cut,train,guard}=s;
  const raw=stage===0,cfar=stage===3,slice=cfar&&cut,map=stage===2||cfar&&!cut;
  const n=raw?cfg.n:d.cols,offset=chirp*cfg.n*2;
  const arr=channels[channel],samples=raw?arr.subarray(offset,offset+cfg.n*2):null;
  const limit=raw?Math.max(1e-24,...Array.from(samples,Math.abs)):1;
  const l=w>520?54:41,r=w-16,b=h-33,top=32,W=r-l,H=b-top,dx=W/n,dy=H/d.rows;
  const X=j=>l+(j+.5)*dx;
  const Y=i=>b-(i+.5)*dy;
  const level=v=>raw?top+H*(1-v/limit)/2:b-H*clamp((v+80)/85,0,1);
  const px=X(t.j),py=Y(t.i);
  const row=t.i*d.cols;
  const probe=(x,y)=>({j:clamp(Math.floor((x-l)/dx),0,n-1),i:map?clamp(Math.floor((b-y)/dy),0,d.rows-1):t.i});
  c.fillStyle='#0a2135';c.fillRect(0,0,w,h);
  if(map)c.drawImage(heat(d),l,top,W,H);
  const divisions=w>610?6:3;
  for(let k=0;k<=divisions;k++){
    const j=Math.round((n-1)*k/divisions),x=X(j);
    line(x,top,x,b,'#acc8d423');text(raw?j:fmt(j*d.dr,1),x,b+13,muted,k===0?'left':k===divisions?'right':'center');
  }
  text(raw?'采样点':'距离 (m)',r,b+24,muted,'right',10);
  if(map){
    for(let k=1;k<8;k++){
      const i=Math.round(k*d.rows/8),y=Y(i);
      line(l,y,r,y,k===4?'#a9e1dc55':'#acc8d426');text(fmt((i-d.rows/2)*d.dv,1),l-6,y,muted,'right');
    }
  }else for(let k=0;k<=4;k++){
    const value=raw?(k-2)*limit/2:(k-4)*20,y=level(value);
    line(l,y,r,y,'#acc8d42b');text(raw?fmt(value/limit,1):value,l-6,y,muted,'right');
  }
  text(raw?'归一化幅度':map?'径向速度 (m/s)':'相对功率 (dB)',12,16,muted,'left');
  if(raw){
    trace(c,n,X,j=>level(samples[2*j]),mint,1.4);
    trace(c,n,X,j=>level(samples[2*j+1]),amber,1.4);
  }else if(map){
    const grad=c.createLinearGradient(r-94,0,r-32,0);
    colors.forEach((p,k)=>grad.addColorStop(k/6,'rgb('+p.join(',')+')'));
    c.fillStyle=grad;c.fillRect(r-94,13,62,6);
    text('−65',r-98,16,muted,'right');text('0 dB',r,16,muted,'right');
    if(cfar){
      const edge=train+guard;
      c.fillStyle='#192c40a0';c.beginPath();c.rect(l,top,W,H);c.rect(l+edge*dx,top+edge*dy,W-2*edge*dx,H-2*edge*dy);c.fill('evenodd');
      c.strokeStyle='#a0c2dc66';c.setLineDash([4,4]);c.strokeRect(l+edge*dx,top+edge*dy,W-2*edge*dx,H-2*edge*dy);c.setLineDash([]);
      if(Number.isFinite(det.threshold[row+t.j])){
        const box=(m,color)=>{c.strokeStyle=color;c.strokeRect(px-(m+.5)*dx,py-(m+.5)*dy,(2*m+1)*dx,(2*m+1)*dy)};
        box(edge,'#68fcead4');box(guard,'#ffb462');
      }
      for(const [k,p] of det.hits.entries()){
        const x=X(p.j),y=Y(p.i),selected=p.j===t.j&&p.i===t.i,col=speedColor(p.speed);
        dot(x,y,selected?9:6,col);
        if(k<10||selected){const side=x>r-35?-1:1;text(String(k+1),x+side*14,y<top+18?y+11:y-9,col,side>0?'left':'right',12)}
      }
    }
  }else{
    const sig=j=>slice?d.db[row+j]:d.profile[j];
    trace(c,n,X,j=>level(sig(j)),mint,1.9);
    if(slice)trace(c,n,X,j=>level(det.threshold[row+j]),amber,1.8);
    if(!d.empty)dot(px,level(sig(t.j)),4,paper,mint);
    if(slice&&Number.isFinite(det.threshold[row+t.j]))dot(px,level(det.threshold[row+t.j]),3,amber,amber);
  }
  c.setLineDash([3,4]);line(px,top,px,b,'#eaf6ff84');
  if(map)line(l,py,r,py,'#eaf6ff84');c.setLineDash([]);
  if(map)dot(px,py,2,paper,paper);
  if(!raw&&d.empty)text('当前没有有效回波',l+W/2,top+H/2,paper);
  return {probe};
}
export function drawWindow(canvas,train,guard){
  const {c,w,h}=ctx(canvas);if(!c)return;
  const k=train+guard,step=Math.min(w,h)/(2*k+1),gap=Math.min(step*.17,1);
  for(let i=-k;i<=k;i++)for(let j=-k;j<=k;j++){
    const r=Math.max(Math.abs(i),Math.abs(j));
    c.fillStyle=r===0?'#ff9742':r<=guard?'#aabcca':'#269e91';
    c.fillRect(w/2+(j-.5)*step+gap/2,h/2+(i-.5)*step+gap/2,step-gap,step-gap);
  }
}
// Preview each stage using the current frame, including zero detections and missing angles.
export function previews(nodes,s){
  const {d,det,channels,cfg}=s;
  nodes.forEach((canvas,stage)=>{
    const {c,w,h,dot,line}=ctx(canvas);if(!c)return;
    const X=j=>2+(w-4)*j/(d.cols-1),Y=i=>h-2-(h-4)*i/(d.rows-1);
    const col=stage===s.stage?'#007567':'#4a8894';
    if(stage===0){
      const n=Math.min(38,cfg.n),a=channels[0],peak=Math.max(1e-24,...Array.from(a.slice(0,n*2),Math.abs));
      trace(c,n,j=>j*w/(n-1),j=>h*(.5-.44*a[2*j]/peak),col,1.3);
    }else if(stage===1){
      trace(c,d.cols,X,j=>h*(.92-.83*clamp(1+d.profile[j]/62,0,1)),col,1.5);
    }else if(stage===2){
      c.fillStyle='#0a2135';c.fillRect(0,0,w,h);c.drawImage(heat(d),0,0,w,h);
    }else if(stage===3){
      for(const p of det.hits)dot(X(p.j),Y(p.i),2,col,col);
      if(!det.hits.length)line(0,h/2,w,h/2,'#b2c8d1');
    }else{
      const D=Math.max(.01,...det.hits.filter(p=>p.x!=null).map(p=>p.range));
      line(1,h-1,w-1,h-1,'#aac7d1');line(w/2,0,w/2,h,'#aac7d1');
      for(const p of det.hits)if(p.x!=null)dot(w/2+p.x*(w/2-3)/D,h-2-p.y*(h-5)/D,2,col,col);
    }
  });
}
