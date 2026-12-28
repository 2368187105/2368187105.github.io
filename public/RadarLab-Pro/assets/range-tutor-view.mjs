const jade='#55f0ce',gold='#ffc16b',white='#effaff',muted='#abc6d8';
const tau=2*Math.PI;
function distanceTrack(w){return {left:w<480?61:92,right:w-(w<480?35:57)}}

function can(g,x,y,s,letter){
  g.save();g.translate(x,y);g.scale(s,s);
  function stripe(colors){
    const grad=g.createLinearGradient(-27,0,27,0);
    colors.forEach((c,i)=>grad.addColorStop(i/(colors.length-1),c));return grad;
  }
  function oval(y,rx,ry,color){
    g.fillStyle=color;g.beginPath();g.ellipse(0,y,rx,ry,0,0,tau);g.fill();
  }
  oval(49,37,10,'#03152980');
  g.fillStyle=stripe(['#698fa8','#b5d4df','#fbffff','#b3d1de','#60839c','#3a5d78','#b6d3df']);
  g.beginPath();g.moveTo(-23,-47);g.bezierCurveTo(-23,-39,-27,-41,-27,-33);
  g.lineTo(-27,32);g.lineTo(-23,44);g.bezierCurveTo(-17,54,17,54,23,44);
  g.lineTo(27,32);g.lineTo(27,-33);g.bezierCurveTo(27,-41,23,-39,23,-47);g.closePath();g.fill();
  g.fillStyle=stripe(letter==='A'?['#00766f','#0ebca5','#55dfc1','#0ba79a','#047567','#045657','#17867b']:['#bd5c27','#ff9445','#ffc466','#f69b3b','#b85921','#90431d','#c27940']);
  g.beginPath();g.moveTo(-27,-29);g.bezierCurveTo(-20,-19,20,-19,27,-29);
  g.lineTo(27,26);g.bezierCurveTo(20,36,-20,36,-27,26);g.closePath();g.fill();
  for(const v of [-25,21,36]){
    g.strokeStyle='#ffffff90';g.lineWidth=1.2;g.beginPath();g.moveTo(-26,v);g.bezierCurveTo(-17,v+9,17,v+9,26,v);g.stroke();
  }
  oval(-46,24,7,'#7597b0');oval(-47,24,6.5,'#edfaff');oval(-47,20.5,5.2,'#45647c');oval(-46,20,4.4,'#a5c3d3');
  oval(-46,8,2.7,'#53758b');oval(-47,7,2.3,'#f0fafb');oval(-47,4.5,1.6,'#7794a6');
  g.fillStyle='white';g.shadowColor='#035355';g.shadowBlur=3;g.font='bold 26px system-ui';g.textAlign='center';g.fillText(letter,0,13);g.restore();
}
function board(g,x,y,s){
  g.save();g.translate(x,y);g.scale(s,s);
  g.fillStyle='#041a29aa';g.beginPath();g.ellipse(-35,56,50,13,0,0,tau);g.fill();
  const box=(x,y,w,h,r,c)=>{g.fillStyle=c;g.beginPath();g.roundRect(x,y,w,h,r);g.fill()};
  box(-47,16,24,37,4,'#4c7085');box(-68,44,64,9,4,'#a4c7d2');box(-68,49,64,9,4,'#426377');
  g.transform(1,.23,0,1,0,5);
  box(-79,-56,74,98,8,'#345a73');box(-76,-58,75,98,8,'#adceda');box(-72,-57,73,98,8,'#183e52');
  box(-68,-53,65,90,6,'#0f6e6d');box(-64,-49,57,82,5,'#125469');
  for(let i=0;i<4;i++){
    const cx=-58+i*14;
    g.strokeStyle='#e2a856';g.lineWidth=1;g.beginPath();g.moveTo(cx,-40);g.lineTo(cx,18);g.lineTo(-37,24);g.stroke();
    for(let j=0;j<5;j++){
      box(cx-4,-44+j*12,8,8,1.2,'#c78d3d');box(cx-4,-44+j*12,7,6,1,'#ffd77a');
    }
  }
  box(-48,20,22,11,2,'#0c2437');
  for(let i=0;i<3;i++)box(-45+6*i,23,3,4,1,'#6b9fb1');
  for(const dx of [-65,-6])for(const dy of [-50,34])box(dx-1,dy-1,3,3,1.5,'#f3ffff');
  g.shadowColor=jade;g.shadowBlur=7;box(-19,23,7,4,2,jade);g.restore();
}
function paint(canvas,mode,p,r,seconds){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  const dpi=Math.min(3,window.devicePixelRatio||1);
  const px=Math.round(w*dpi),py=Math.round(h*dpi);
  if(canvas.width!==px||canvas.height!==py){canvas.width=px;canvas.height=py}
  const g=canvas.getContext('2d'),small=w<480;
  g.setTransform(dpi,0,0,dpi,0,0);g.clearRect(0,0,w,h);
  g.lineJoin=g.lineCap='round';
  function line(points,col,width=1,dash=[]){
    g.beginPath();g.setLineDash(dash);g.lineWidth=width;g.strokeStyle=col;
    for(const pt of points)g.lineTo(...pt);
    g.stroke();g.setLineDash([]);
  }
  function dot(x,y,rad,col){g.beginPath();g.arc(x,y,rad,0,tau);g.fillStyle=col;g.fill()}
  function label(t,x,y,col=muted,align='center',sz=12,bold=500){
    g.font=`${bold} ${sz}px system-ui,"Microsoft YaHei",sans-serif`;g.textAlign=align;g.fillStyle=col;g.fillText(t,x,y);
  }
  function pin(x,y,col=jade){
    dot(x,y,6,col+'45');dot(x,y,3.3,col);dot(x,y,1.5,white);
  }
  if(mode==='echo'){
    const {left,right}=distanceTrack(w),x=m=>left+(right-left)*m/9;
    const d=p.distance,target=x(d),cy=h*.5,base=h-26,scale=small?.64:1;
    const time=d*.28,progress=(seconds%(time*2+.85))/time;
    const leg=Math.min(2,progress),back=leg>=1;
    const end=left+(target-left)*(back?2-leg:leg);
    for(let i=0;i<=9;i++){
      line([[x(i),34],[x(i),base]],'#ffffff13',1,[2,5]);
      label(i+' m',x(i),base+18,muted,'center',small?10:12);
    }
    for(let i=0;i<4;i++){
      const y=cy+Math.pow((i+1)/4,1.8)*(base-cy-4);
      line([[0,y],[w,y]],'#93dfee12');
    }
    line([[left,base],[right,base]],'#7896ad');
    for(let i=0;i<=36;i++)line([[x(i/4),base],[x(i/4),base-(i%4?4:8)]],'#9bb9cf');
    const top=cy-14*scale,bt=cy+15*scale;
    const beam=g.createLinearGradient(left,0,target,0);
    beam.addColorStop(0,'#3ce3c030');beam.addColorStop(1,'#3ce3c004');
    g.fillStyle=beam;g.beginPath();g.moveTo(left,top);g.lineTo(target,cy-56*scale);g.lineTo(target,cy+54*scale);g.lineTo(left,bt);g.fill();
    for(let side=0;side<2;side++){
      const y=side?bt:top,c=side?gold:jade,dir=side?-1:1;
      line([[left,y],[target,y]],c+'7d',1.5,[4,5]);
      if(leg>side)line([[side?target:left,y],[leg>=side+1?(side?left:target):end,y]],c,2.1);
      const a=left+(target-left)*(side?.45:.55);
      line([[a-dir*5,y-4],[a,y],[a-dir*5,y+4]],c,1.8);
      if(d>2.2)label(side?'返回':'发出',a,y+(side?22:-12),c,'center',12,650);
      if(Math.floor(leg)===side){
        g.save();g.shadowColor=c;g.shadowBlur=9;
        for(let j=0;j<3;j++){
          const cx=end-j*dir*(small?9:13);
          if(cx<left||cx>target)continue;
          const radius=scale*(25+Math.abs(cx-(side?target:left))*.27);
          g.strokeStyle=c;g.globalAlpha=1-j*.31;g.lineWidth=2.3;
          g.beginPath();g.arc(cx-radius*dir,y,radius,Math.PI*side-.53,Math.PI*side+.53);g.stroke();
        }
        g.restore();pin(end,y,c);
      }
    }
    board(g,left-2,cy,scale);can(g,target,cy,scale,'A');
    label('雷达',left-33*scale,cy+82*scale,white,'center',13,650);
    line([[target,cy+56*scale],[target,base]],gold,1.2,[3,3]);pin(target,base,gold);
    label(`${d.toFixed(1)} m`,target,cy-66*scale,white,'center',15,700);
    label(leg>=2?'收到回波':back?'回到雷达':'飞向罐子',16,21,back?gold:jade,'left',13,650);
    label((leg*r.delaysNs[0]/2).toFixed(2)+' / '+r.delaysNs[0].toFixed(2)+' ns',w-16,21,white,'right',13,600);
    return;
  }

  if(mode==='chirp'){
    // A 100 ns window near mid-sweep. Frequencies are in MHz above the start.
    const l=49,b=h-31,t=34,right=w-18;
    const X=ns=>l+(ns+50)*(right-l)/100;
    const f0=p.bw*500,beat=r.beats[0]/1e6;
    const f=ns=>f0+ns*r.slope/1000;
    const ymin=f0-6,ymax=f0+3;
    const Y=mhz=>b-(mhz-ymin)*(b-t)/(ymax-ymin);
    label('频率增量 (MHz)',10,16,muted,'left',12);
    for(let k=0;k<=6;k++){
      const v=ymin+k*1.5;
      line([[l,Y(v)],[right,Y(v)]],'#9bc5dc28');
      label(+v.toFixed(1),l-6,Y(v)+4,muted,'right',small?10:12);
    }
    for(let ns=-50;ns<=50;ns+=25)line([[X(ns),t],[X(ns),b]],'#9bc5dc28');
    label('19.95',l,b+19,muted,'center',11);label('20.00',X(0),b+19,muted,'center',11);
    label('20.05 μs',w-6,b+19,muted,'right',11);
    g.fillStyle='#9ee9ec13';g.beginPath();g.moveTo(l,Y(f(-50)));g.lineTo(right,Y(f(50)));g.lineTo(right,Y(f(50)-beat));g.lineTo(l,Y(f(-50)-beat));g.fill();
    for(const [c,delay] of [[jade,0],[gold,beat]])line([[l,Y(f(-50)-delay)],[right,Y(f(50)-delay)]],c,2.55);
    const ns=Math.sin(seconds*.94)*24,cx=X(ns),ya=Y(f(ns)),yb=Y(f(ns)-beat);
    line([[cx,t],[cx,b]],'#e2f3ff9c',1,[3,4]);line([[cx,ya],[cx,yb]],white,2.5);
    pin(cx,ya,jade);pin(cx,yb,gold);
    label('同一时刻',cx,t-6,white,'center',12,600);
    label('相差 '+(beat*1000).toFixed(1)+' kHz',w-12,16,white,'right',small?12:14,700);
    return;
  }
  const pair=mode==='pair',l=37,right=w-24,b=h-29;
  let top;
  if(!pair){
    const center=small?51:59,amp=small?17:24;
    label('混频后取样  ·  前 8 μs',13,17,gold,'left',12,600);
    label(p.bin==null?'单路 I 分量':'紫线 · 试用的节奏',w-12,17,p.bin==null?muted:'#e2bdff','right',12);
    line([[l,center],[right,center]],'#a6dbea60');
    const xy=i=>[l+i/51.2*(right-l),center-amp*r.samples[i][0]];
    const points=r.samples.slice(0,52).map((_,i)=>xy(i));
    line(points,gold,1.5);
    if(p.bin!=null){
      const overlay=points.map(([x],i)=>[x,center-amp*Math.cos(tau*i*p.bin/p.nfft)]);
      line(overlay,'#dfb5ff',2.2,[4,4]);
    }
    for(const pt of points)dot(...pt,1.7,gold);
    pin(...xy(Math.floor((seconds*16)%52)),white);
    label('0',l-11,center+4,muted,'right',11);
    top=center+amp+45;
  }else{
    const s=small?.47:.58,dx=small?31:38;
    can(g,dx,38,s,'A');can(g,w-dx,38,s,'B');
    const a=dx+32,bx=w-a;
    line([[a,42],[bx,42]],'#a7c5d988',1.3,[4,4]);
    line([[a,37],[a,47]],jade,2);line([[bx,37],[bx,47]],gold,2);
    label('相隔 '+p.sep+' cm',w/2,32,white,'center',15,700);
    label('1.00 m',a+1,60,jade,'left',12,650);label((1+p.sep/100).toFixed(2)+' m',bx-1,60,gold,'right',12,650);
    top=small?98:113;
  }
  label('距离谱  ·  相对幅度',13,top-15,white,'left',12,600);
  label('距离 (m)',w-12,top-15,muted,'right',12);
  const zoom=pair&&p.sep<=20;
  const low=pair?(zoom?.8:.4):0,high=pair?(zoom?1.3:2):10;
  const X=v=>l+(v-low)/(high-low)*(right-l);
  const Y=a=>b-(b-top-5)*a;
  for(const y of [0,.5,1]){
    line([[l,Y(y)],[right,Y(y)]],'#8eb3cc42');label(y,l-8,Y(y)+4,muted,'right',11);
  }
  const intervals=pair&&!zoom?4:5;
  for(let i=0;i<=intervals;i++){
    const d=low+i/intervals*(high-low);
    line([[X(d),top],[X(d),b]],'#8eb3cc28');label(+d.toFixed(2),X(d),b+18,muted,'center',11);
  }
  const pts=[];
  for(let k=0;k<r.db.length;k++){
    const x=X(k*r.grid);if(x<l-(X(r.grid)-X(0))||x>right+X(r.grid)-X(0))continue;
    pts.push([x,Y(10**(r.db[k]/20))]);
  }
  g.save();g.beginPath();g.rect(l,top,right-l,b-top);g.clip();
  const fill=g.createLinearGradient(0,top,0,b);
  fill.addColorStop(0,'#47e4cd65');fill.addColorStop(1,'#32c9c808');
  g.fillStyle=fill;g.beginPath();g.moveTo(pts[0][0],b);for(const v of pts)g.lineTo(...v);
  g.lineTo(pts.at(-1)[0],b);g.closePath();g.fill();
  line(pts,jade,2.2);
  if(pts.length<90)for(const v of pts)dot(...v,1.9,jade);
  for(const d of r.targets)line([[X(d),top],[X(d),b]],gold,1.4,[4,4]);
  for(const i of r.peaks)pin(X(i*r.grid),Y(10**(r.db[i]/20)),white);
  if(p.bin!=null&&!pair){
    const fx=X(p.bin*r.grid);
    line([[fx,top],[fx,b]],'#dfb5ff',1.6,[2,4]);
    pin(fx,Y(10**(r.db[p.bin]/20)),'#dfb5ff');
  }
  g.restore();
  if(!pair){
    const x=X(r.best*r.grid),rightSide=x<w*.65;
    label((r.best*r.grid).toFixed(2)+' m',x+(rightSide?10:-10),top+14,white,rightSide?'left':'right',13,650);
  }
}
export {distanceTrack};

function createInstrument(canvas){
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  let mode,p,r,t=0,frame,previous,active=!reduced.matches,visible=false;
  function render(){if(r)paint(canvas,mode,p,r,t)}
  function tick(ms){
    if(previous)t+=(ms-previous)/1000;
    previous=ms;render();frame=requestAnimationFrame(tick);
  }
  function sync(){
    cancelAnimationFrame(frame);previous=0;render();
    if(visible&&active&&mode!=='pair'&&!document.hidden)frame=requestAnimationFrame(tick);
  }
  new ResizeObserver(render).observe(canvas);
  new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;sync()}).observe(canvas);
  document.addEventListener('visibilitychange',sync);
  return {
    update(next,config,result){
      if(mode!==next||mode==='echo'&&p?.distance!==config.distance)t=0;
      mode=next;p=config;r=result;
      if(mode==='echo'&&!active)t=p.distance*.56;
      sync();
    },
    toggle(){active=!active;sync();return active},
    playing(){return active}
  };
}

export {createInstrument};
