// Orthographic radar plot. All layout and hit testing use CSS pixels.
const TAU = 2*Math.PI;
const clamp = (x,a,b) => Math.min(b,Math.max(a,x));
const valid = v => Number.isFinite(v);
const ink = v => v < 0 ? '#45dfce' : v > 0 ? '#ffb263' : '#b0c2da';
const metre = x => String(+x.toPrecision(5)).replace('-', '−');
function division(span) {
  const v = span/6, base = 10**Math.floor(Math.log10(v));
  return [1,2,2.5,5,10].find(n=>n*base>=v)*base;
}

function layout(rows,w,h,az,el,zoom) {
  const ca=Math.cos(az), sa=Math.sin(az), ce=Math.cos(el), se=Math.sin(el);
  const basis = (x,y,z) => {
    const f = sa*x+ca*y;
    return {x:ca*x-sa*y, y:-se*f-ce*z, depth:se*z-ce*f};
  };
  let X=0, y0=0, y1=0, z0=0, z1=0;
  for(const r of rows) {
    X=Math.max(X,Math.abs(r.x)); y0=Math.min(y0,r.y); y1=Math.max(y1,r.y);
    z0=Math.min(z0,r.z); z1=Math.max(z1,r.z);
  }
  const span = Math.max(2*X,y1-y0,z1-z0) || 10;
  const step=division(span), up=n=>step*Math.ceil(n/step);
  X=up(Math.max(X+step*.13, span*clamp(w/h*.255,.32,.62)));
  y0=y0<0 ? -up(-y0+step*.13) : 0;
  y1=up(Math.max(y1+step*.13,span*.38));
  z0=z0<0 ? -up(-z0) : 0;
  z1=up(Math.max(z1,step));
  // Bound the entire rotated room including the tops of all vertical projections.
  const corners=[];
  for (const x of [-X,X]) for(const y of [y0,y1]) for(const z of [z0,z1]) corners.push(basis(x,y,z));
  const left=Math.min(...corners.map(p=>p.x)),right=Math.max(...corners.map(p=>p.x));
  const top=Math.min(...corners.map(p=>p.y)),bottom=Math.max(...corners.map(p=>p.y));
  const scale=Math.min(Math.max(1,w-70)/(right-left), Math.max(1,h-60)/(bottom-top))*zoom;
  function project(x,y,z=0) {
    const p=basis(x,y,z);
    return {x:w/2+(p.x-(left+right)/2)*scale,y:h/2+(p.y-(top+bottom)/2)*scale,depth:p.depth};
  }
  return {project, step, X, y0, y1, z0, z1, scale, farX:sa<0?-X:X, farY:ca<0?y0:y1};
}

