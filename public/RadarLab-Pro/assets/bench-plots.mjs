const ink='#c2d9e6',muted='#93b1c4',accent='#5ee8d2';
function surface(canvas) {
  const w=canvas.clientWidth,h=canvas.clientHeight;
  const d=Math.min(2,globalThis.devicePixelRatio||1);
  if(!w||!h)return;
  const W=Math.round(w*d),H=Math.round(h*d);
  if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
  const c=canvas.getContext('2d');
  if(!c)return;
  c.setTransform(d,0,0,d,0,0);
  c.clearRect(0,0,w,h);
  c.fillStyle='#10283e';c.fillRect(0,0,w,h);
  c.font='12px "Segoe UI",sans-serif';
  function line(a,b,color='#27465c',width=1){
    c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(...a);c.lineTo(...b);c.stroke();
  }
  function label(text,x,y,color=muted,align='left'){
    c.textAlign=align;c.fillStyle=color;c.fillText(text,x,y);
  }
  return {w,h,c,line,label};
}

export function drawSpectrum(canvas,result,cursor,{baseline,targets,focus}={}){
  const surface2d=surface(canvas);
  if(!surface2d||!result)return;
  const {w,h,c,line,label}=surface2d;
  const left=w<360?32:42,right=w-24,top=41,bottom=h-43;
  const last=r=>r.dr*(r.db.length-1);
  const lo=focus?focus[0]:0,hi=focus?focus[1]:Math.max(last(result),baseline?last(baseline):0);
  const depth=focus?60:100;
  const X=r=>left+(r-lo)/(hi-lo)*(right-left),Y=v=>top+Math.min(1,-v/depth)*(bottom-top);
  label(w<385?'dB':'相对幅度 / dB',left,22,ink);
  for(let t=0;t<=depth;t+=20){
    line([left,Y(-t)],[right,Y(-t)]);label(-t,left-6,Y(-t)+4,muted,'right');
  }
  const steps=w<375?3:w<560?4:6;
  for(let i=0;i<=steps;i++){
    const d=lo+(hi-lo)*i/steps,x=X(d);
    line([x,top],[x,bottom]);label(Number(d.toPrecision(3)),x,bottom+17,muted,'center');
  }
  label('距离 / m',(left+right)/2,h-7,ink,'center');
  c.save();c.beginPath();c.rect(left-1,top-3,right-left+2,bottom-top+5);c.clip();
  const trace=(r,base)=>{
    const start=Math.max(0,Math.floor(lo/r.dr)),end=Math.min(r.db.length-1,Math.ceil(hi/r.dr));
    if(end<start)return;
    c.beginPath();
    for(let i=start;i<=end;i++)c.lineTo(X(i*r.dr),Y(r.db[i]));
    c.strokeStyle=base?'#ffbd70':accent;c.lineWidth=base?1.7:1.9;
    if(base)c.setLineDash([5,3]);
    c.stroke();c.setLineDash([]);
    if(!base){
      const fill=c.createLinearGradient(0,top,0,bottom);
      fill.addColorStop(0,'#44dfca55');fill.addColorStop(1,'#44dfca05');
      c.lineTo(X(end*r.dr),bottom);c.lineTo(X(start*r.dr),bottom);
      c.closePath();c.fillStyle=fill;c.fill();
    }
  };
  if(targets){
    c.setLineDash([3,4]);
    for(const d of targets)line([X(d),top],[X(d),bottom],'#adc6fc',1.25);
    c.setLineDash([]);
  }
  trace(result,false);
  if(baseline)trace(baseline,true);
  const pos=lo+(cursor-left)/(right-left)*(hi-lo);
  const k=cursor==null?result.peak:Math.max(0,Math.min(result.db.length-1,Math.round(pos/result.dr)));
  const x=X(k*result.dr),y=Y(result.db[k]);
  c.setLineDash([3,4]);line([x,top],[x,bottom],'#affcf1');c.setLineDash([]);
  c.beginPath();c.arc(x,y,4,0,Math.PI*2);c.fillStyle=accent;c.fill();c.restore();
  const size=w<360?3:4;
  label((baseline?'B  ':'')+(k*result.dr).toFixed(size)+' m    '+result.db[k].toFixed(1)+' dB',right,22,accent,'right');
}

