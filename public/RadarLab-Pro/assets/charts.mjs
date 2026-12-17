const $ = id=>document.getElementById(id);
export function drawOn(root,title,w,h) {
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg');
  svg.setAttribute('role','img');
  svg.setAttribute('viewBox',[0,0,w,h].join(' '));
  svg.setAttribute('aria-label',title);
  root.replaceChildren(svg);
  const add=(tag,attrs,text)=>{
    const item=document.createElementNS(ns,tag);
    for(const [key,value] of Object.entries(attrs)) item.setAttribute(key,String(value));
    if(text!==undefined) item.textContent=text;
    svg.append(item);
  };
  const line=(x1,y1,x2,y2,stroke='#d8e2e4')=>add('line',{x1,y1,x2,y2,stroke});
  const label=(x,y,text,anchor='middle')=>add('text',{x,y,'text-anchor':anchor},text);
  return {add,line,label};
}

export function plotPower(values, thresholds) {
  const width = matchMedia('(max-width: 600px)').matches ? 354 : 690;
  const {add,line,label} = drawOn($('hubCfarChart'),'距离单元功率和红色自适应门限。橙色为待测单元，绿色为参考单元。',width,264);
  const hi = Math.ceil(Math.max(...values,...thresholds)/5)*5;
  const dx=(width-54)/65, x=i=>36+(i+.5)*dx, y=v=>211-168*v/hi;
  label(6,19,'相对功率','start');
  for(const v of [0,hi/2,hi]){line(36,y(v),width-14,y(v)); label(30,y(v)+4,v,'end');}
  values.forEach((v,i)=>{
    const d=Math.abs(i-32);
    const fill=d===0?'#ce6b17':d<=2?'#858f9a':d<=10?'#098678':'#6086b4';
    add('rect',{x:x(i)-dx*.38,y:y(v),width:dx*.76,height:211-y(v),fill});
  });
  const points=thresholds.flatMap((t,i)=>t===null ? [] : [x(i)+','+y(t)]);
  add('polyline',{points:points.join(' '),fill:'none',stroke:'#b42318','stroke-width':2});
  for(const k of [0,16,32,48,64])label(x(k),230,k);
  label(width/2,254,'距离单元编号');
  label(x(32),19,'CUT');
  line(x(32),24,x(32),y(values[32])-3,'#ce6b17');
}

export function spectrumPlot(root,r,doppler=false) {
  const width=matchMedia('(max-width: 600px)').matches?354:690;
  const title=doppler?'径向速度 / (m/s)':'距离 / m';
  const {add,label,line}=drawOn(root,'归一化幅度与'+title,width,254);
  const lo=doppler?-r.max:0, max=Math.max(...r.bins);
  const dx=(width-66)/r.bins.length,x=i=>39+i*dx, y=v=>199-162*v/max;
  label(6,18,'归一化幅度','start');
  for(const v of [0,.5,1]){line(39,y(v*max),width-27,y(v*max));label(32,y(v*max)+4,v,'end');}
  for(let k=0;k<=4;k++){
    const i=k*r.bins.length/4;
    label(x(i),218,(lo+i*r.resolution).toFixed(1));
    if(doppler && k===2)line(x(i),34,x(i),200,'#7893ad');
  }
  label(width/2,243,title);
  add('polyline',{points:r.bins.map((v,i)=>x(i)+','+y(v)).join(' '),fill:'none',stroke:'#296ba0','stroke-width':2});
  add('circle',{cx:x(r.peak),cy:y(r.bins[r.peak]),r:4,fill:'#c2651b'});
  label(Math.max(143,Math.min(width-55,x(r.peak))),18,r.estimate.toFixed(2)+(doppler?' m/s':' m'));
}
