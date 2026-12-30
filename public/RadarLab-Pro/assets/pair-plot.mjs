// A and B share both the spatial transform and the occupancy colour scale.
// The comparison result is immutable. Pointer moves only redraw the cursor.
const layers = new WeakMap();
const palette = (low,high) => Array.from({length:256},(_,k) => {
  const rgb=low.map((v,i)=>Math.round(v+(high[i]-v)*Math.sqrt(k/255)));
  return 'rgb('+rgb.join(',')+')';
});
const cyan=palette([16,72,95],[82,255,228]);
const amber=palette([120,59,37],[255,177,83]);
const quiet=palette([35,58,79],[79,106,130]);
const changed=(c,t)=>c.delta!==0 && Math.abs(c.delta)>=t;
const noop=()=>null;

// Work in grid units until drawing metre ticks. Avoid allocating a dense
// rectangle for long-range outliers, or expanding a large array as arguments.
function bounds(cells,focus,threshold){
  let x0=focus?Infinity:0,x1=-x0,y0=x0,y1=x1;
  for(const c of cells){
    if(focus&&!changed(c,threshold))continue;
    x0=Math.min(x0,c.i);x1=Math.max(x1,c.i+1);
    y0=Math.min(y0,c.j);y1=Math.max(y1,c.j+1);
  }
  if(!Number.isFinite(x0))return bounds(cells,false,threshold);
  return {x0,x1,y0,y1};
}

function tickInterval(target){
  const scale=10**Math.floor(Math.log10(target));
  return [1,2,5,10].find(n=>n*scale>=target)*scale;
}
function tickLabel(n){return String(+n.toFixed(3))}