export function drawCloud(canvas,hits,{az=-.40, el=.54, zoom=1, selected=0}={}) {
  const dpr=canvas.ownerDocument?.defaultView?.devicePixelRatio || globalThis.devicePixelRatio || 1;
  const rect=canvas.getBoundingClientRect?.();
  const w=canvas.clientWidth || rect?.width || 0, h=canvas.clientHeight || rect?.height || 0;
  const empty={pick:()=>-1};
  if(!w || !h) return empty;
  const pw=Math.max(1,Math.round(w*dpr)), ph=Math.max(1,Math.round(h*dpr));
  if(canvas.width!==pw) canvas.width=pw;
  if(canvas.height!==ph) canvas.height=ph;
  const g=canvas.getContext('2d');
  if(!g) return empty;
  const rows=[];
  hits.forEach((p,index)=>{
    if (p && valid(p.x) && valid(p.y) && valid(p.z)) {
      rows.push({x:p.x,y:p.y,z:p.z,index,color:ink(p.speed),active:index===selected});
    }
  });
  const view=layout(rows,w,h,az,el,valid(zoom) && zoom>0?zoom:1);
  const {project:P,step:s,X,y0,y1,z0,z1,farX,farY,scale}=view;
  const small=w<460, size=small?11:12;
  const inside=(p,margin=0)=>p.x>=margin && p.x<=w-margin && p.y>=margin && p.y<=h-margin;
  const add=(p,x,y)=>({x:p.x+x,y:p.y+y});
  const mid=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
  function stroke(a,b,color,width=1,dash=[]) {
    g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);
    g.setLineDash(dash);g.lineWidth=width;g.strokeStyle=color;g.stroke();
    if(dash.length) g.setLineDash([]);
  }
  function polygon(points,color) {
    g.beginPath(); points.forEach((p,i)=>i?g.lineTo(p.x,p.y):g.moveTo(p.x,p.y));
    g.closePath(); g.fillStyle=color; g.fill();
  }
  function disk(p,r,fill,line=null,width=1) {
    g.beginPath();g.arc(p.x,p.y,r,0,TAU);
    if(fill){g.fillStyle=fill;g.fill();}
    if(line){g.lineWidth=width;g.strokeStyle=line;g.stroke();}
  }
  function glow(p,r,color) {
    const light=g.createRadialGradient(p.x,p.y,0,p.x,p.y,r);
    light.addColorStop(0,color+'65');light.addColorStop(.36,color+'26');light.addColorStop(1,color+'00');
    disk(p,r,light);
  }
  function font(weight,px) {
    g.font=weight+' '+px+'px "Segoe UI", "Microsoft YaHei", system-ui, sans-serif';
  }
  function print(p,text,color,weight=500,px=size) {
    font(weight,px);g.fillStyle=color;g.fillText(text,p.x,p.y);
  }
  const tick=(lo,hi,delta,fn)=>{
    const n=Math.round((hi-lo)/delta);
    for(let i=0;i<=n;i++) fn(lo+i*delta,i);
  };
  g.save();
  g.setTransform(pw/w,0,0,ph/h,0,0);
  g.textAlign='center';g.textBaseline='middle';g.lineCap='round';g.lineJoin='round';
  const bg=g.createRadialGradient(w*.52,h*.46,0,w*.52,h*.46,Math.hypot(w,h)*.62);
  bg.addColorStop(0,'#12334b');bg.addColorStop(1,'#071a2b');g.fillStyle=bg;g.fillRect(0,0,w,h);

  // The two distant faces provide altitude references without hiding nearer points.
  const frontX=-farX, frontY=farY===y0?y1:y0;
  const wall='rgba(113,176,204,.15)', fine='rgba(114,185,211,.105)', major='rgba(124,203,220,.245)';
  for (const [a,b] of [[[farX,frontY],[farX,farY]], [[farX,farY],[frontX,farY]]]) {
    polygon([P(...a,z0),P(...a,z1),P(...b,z1),P(...b,z0)],'#5895be0b');
    tick(z0,z1,s,z=>stroke(P(...a,z),P(...b,z),wall));
    stroke(P(...a,z0),P(...a,z1),wall);
    stroke(P(...b,z0),P(...b,z1),wall);
  }
  tick(-X,X,s,x=>stroke(P(x,farY,z0),P(x,farY,z1),fine));
  tick(y0,y1,s,y=>stroke(P(farX,y,z0),P(farX,y,z1),fine));
  polygon([P(-X,y0),P(X,y0),P(X,y1),P(-X,y1)],'#368ba51a');
  const subdivide=scale*s>23;
  const spacing=subdivide?s/2:s;
  tick(-X,X,spacing,(x,i)=>stroke(P(x,y0),P(x,y1),subdivide && i%2?fine:major));
  tick(y0,y1,spacing,(y,i)=>stroke(P(-X,y),P(X,y),subdivide && i%2?fine:major));
  const origin=P(0,0);
  stroke(P(-X,0),P(X,0),'#77b8d699',1.2);
  stroke(P(0,y0),P(0,y1),'#81dedbaa',1.2,[5,5]);

  const points=rows.map(r=>({...r,tip:P(r.x,r.y,r.z),base:P(r.x,r.y)}))
    .sort((a,b)=>Number(a.active)-Number(b.active) || a.tip.depth-b.tip.depth);
  const visible=points.filter(p=>inside(p.tip));
  const occupied=[], labels=[];
  function box(center,rx,ry=rx){return {x:center.x,y:center.y,rx,ry};}
  function reserve(b) {
    if(b.x-b.rx<2 || b.x+b.rx>w-2 || b.y-b.ry<2 || b.y+b.ry>h-2) return false;
    if(occupied.some(a=>Math.abs(a.x-b.x)<a.rx+b.rx && Math.abs(a.y-b.y)<a.ry+b.ry)) return false;
    occupied.push(b);return true;
  }
  for(const p of visible) occupied.push(box(p.tip,p.active?12:7));
  occupied.push(box(origin,10));
  // Prioritise selected and nearby targets. Number badges double as separate hit areas
  // when two returns have exactly the same projected position.
  const maxLabels=Math.max(4,Math.floor(w*h/2100));
  for(let i=visible.length-1;i>=0 && labels.length<maxLabels;i--) {
    const p=visible[i], text=String(p.index+1);
    font(700,size);
    const radius=Math.max(small?9.5:10.5,Math.ceil(g.measureText(text).width/2)+4);
    let placed=false;
    for(const dist of [radius+18,radius+31,radius+47,radius+65]) {
      for(const degrees of [-42,-138,0,180,-90,40,140,90]) {
        const theta=degrees*Math.PI/180;
        const at=add(p.tip,dist*Math.cos(theta),dist*Math.sin(theta));
        if(!reserve(box(at,radius+2))) continue;
        labels.push({p,at,radius,text}); placed=true;break;
      }
      if(placed) break;
    }
  }
  function caption(p,text,color='#9cbbcf',weight=500) {
    font(weight,size);
    const rx=g.measureText(text).width/2+3;
    const pos={x:clamp(p.x,rx+4,w-rx-4),y:clamp(p.y,12,h-12)};
    if(!reserve(box(pos,rx,size*.68))) return false;
    print(pos,text,color,weight); return true;
  }

  // Origin symbol and floor arcs are drawn in world space, not a screen-space circle.
  if(inside(origin,12)) {
    for(const radius of [11,17,23]) {
      g.beginPath();
      for(let i=0;i<=22;i++) {
        const a=(i/22-.5)*1.48;
        const p=P(radius*Math.sin(a)/scale,radius*Math.cos(a)/scale);
        if(i)g.lineTo(p.x,p.y);else g.moveTo(p.x,p.y);
      }
      g.strokeStyle='#68ecd4a6';g.lineWidth=1.2;g.stroke();
    }
    disk(origin,5.5,'#0a3146','#82ebdc',1.4);disk(origin,2.2,'#bcfff3');
    const dy=P(0,s).y-origin.y;
    caption(add(origin,0,dy<=0?21:-21),'雷达','#afdfdf',600);
  }
  const center=P(0,(y0+y1)/2);
  function outside(a,b) {
    const l=Math.hypot(b.x-a.x,b.y-a.y)||1;
    const normal={x:(a.y-b.y)/l,y:(b.x-a.x)/l}, m=mid(a,b);
    const sign=(m.x-center.x)*normal.x+(m.y-center.y)*normal.y<0?-1:1;
    return p=>add(p,normal.x*sign*16,normal.y*sign*16);
  }
  const forX=outside(P(-X,frontY),P(X,frontY));
  const forY=outside(P(farX,y0),P(farX,y1));
  const titleColor='#c2d9e9';
  if(inside(P(X,frontY))) caption(forX(P(X,frontY)),'X (m)',titleColor,600);
  if(inside(P(farX,y1))) caption(forY(P(farX,y1)),'Y (m)',titleColor,600);
  if(inside(P(farX,farY,z1))) caption(add(P(farX,farY,z1),0,-14),'Z +'+metre(z1)+' m',titleColor,600);
  const numberEvery=(n)=>Math.max(1,Math.ceil(n/(small?5:7)));
  const nx=numberEvery(2*X/s),ny=numberEvery((y1-y0)/s);
  tick(-X,X,s,(x,i)=>{
    if(i%nx || Math.abs(x)<s*.01 || x>=X-s*.01) return;
    const pt=P(x,frontY); if(inside(pt)) caption(forX(pt),metre(x));
  });
  tick(y0,y1,s,(y,i)=>{
    if(i%ny || Math.abs(y)<s*.01 || y>=y1-s*.01) return;
    const pt=P(farX,y); if(inside(pt)) caption(forY(pt),metre(y));
  });
  for(const {tip,base,color,active} of points) {
    if(Math.abs(tip.y-base.y)<2) continue;
    stroke(base,tip,color+(active?'cf':'91'),active?1.6:1.2,[3,3]);
    g.beginPath();g.ellipse(base.x,base.y,active?7:5,Math.max(1.5,5*Math.abs(Math.sin(el))),0,0,TAU);
    g.fillStyle=color+'29';g.fill();g.lineWidth=1;g.strokeStyle=color+'aa';g.stroke();
  }
  for(const {p,at} of labels) stroke(p.tip,at,p.color+(p.active?'cc':'88'),1.2);
  for(const {tip,color,active} of visible) {
    glow(tip,active?25:16,color);
    if(active) disk(tip,10.5,null,color,1.5);
    disk(tip,active?6:4.6,color,'#eaffffce',1);
    disk(tip,active?2.5:1.6,'#f0fffc');
  }
  for(const {p,at,radius,text} of labels) {
    disk(at,radius,p.active?p.color:'#0a2439',p.color,p.active?1.8:1.1);
    print(at,text,p.active?'#072034':p.color,700);
  }
  g.restore();
  return {
    pick(x,y) {
      if(!valid(x)||!valid(y)||!inside({x,y}))return -1;
      for(const {p,at,radius} of labels) if(Math.hypot(at.x-x,at.y-y)<=radius+2)return p.index;
      let nearest=-1, best=small?15:13;
      for(const p of visible) {
        const d=Math.hypot(p.tip.x-x,p.tip.y-y);
        if(d<=best){nearest=p.index;best=d;}
      }
      return nearest;
    }
  };
}

