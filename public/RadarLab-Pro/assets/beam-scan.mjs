// Bartlett scan of the complex samples at one Range-Doppler bin.
// RX0,1 are the lower row, RX2,3 the upper row of a calibrated λ/2 array.
// With +Y forward the steering vector is [1, exp(jπu), exp(jπv), exp(jπ(u+v))],
// u = cos(el) sin(az), v = sin(el). Constant gain cancels in the relative power.
const RAD=Math.PI/180, STEP=.2, N=901;
const HALF_DB=10*Math.log10(.5);
export function scanBeam(d,hit){
  const {i,j,el}=hit??{};
  if(d?.count!==4||d.spectra?.length!==4||!Number.isFinite(el)||Math.abs(el)>=90||
     !Number.isInteger(i)||!Number.isInteger(j)||i<0||i>=d.rows||j<0||j>=d.cols)return null;
  const k=2*(i*d.cols+j);
  const v=d.spectra.map(row=>[row[k],row[k+1]]);
  if(!v.every(([re,im])=>Number.isFinite(re)&&Number.isFinite(im)&&(re||im)))return null;
  // Steer the two vertical pairs once, then coherently add the right column
  // to the left column for each candidate azimuth. Use conjugate phases.
  const phase=Math.PI*Math.sin(el*RAD),c=Math.cos(phase),s=Math.sin(phase);
  function column(rx){
    const [a,b]=v[rx],[x,y]=v[rx+2];
    return [a+x*c+y*s,b+y*c-x*s];
  }
  const [a,b]=column(0),[x,y]=column(1),scale=Math.PI*Math.cos(el*RAD);
  const power=new Float64Array(N),angle=t=>(t-450)*STEP;
  let best=0,minimum=Infinity;
  for(let t=0;t<N;t++){
    const u=scale*Math.sin(angle(t)*RAD),co=Math.cos(u),si=Math.sin(u);
    power[t]=(a+x*co+y*si)**2+(b+y*co-x*si)**2;
    if(power[t]>power[best])best=t;
    minimum=Math.min(minimum,power[t]);
  }
  const max=power[best];
  if(!Number.isFinite(max)||!(max>0)||max-minimum<=1e-12*max)return null;
  // Only count the contiguous half-power lobe containing the peak. A clipped
  // edge is not a measured crossing, so its width must remain unavailable.
  const half=max/2;
  function crossing(step){
    for(let t=best+step;t>=0&&t<N;t+=step){
      if(power[t]<=half){
        const p=power[t-step],q=power[t];
        return angle(t-step+step*(p-half)/(p-q));
      }
    }
    return null;
  }
  const left=crossing(-1),right=crossing(1);
  const db=power.map(p=>10*Math.log10(Math.max(1e-30,p/max)));
  return {db,peak:angle(best),left,right,width:left!=null&&right!=null?right-left:null};
}

const degrees=x=>x.toFixed(1).replace('-','−')+'°';
export function drawBeam(canvas,d,hit){
  const scan=scanBeam(d,hit);
  const note=scan?'固定俯仰 '+degrees(hit.el)+'，'+(scan.width===null?
    '半功率范围延伸至扫描边界。':'半功率波束宽约 '+Math.round(scan.width)+'°。')+
    '2 × 2 阵列的相邻目标可能合并。':'此检测格没有可用的四通道方位谱。';
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return note;
  const ratio=canvas.ownerDocument?.defaultView?.devicePixelRatio||globalThis.devicePixelRatio||1;
  const pw=Math.round(w*ratio),ph=Math.round(h*ratio);
  if(canvas.width!==pw)canvas.width=pw;
  if(canvas.height!==ph)canvas.height=ph;
  const g=canvas.getContext('2d');
  if(!g)return note;
  g.setTransform(pw/w,0,0,ph/h,0,0);
  const mint='#55e6cc',amber='#ffb462',pale='#b6ccdd',grid='#acc8d42b';
  const font=w<440?11:12, left=37,right=w-18,top=33,bottom=h-23;
  const X=az=>left+(az+90)*(right-left)/180;
  const Y=db=>top+(bottom-top)*Math.min(1,-db/15);
  function label(text,x,y,align='center',color=pale,bold=false){
    g.textBaseline='middle';g.textAlign=align;g.fillStyle=color;
    g.font=(bold?600:500)+' '+font+'px "Segoe UI","Microsoft YaHei",sans-serif';
    g.fillText(text,x,y);
  }
  function line(x,y,x2,y2,color,dash=[]){
    g.beginPath();g.moveTo(x,y);g.lineTo(x2,y2);g.strokeStyle=color;
    g.lineWidth=1;g.setLineDash(dash);g.stroke();
  }
  g.fillStyle='#0a2135';g.fillRect(0,0,w,h);
  if(!scan)return note;
  label('Bartlett 方位谱 · '+(w<320?'':'相对功率 ')+'dB',11,15,'left','#eaf6ff',true);
  label('峰值 '+degrees(scan.peak),w-11,15,'right',amber,true);
  const step=w<320?45:30;
  for(let az=-90;az<=90;az+=step){
    const x=X(az);
    line(x,top,x,bottom,grid);
    label(String(az).replace('-','−')+'°',x,bottom+12);
  }
  for(let db=0;db>=-15;db-=3){
    const y=Y(db);
    if(db!==-3)line(left,y,right,y,grid);
    label(db===-15?'≤−15':String(db).replace('-','−'),left-6,y,'right',db===-3?amber:pale);
  }
  const l=X(scan.left??-90),r=X(scan.right??90),half=Y(HALF_DB);
  g.fillStyle='#55e6cc1c';g.fillRect(l,top,r-l,half-top);
  line(left,half,right,half,'#ffb462a8',[4,3]);
  line(X(scan.peak),top,X(scan.peak),bottom,'#ffb46298',[3,4]);
  g.beginPath();g.lineWidth=2;g.lineJoin='round';g.strokeStyle=mint;g.setLineDash([]);
  scan.db.forEach((db,t)=>{
    const x=X((t-450)*STEP),y=Y(db);
    if(t)g.lineTo(x,y);else g.moveTo(x,y);
  });
  g.stroke();
  g.fillStyle=amber;g.beginPath();g.arc(X(scan.peak),top,3.6,0,2*Math.PI);g.fill();
  return note;
}