function build(layer,cells,mode,plane,step,minDelta,focus,w,h){
  const g=layer.getContext('2d');
  g.setTransform(layer.width/w,0,0,layer.height/h,0,0);
  const small=w<450, font=small?10.5:12;
  g.font='500 '+font+'px "Segoe UI", "Microsoft YaHei", sans-serif';
  g.textBaseline='middle';
  const {x0,x1,y0,y1}=bounds(cells,focus,minDelta);
  const largest=Math.max(Math.abs(x0),Math.abs(x1),Math.abs(y0),Math.abs(y1))*step;
  const left=Math.max(small?34:42,Math.ceil(g.measureText(tickLabel(-largest)).width)+10);
  const right=w-(small?12:20),top=27,bottom=h-43;
  const cx=(left+right)/2,cy=(top+bottom)/2, midX=(x0+x1)/2,midY=(y0+y1)/2;
  const pw=right-left,ph=bottom-top;
  const size=Math.min((pw-14)/Math.max(5,(x1-x0)*1.10),(ph-14)/Math.max(5,(y1-y0)*1.10));
  const px=i=>cx+(i-midX)*size, py=j=>cy-(j-midY)*size;
  const interval=tickInterval(Math.max(step,(small?39:52)*step/size));
  const dot=value=>Math.round(value)+0.5;
  const bg=g.createLinearGradient(0,0,0,h);
  bg.addColorStop(0,'#0e273c');bg.addColorStop(1,'#081b2e');
  g.fillStyle=bg;g.fillRect(0,0,w,h);
  g.fillStyle='#cbe5f2';g.textAlign='left';
  g.fillText(plane[1].toUpperCase()+' (m)',left,14);
  g.textAlign='center';g.fillText(plane[0].toUpperCase()+' (m)',cx,h-11);
  g.lineWidth=1;
  function grid(horizontal){
    const mid=horizontal?midY:midX, span=(horizontal?ph:pw)/size;
    const start=Math.ceil((mid-span/2)*step/interval);
    const end=Math.floor((mid+span/2)*step/interval);
    let lastRight=-Infinity;
    for(let k=start;k<=end;k++){
      const val=k*interval,label=tickLabel(val);
      const pos=dot((horizontal?py:px)(val/step));
      g.beginPath();g.strokeStyle=k?'#223f56':'#4c748b';
      if(horizontal){g.moveTo(left,pos);g.lineTo(right,pos)}
      else{g.moveTo(pos,top);g.lineTo(pos,bottom)}
      g.stroke();
      g.fillStyle=k?'#99b7ca':'#dbedf4';
      if(horizontal){
        g.textAlign='right';g.fillText(label,left-7,pos);
      }else{
        const half=g.measureText(label).width/2;
        if(pos-half<lastRight+6||pos+half>w-3)continue;
        lastRight=pos+half;g.textAlign='center';g.fillText(label,pos,bottom+13);
      }
    }
  }
  grid(true);grid(false);
  g.save();g.beginPath();g.rect(left,top,pw,ph);g.clip();
  const ox=px(0),oy=py(0);
  g.strokeStyle='#95b8ce';g.beginPath();g.arc(ox,oy,3,0,Math.PI*2);g.stroke();

  // If many bins fall on the same screen pixel, draw the strongest of
  // them, and make the hit target refer to that same underlying bin.
  const tiny=size<2,side=tiny?2:size-Math.min(1.4,size*.09);
  const bucket=Math.max(16,size),stride=Math.ceil(w/bucket)+4;
  const hits=new Map(), pixels=tiny?new Map():null;
  function paint(c,x,y){
    let value=c[mode],colors=cyan;
    if(mode==='delta'){
      colors=value<0?amber:cyan;
      if(!changed(c,minDelta)){
        colors=quiet;value=Math.max(c.a,c.b);
      }
    }
    g.fillStyle=colors[Math.round(255*Math.min(1,Math.abs(value)))];
    g.fillRect(x-side/2,y-side/2,side,side);
    const key=Math.floor(x/bucket)+stride*Math.floor(y/bucket);
    let list=hits.get(key);
    if(!list)hits.set(key,list=[]);
    list.push(c);
  }
  for(const c of cells){
    if(mode!=='delta'&&!c[mode])continue;
    const x=px(c.i+.5),y=py(c.j+.5);
    if(x+side/2<left||x-side/2>right||y+side/2<top||y-side/2>bottom)continue;
    if(tiny){
      const key=Math.floor(x/2)+(Math.ceil(w/2)+1)*Math.floor(y/2);
      const prev=pixels.get(key);
      if(!prev||Math.abs(c[mode])>Math.abs(prev[mode]))pixels.set(key,c);
    }else paint(c,x,y);
  }
  if(tiny)for(const c of pixels.values())paint(c,px(c.i+.5),py(c.j+.5));
  g.restore();g.strokeStyle='#35556e';g.strokeRect(dot(left),dot(top),pw,ph);
  function hit(x,y){
    if(x<left||x>right||y<top||y>bottom)return null;
    const key=Math.floor(x/bucket)+stride*Math.floor(y/bucket);
    let best=null,d2=Infinity;
    for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
      const list=hits.get(key+dx+dy*stride);
      if(!list)continue;
      for(const c of list){
        const vx=x-px(c.i+.5),vy=y-py(c.j+.5),dist=vx*vx+vy*vy;
        if(dist<d2&&(dist<=12**2||Math.max(Math.abs(vx),Math.abs(vy))<=size/2)){
          best=c;d2=dist;
        }
      }
    }
    return best;
  }
  function highlight(ctx,c){
    const x=px(c.i+.5),y=py(c.j+.5),d=Math.max(12,side+3);
    if(x<left||x>right||y<top||y>bottom)return;
    ctx.save();
    ctx.lineWidth=4;ctx.strokeStyle='#051728';
    ctx.strokeRect(x-d/2,y-d/2,d,d);
    ctx.lineWidth=2;ctx.strokeStyle='#fff';
    ctx.strokeRect(x-d/2,y-d/2,d,d);
    ctx.restore();
  }
  return {layer,hit,highlight};
}

export function drawPair(canvas,result,{mode='delta',plane='xy',step=0.2,minDelta=0.15,selected=null,focus=false}={}){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(w<120||h<100||!Number.isFinite(step)||step<=0)return noop;
  const scale=Math.min(2,globalThis.devicePixelRatio||1);
  const width=Math.round(w*scale),height=Math.round(h*scale);
  if(canvas.width!==width)canvas.width=width;
  if(canvas.height!==height)canvas.height=height;
  const key=[mode,plane,step,minDelta,focus,w,h,width,height].join('/');
  let view=layers.get(canvas);
  if(!view||view.cells!==result.cells||key!==view.key){
    const layer=canvas.ownerDocument.createElement('canvas');
    layer.width=width;layer.height=height;
    view={...build(layer,result.cells,mode,plane,step,minDelta,focus,w,h),key,cells:result.cells};
    layers.set(canvas,view);
  }
  const g=canvas.getContext('2d');
  g.setTransform(1,0,0,1,0,0);g.drawImage(view.layer,0,0);
  g.setTransform(width/w,0,0,height/h,0,0);
  if(selected)view.highlight(g,selected);
  return (clientX,clientY)=>{
    const r=canvas.getBoundingClientRect();
    if(!r.width||!r.height)return null;
    return view.hit((clientX-r.left)*w/r.width,(clientY-r.top)*h/r.height);
  };
}