export const defaultView=data=>data?.demo==='walk'?{az:-.42,el:.18,zoom:1}:{az:-.46,el:.54,zoom:1};
export function drawCloud(canvas,data,frame,limit,view,grid=0.1,clusters=null,tracks=null,marks=[]){
  const s=surface(canvas);if(!s)return {pick:()=>null};
  const {w,h,c,line,label}=s;
  const walking=data.demo==='walk';
  const centered=data.pair&&view.el===Math.PI/2&&view.az===0;
  const far=Number.isFinite(data.radius)&&data.radius>0?Math.max(.01,data.radius):1;
  const ruler=data.demo==='measure';
  const r=centered?1.42:ruler?2.12:far;
  // Frame the whole 3.3 m walk, centred 2.2 m to the left of the path's
  // heading. Keep the ground and radar origin fixed as the person moves.
  const heading=.745,centerX=walking?-2.2*Math.sin(heading):0;
  const centerY=walking?2.2*Math.cos(heading):centered?2.8:ruler?1.55:0,centerZ=walking ? .89 : 0;
  // Keep a few grid lines in close-ups and cap the work for large scenes.
  if(!Number.isFinite(grid)||grid<=0)grid=.1;
  const spacing=r<grid?10**Math.floor(Math.log10(r/3)):grid*Math.max(1,Math.ceil(r/(grid*400)));
  const ca=Math.cos(view.az),sa=Math.sin(view.az),ce=Math.cos(view.el),se=Math.sin(view.el);
  let scale=Math.min(w*.44,h*.43)/r*view.zoom;
  if(walking){
    const forward=Math.abs(Math.cos(view.az+heading)),lateral=Math.abs(Math.sin(view.az+heading));
    const halfWidth=2.14*forward+.29*lateral;
    const halfHeight=Math.abs(se)*(2.14*lateral+.29*forward)+.9*ce;
    scale=Math.min(w*.44/halfWidth,h*.36/halfHeight)*view.zoom;
  }
  const project=(x,y,z)=>{
    x-=centerX;y-=centerY;z-=centerZ;
    return [w*.5+scale*(x*ca-y*sa),h*.51-scale*((x*sa+y*ca)*se+z*ce)];
  };
  const half=Math.ceil((r+centerY)/spacing),edge=spacing*half;
  for(let i=-half;i<=half;i++){
    const j=i*spacing,major=i%5===0;
    const color=major?'#3a6178':'#28485e',width=major?1.1:.55;
    line(project(-edge,j,0),project(edge,j,0),color,width);
    line(project(j,-edge,0),project(j,edge,0),color,width);
  }
  const origin=project(0,0,0);
  for(const [x,y,z,color,text] of [[1,0,0,'#ffb37b','X'],[0,1,0,'#67e5c6','Y'],[0,0,1,'#8abefa','Z']]){
    const to=project(x*r*.88,y*r*.88,z*r*.88);
    if(Math.hypot(to[0]-origin[0],to[1]-origin[1])<20)continue;
    line(origin,to,color,1.3);label(text,to[0]+5,to[1]-3,color);
  }
  const points=data.map.get(frame)??[];
  const inside=(x,y)=>x>=0&&x<w&&y>=0&&y<h;
  const selected=[];
  // Reuse this frame's exact projection on demand. No extra hit map per animation frame.
  function pick(x,y,radius=14){
    if(!Number.isFinite(x)||!Number.isFinite(y)||!inside(x,y)||!Number.isFinite(radius)||radius<0)return null;
    let best=radius*radius,nearest=null;
    for(const p of points){
      if(p.range>limit)continue;
      const [px,py]=project(p.x,p.y,p.z);
      if(!inside(px,py))continue;
      const d=(x-px)**2+(y-py)**2;
      if(d<=best){best=d;nearest=p}
    }
    return nearest;
  }
  const colors=Array.from({length:128},(_,i)=>'hsl('+(207-174*i/127)+' 90% 65%)');
  const size=points.length>10000?1.65:3.6;
  const near=walking&&far>2?2:0;
  let index=0;
  for(const p of points){
    if(p.range>limit)continue;
    const [x,y]=project(p.x,p.y,p.z);
    if(marks.length&&inside(x,y)){
      if(p===marks[0])selected[0]=[x,y];
      else if(p===marks[1])selected[1]=[x,y];
    }
    if(clusters){
      const id=clusters.labels[index++];
      c.fillStyle=id<0?'#9bb2c2':clusterColor(id);
      if(id<0){c.fillRect(x-1.5,y-1.5,3,3);continue}
      const radius=points.length<100?Math.min(4.5,Math.max(2,scale*.033)):2.8;
      if(id%2)c.fillRect(x-radius,y-radius,2*radius,2*radius);
      else{c.beginPath();c.arc(x,y,radius,0,Math.PI*2);c.fill()}
    }else{
      c.fillStyle=colors[Math.round(127*(p.range-near)/(far-near))];
      if(walking){
        c.beginPath();c.arc(x,y,Math.min(4.2,Math.max(1.8,scale*.035)),0,Math.PI*2);c.fill();
      }else c.fillRect(x-size/2,y-size/2,size,size);
    }
  }
  c.fillStyle='#fff';c.beginPath();c.arc(...origin,3,0,Math.PI*2);c.fill();
  for(const t of tracks||[]){
    const color=clusterColor((t.id+2)%6);
    const trail=t.path.map(p=>project(p.x,p.y,p.z));
    for(let j=1;j<trail.length;j++){
      line(trail[j-1],trail[j],'#092435',5);
      line(trail[j-1],trail[j],color,2.5);
    }
    const [x,y]=project(t.x,t.y,t.z);
    c.strokeStyle=color;c.lineWidth=2;c.beginPath();c.arc(x,y,9,0,Math.PI*2);c.stroke();
    const tx=Math.max(1,Math.min(x+10,w-53)),ty=Math.max(31,Math.min(y-27,h-44));
    c.fillStyle='#092435eb';c.fillRect(tx,ty,50,21);
    label('T'+t.id,tx+5,ty+15,color);
  }
  if(clusters){
    label('XY 聚类 · '+clusters.groups+' 簇',15,21,ink);
    label('网格 '+Number(spacing.toPrecision(3))+' m',w-15,21,muted,'right');
    label(centered?'俯视局部 · 灰点为噪声':'灰点为噪声 · 颜色仅区分本帧各簇',15,h-14,muted);
  }else{
    const fine=Number(spacing.toPrecision(10)),bold=Number((spacing*5).toPrecision(10));
    label('网格 '+fine+' m · 粗线 '+bold+' m',15,23,ink);
    if(spacing>grid)label('大范围视图已简化网格',15,41,muted);
    if(spacing<grid)label('近距离视图已细分网格',15,41,muted);
    label('× '+view.zoom.toFixed(1),w-15,23,ink,'right');
    const g=c.createLinearGradient(16,0,122,0);
    colors.forEach((color,i)=>g.addColorStop(i/127,color));
    c.fillStyle=g;c.fillRect(16,h-32,106,5);
    label(near+' m',16,h-10);label(Number(far.toPrecision(3))+' m',122,h-10,ink,'right');
    label('到原点的距离',132,h-26,ink);
  }
  if(selected.length)drawCloudMarks(s,selected,marks);
  return {pick};
}

