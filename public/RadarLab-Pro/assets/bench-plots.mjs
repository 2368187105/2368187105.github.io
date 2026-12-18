const ink='#c2d9e6',muted='#93b1c4',accent='#5ee8d2';
function surface(canvas) {
  const w=canvas.clientWidth,h=canvas.clientHeight;
  const d=Math.min(2,devicePixelRatio||1);
  if(!w||!h)return;
  const W=Math.round(w*d),H=Math.round(h*d);
  if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
  const c=canvas.getContext('2d');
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

export function drawSpectrum(canvas,result,cursor){
  const s=surface(canvas);if(!s||!result)return;
  const {w,h,c,line,label}=s,{db,dr,peak}=result;
  const left=40,right=w-20,top=40,bottom=h-42;
  const X=i=>left+i/(db.length-1)*(right-left),Y=v=>top+Math.min(1,-v/100)*(bottom-top);
  label('相对幅度 / dB',left,22,ink);
  for(let t=0;t<=100;t+=20){
    line([left,Y(-t)],[right,Y(-t)]);label(-t,left-8,Y(-t)+4,muted,'right');
  }
  const steps=w<450?4:6;
  for(let i=0;i<=steps;i++){
    const k=(db.length-1)*i/steps,x=X(k);
    line([x,top],[x,bottom]);label(Number((k*dr).toPrecision(3)),x,bottom+17,muted,'center');
  }
  label('距离 / m',(left+right)/2,h-6,ink,'center');
  const fill=c.createLinearGradient(0,top,0,bottom);
  fill.addColorStop(0,'#44dfca80');fill.addColorStop(1,'#44dfca08');
  c.beginPath();db.forEach((d,i)=>c.lineTo(X(i),Y(d)));c.lineWidth=1.7;
  c.strokeStyle=accent;c.stroke();c.lineTo(right,bottom);c.lineTo(left,bottom);c.closePath();c.fillStyle=fill;c.fill();
  const k=cursor==null?peak:Math.round(Math.max(0,Math.min(1,(cursor-left)/(right-left)))*(db.length-1));
  const x=X(k),y=Y(db[k]);
  c.setLineDash([4,4]);line([x,top],[x,bottom],'#ffbd7c');c.setLineDash([]);
  c.beginPath();c.arc(x,y,4,0,Math.PI*2);c.fillStyle='#ffbd7c';c.fill();
  label(`${(dr*k).toFixed(3)} m   ${db[k].toFixed(1)} dB`,right,22,'#ffcc95','right');
}

export const defaultView=()=>({az:-.46,el:.54,zoom:1});
export function drawCloud(canvas,data,frame,limit,view,grid=0.1){
  const s=surface(canvas);if(!s)return;
  const {w,h,c,line,label}=s;
  const r=Math.max(.01,data.radius);
  // Bound the work for exceptionally large coordinate ranges. Label the actual drawn grid.
  const spacing=grid*Math.max(1,Math.ceil(r/(grid*400)));
  const scale=Math.min(w*.44,h*.43)/r*view.zoom;
  const ca=Math.cos(view.az),sa=Math.sin(view.az),ce=Math.cos(view.el),se=Math.sin(view.el);
  const project=(x,y,z)=>[w*.5+scale*(x*ca-y*sa),h*.51-scale*((x*sa+y*ca)*se+z*ce)];
  const half=Math.ceil(r/spacing),edge=spacing*half;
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
  const points=data.map.get(frame);
  const colors=Array.from({length:128},(_,i)=>'hsl('+(207-174*i/127)+' 90% 65%)');
  const size=points.length>10000?1.65:3.6;
  for(const p of points){
    if(p.range>limit)continue;
    const [x,y]=project(p.x,p.y,p.z);
    c.fillStyle=colors[Math.round(127*p.range/r)];c.fillRect(x-size/2,y-size/2,size,size);
  }
  c.fillStyle='#fff';c.beginPath();c.arc(...origin,3,0,Math.PI*2);c.fill();
  const fine=Number(spacing.toFixed(1)),bold=Number((spacing*5).toFixed(1));
  label('网格 '+fine+' m · 粗线 '+bold+' m',15,23,ink);
  if(spacing>grid)label('大范围视图已简化网格',15,41,muted);
  label('× '+view.zoom.toFixed(1),w-15,23,ink,'right');
  const g=c.createLinearGradient(16,0,122,0);
  colors.forEach((color,i)=>g.addColorStop(i/127,color));
  c.fillStyle=g;c.fillRect(16,h-32,106,5);
  label('0 m',16,h-10);label(Number(r.toPrecision(3))+' m',122,h-10,ink,'right');
  label('到原点的距离',132,h-26,ink);
}

export function demoCloud(){
  const rows=['frame,x,y,z'];
  for(let f=0;f<18;f++){
    for(let j=0;j<200;j++){
      const side=j%2?1:-1;
      const x=side*(3+.07*Math.sin(j*10)),y=(j%40)*.295-5.8,z=Math.floor(j/40)*.52+.04*Math.cos(j*3);
      rows.push([f,x,y,z].map(x=>+x.toFixed(3)).join(','));
    }
    for(let j=0;j<52;j++)rows.push([f,.65*Math.cos(j*7),-4+f*.48+.42*Math.sin(j*7),j%9*.2].map(x=>+x.toFixed(3)).join(','));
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