function drawCloudMarks({w,h,c,line,label},selected,marks){
  const [a,b]=selected,outline='#092435';
  c.save();
  if(a&&b){
    c.setLineDash([5,4]);line(a,b,outline,4);line(a,b,'#e4f5ff',1.7);c.setLineDash([]);
  }
  c.font='bold 12px "Segoe UI",sans-serif';
  const used=[];
  const overlap=a&&b&&Math.hypot(a[0]-b[0],a[1]-b[1])<3;
  selected.forEach(([x,y],i)=>{
    const color=i?'#ffbd70':accent,radius=i&&overlap?14:8;
    c.beginPath();c.arc(x,y,radius,0,Math.PI*2);
    c.strokeStyle=outline;c.lineWidth=5;c.stroke();
    c.strokeStyle=color;c.lineWidth=2.5;c.stroke();
    // Fit the badge inside the plot and keep both close returns readable.
    const sx=x<w/2?1:-1,sy=y<h/2?1:-1;
    const offsets=[[-16,-16],[16,-16],[-16,16],[16,16],[0,24],[0,-24],[24,0],[-24,0],
      [sx*16,sy*44],[sx*44,sy*16],[sx*44,sy*44],[sx*16,sy*70],[sx*70,sy*44]];
    for(const [dx,dy] of offsets){
      const tx=x+dx,ty=y+dy;
      if(tx<11||tx>w-11||ty<11||ty>h-11)continue;
      if(h>175&&(ty<36||ty>h-43))continue;
      if(selected.some(([u,v])=>Math.hypot(tx-u,ty-v)<(overlap?24:20))||used.some(([u,v])=>Math.hypot(tx-u,ty-v)<22))continue;
      const dist=Math.hypot(dx,dy);
      if(dist>25)line([x+dx*(radius+2)/dist,y+dy*(radius+2)/dist],[tx,ty],color,1.2);
      c.beginPath();c.arc(tx,ty,9,0,Math.PI*2);
      c.fillStyle=color;c.fill();c.strokeStyle=outline;c.lineWidth=2;c.stroke();
      label(i?'B':'A',tx,ty+4,outline,'center');
      used.push([tx,ty]);break;
    }
  });
  if(a&&b){
    const [p,q]=marks;
    const text=Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z).toFixed(3)+' m';
    const half=Math.ceil((c.measureText?.(text).width??text.length*7)/2)+8;
    const x=Math.max(half+6,Math.min(w-half-6,(a[0]+b[0])/2));
    for(const dy of [0,-31,31,-57,57]){
      const y=(a[1]+b[1])/2+dy;
      if(y<42||y>h-50||w<2*half+12)continue;
      if([a,b,...used].some(([u,v])=>Math.abs(x-u)<half+13&&Math.abs(y-v)<25))continue;
      c.fillStyle=outline;c.fillRect(x-half-1,y-12,half*2+2,24);
      c.fillStyle='#e2faf6';c.fillRect(x-half,y-11,half*2,22);
      label(text,x,y+4,outline,'center');break;
    }
  }
  c.restore();
}

function clusterColor(id){
  return ['#48ead1','#ffbb72','#8bbeff','#f798c5','#cdacff','#eae974'][id]??'hsl('+((id*137)%360)+' 80% 70%)';
}
export function demoCloud(){
  const rows=['frame,x,y,z,simulated'];
  for(let f=0;f<18;f++){
    for(let j=0;j<200;j++){
      const side=j%2?1:-1;
      const x=side*(3+.05*Math.sin(j*10)),y=Math.floor(j%100/2)*.235-5.8,z=Math.floor(j/100)*1.6+.04*Math.cos(j*3);
      rows.push([f,x,y,z,1].map(x=>+x.toFixed(3)).join(','));
    }
    for(let j=0;j<50;j++){
      const k=Math.floor(j/2);
      rows.push([f,.65*Math.cos(k*7),-4+f*.48+.42*Math.sin(k*7),k%9*.2+j%2*.08,1].map(x=>+x.toFixed(3)).join(','));
    }
    rows.push([f,1.8,4.3,.4,1].join(','),[f,-2,-3.3,1.1,1].join(','));
  }
  return rows.join('\n');
}
export function demoSignal(){
  const rows=['i,q'];
  for(let j=0;j<256;j++){
    const a=2*Math.PI*j/256;
    rows.push([Math.cos(a*36)+.37*Math.cos(a*81)+.028*Math.sin(j*j),Math.sin(a*36)+.37*Math.sin(a*81)+.028*Math.cos(j*j)].map(x=>x.toFixed(6)).join(','));
  }
  return rows.join('\n');
}
