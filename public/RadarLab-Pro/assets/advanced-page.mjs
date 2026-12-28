import {demoAngles,parseAngles,angleSpectra} from './advanced-angle.mjs';
import {demoScans,cloudScans,icp2d,slam2d} from './advanced-map.mjs';
import {demoVital,parseVital,analyzeVital} from './advanced-vital.mjs';
import {cloudData} from './bench-data.mjs?v=6';
import {acceptRadarFile} from './import-bridge.mjs';


const lessons={
  angle:{
    tag:'01  /  ANGLE FFT  ·  CAPON  ·  MUSIC',title:'两个人并排站，为什么只看见一个峰？',
    lead:'同一排天线收到回声有先后。雷达试着按不同方向把回声对齐，叠得越响，图上的峰就越高。两个人靠得太近，两个宽峰就挤成了一个。',
    plot:'不同方向的响应',next:['#icp','下一步 · 拼两帧点云'],
    format:'同一距离格，每行一次同步采样。CSV 列名 I0,Q0,I1,Q1,…，按天线顺序排列。支持 2–32 根天线，最多 4096 行。',
    notes:[
      ['普通测角怎么听？','像一排麦克风听两人说话。Bartlett 逐个方向对齐再相加。角度 FFT 一次算出许多方向，在这里两条曲线重合。天线多了，整排更长，就更容易分开相邻方向。'],
      ['Capon 怎么排除干扰？','先保证能听清正在试的方向，再根据多次采样，调整每根天线的权重，尽量压低别处的响声。如果调整后仍然很响，那里可能真有目标。'],
      ['MUSIC 为什么更尖？','多次采样里，几根天线总有一起变化的规律。先估计有几个独立信号，提取剩下的噪声模式。一个方向越不像这些噪声，谱峰就越尖。试着把信源数填错。']
    ],
    math:`<p>假设远场、窄带、已校准的均匀线阵，阵元间距 λ/2。0° 在正前方。第 m 个阵元的响应 aₘ = exp(jπm sin θ)。用多次快拍 x 算 R = Σxxᴴ/N。Bartlett 取 aᴴRa，FFT 沿阵元维计算后对功率取平均。</p>
    <p>Capon 取 1/(aᴴRδ⁻¹a)，Rδ = R + δ·tr(R)I/M。加载能缓解求逆不稳定。MUSIC 取 1/‖Eₙᴴa‖²，Eₙ 由最小的 M−K 个特征值对应的向量组成。K 是你假设的独立信源数。完全相干的两路信号可能只呈现一个独立变化。</p>
    <p>各曲线单独归一化。显示 −40 dB 以上，列出 −10 dB 以上最多 K 个内部局部峰。角度读数的小数位只表示采样网格的细度。<a href="https://www.mathworks.com/help/phased/ug/music-super-resolution-doa-estimation.html">MathWorks · MUSIC 测角 ↗</a></p>`
  },
  icp:{
    tag:'02  /  ICP',title:'雷达挪了一步，怎么把两张图对齐？',
    lead:'想象把同一间屋子描在两张透明纸上。固定第一张，把第二张平移、旋转，让相邻的墙角尽量重合。每对齐一点，再找一次对应点，这就是 ICP。',
    plot:'两帧点云俯视图',next:['#slam','下一步 · 拼出整条路线'],
    format:'移动雷达的连续局部点云，单位为米。CSV 用 frame,x,y,z，也可读 JSON 或 ASCII PCD。至少两帧，每帧最多 1024 点。只对齐水平面。',
    notes:[
      ['先认出同一处','一帧就是雷达扫一次留下的一组点。第一帧的点找第二帧中最近的点，对方也选它，才有机会配成一对。离得太远就不配。'],
      ['只移动整张纸','根据这些点对算出一个转角和一段平移。所有点一起动，不能为了看起来更准，把一面墙单独拉长。拖动迭代滑块看它怎样逐步重合。'],
      ['小误差也会认错','走廊上两扇相似的门可能正好对齐。要同时看配对数、重叠程度和残差。固定雷达前走过一个人，通常没有足够的静态结构供它对齐。']
    ],
    math:`<p>固定点 p，待移动点 q。保留距离门限内的双向最近邻并剔除部分离群点，最小化 Σ‖p−(Rq+t)‖²。R 是二维旋转，t 是平移。每次更新后再匹配，最多 30 次。起始变换为零。</p>
    <p>RMSE 是本轮配对距离平方均值的平方根，各轮的点对可能不同。重叠估计为配对数的两倍除以两帧点数之和。至少 6 对且重叠估计达到 35% 后，还要检查几何分布、残差和收敛。<a href="https://www.open3d.org/docs/latest/tutorial/pipelines/icp_registration.html">Open3D · ICP 配准 ↗</a></p>`
  },
  slam:{
    tag:'03  /  2D SLAM',title:'走了一圈，为什么没回到起点？',
    lead:'每走一步都量错一点，绕完一圈，地图上的门就可能有两扇。再次认出同一个门口，就多了一条线索，可以把一路积累的偏差分摊回去。这叫回环。',
    plot:'地图与雷达路线',next:['#vital','下一步 · 看毫米级微动'],
    format:'移动雷达的连续局部扫描，CSV 用 frame,x,y,z，单位为米。也可读 JSON 或 ASCII PCD。2–160 帧，每帧最多 256 点，需有重叠的静止物体。',
    notes:[
      ['边走边画','先把第一帧放在原点。用 ICP 算出雷达每一步移动了多少，把下一帧放进同一张地图。这样就能同时估计自己在哪里、周围有什么。'],
      ['再认一次门口','先找相隔一段时间、估计位置却很近的两帧。再用周围点的几何分布核对。认得上才牵一条线，把这两处的相对位置也纳入计算。'],
      ['回到起点是线索','示例走了一圈，首尾间距越小，路线越接近闭合。换成一条真正的直路，终点当然不该拉回起点。要评价沿途精度还得有独立的参考轨迹。']
    ],
    math:`<p>平面位姿包含 x、y 和偏航角。用相邻帧约束和通过复核的回环约束组成位姿图，固定第一帧，联合调整其余位姿，让各边预测的相对变换尽量接近测量值。地图按 8 cm 网格合并，格子大小不代表定位精度。</p>
    <p>只使用水平点坐标，未融合 IMU 或轮速计。重复场景可能误回环，前面累积的偏差过大也可能错失回环。<a href="https://ceres-solver.readthedocs.io/latest/nnls_tutorial.html#pose-graph-2d">Ceres · 二维位姿图 ↗</a></p>`
  },
  vital:{
    tag:'04  /  PHASE  ·  FFT',title:'胸口只动几毫米，雷达怎么知道？',
    lead:'把回波的相位想成一根转动的指针。胸口一起一伏，电波走的路变长又变短，指针也跟着来回摆。数一数它每秒重复几次，就能找出节律。',
    plot:'胸前微动与频谱',next:['../#bench/cloud?lab=track','下一步 · 跟踪移动目标 ↗'],
    format:'固定距离格，CSV 列名 time_s,I,Q 或 time_s,phase_rad 或 time_s,displacement_mm。等间隔采样 8–100 Hz，时长 24–180 秒。仅供教学，不能用于诊断。',
    notes:[
      ['选定一个位置','先用距离谱找到胸口所在的一小段距离，再连续记录这一格的回波。图上方是去掉缓慢漂移后，朝向雷达的相对位移变化。'],
      ['把节奏分开','下图横轴是每秒重复的次数。慢起伏往往更强，快起伏容易被盖住。例如 0.25 Hz 代表四秒一次，换成一分钟就是 15 次。'],
      ['有峰也要存疑','呼吸波形并非完美正弦，在它的整数倍频率也可能冒出峰。试试每分钟 18 和 72 次，快峰恰好是慢峰的四倍，单靠这张谱难以判断来源。']
    ],
    math:`<p>相位差取主值后逐次累加，Δx = λΔφ/(4π)。往返路径是位移的两倍。两次采样间移动超过四分之一波长时可能解错圈数。直接输入位移时跳过相位换算。</p>
    <p>去线性趋势、加 Hann 窗、补零做 FFT。示例在 0.1–0.5 Hz 和 0.8–2 Hz 内寻找局部峰，检查峰与背景的对比、体动和倍频冲突。频带和阈值是演示设定。混合目标、掉点和体动仍可能产生假峰。<a href="https://e2e.ti.com/cfs-file/__key/communityserver-discussions-components-files/1023/vitalSignsLab_5F00_xwr1443_5F00_DevelopersGuide.pdf">TI · 雷达微动开发指南（PDF）↗</a></p>`
  }
};

const $=id=>document.getElementById(id);
const mint='#49e1cb',gold='#ffc267',blue='#8bbcff',white='#effbff',muted='#9fb9d1';
const fixed=(v,k=1)=>Number.isFinite(v)?v.toFixed(k):'—';
const defaults={
  angle:{sensors:8,gap:12,snr:15,coherent:false,sources:2,loading:.01},
  icp:{pair:1,gate:.75},
  slam:{loop:true,gate:.75},
  vital:{breath:16,heart:73,motion:false,fc:60}
};
const options=structuredClone(defaults),imports={},demo=demoScans().scans;
let mode,params,local,topic,serial=0,redraw=null,download=null;
function message(s=''){
  $('error').hidden=!s;$('error').textContent=s;
}
function range(id,name,min,max,step,value,unit='',label=value+unit){
  return `<label class="field"><span class="row">${name}<output id="o-${id}">${label}</output></span><input aria-label="${name}" type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${value}" data-unit="${unit}"></label>`;
}
function check(id,name){
  return `<label class="field"><input type="checkbox" id="${id}" ${params[id]?'checked':''}>${name}</label>`;
}
function controls(){
  const slide=(id,name,min,max,step,unit)=>range(id,name,min,max,step,params[id],unit);
  const gate=slide('gate','最远匹配距离',.05,2,.05,' m');
  if(mode==='angle'){
    const m=local?local.rows[0].length/2:params.sensors;
    params.sources=Math.min(params.sources,m-1);
    return (local?'':slide('gap','两人夹角',2,48,2,'°')+slide('sensors','天线数量',4,24,1,' 根')+
      slide('snr','信噪比',-10,30,1,' dB')+check('coherent','两路信号完全同步（相干）'))+
      slide('sources','假设的信源数',1,m-1,1,' 个')+slide('loading','Capon 对角加载',0,.2,.005,'')+
      '<small>信源数是给 MUSIC 的提示，也限制各方法列出的峰数。对角加载给计算留一点余量，太大会损失分辨力。</small>';
  }
  if(mode==='icp'){
    const n=(local?.scans||demo).length;
    return range('pair','相邻帧序号',1,n-1,1,params.pair,'',params.pair+' → '+(params.pair+1))+gate+
      '<small>先选哪两帧，再决定多远还能算一对。试着缩小距离，观察能互相认出的点还有几对。</small>';
  }
  if(mode==='slam')return check('loop','尝试回环并优化路线')+gate+
    '<small>示例有 41 帧。把门限缩到 0.2 m，即使两头很近，周围的点也可能配不上。看回环数会怎么变。</small>';
  return (local?'':slide('breath','模拟呼吸',8,28,1,' 次/分')+slide('heart','模拟心跳',50,115,1,' 次/分')+check('motion','中途挪动身体'))+
    (local?.raw.mm?'':slide('fc','雷达载频',20,120,1,' GHz'))+
    '<small>试试呼吸 18、心跳 72，看快峰为什么不再报数。实际导入时请核对载频。仅供信号处理教学。</small>';
}
function updateControls(){
  $('fields').innerHTML=controls();
  $('source').textContent=local?local.name:'仿真示例';
}
function render(){
  const fileKey=mode==='icp'||mode==='slam'?'map':mode;
  local=imports[fileKey];params=options[mode];topic=lessons[mode];
  document.title=topic.title+' · RadarLab Pro';
  for(const a of document.querySelectorAll('nav a')){
    if(a.hash==='#'+mode)a.setAttribute('aria-current','page');
    else a.removeAttribute('aria-current');
  }
  $('lead').textContent=topic.lead;$('question').textContent=topic.title;
  $('kicker').textContent=topic.tag;$('chartTitle').textContent=topic.plot;
  $('next').href=topic.next[0];$('next').textContent=topic.next[1];
  $('notes').innerHTML=topic.notes.map(([h,p],i)=>`<article><h3><span>0${i+1}</span>${h}</h3><p>${p}</p></article>`).join('');
  $('math').innerHTML=topic.math;$('deep').open=false;
  $('format').textContent=topic.format;
  $('file').accept=fileKey==='map'?'.csv,.txt,.tsv,.json,.pcd':'.csv,.txt,.tsv';
  updateControls();compute();
}
function stats(values,conclusion,warn=false){
  $('metrics').innerHTML=values.map(([label,value])=>`<div><small>${label}</small><b>${value}</b></div>`).join('');
  $('result').textContent=conclusion;$('result').className=warn?'warn':'';
  $('plot').setAttribute('aria-label',topic.plot+'。'+values.map(p=>p.join(' ')).join('，'));
}
function graph(keys,paint){
  $('legend').innerHTML=keys.map(([col,label])=>`<span><i style="background:${col}"></i>${label}</span>`).join('');
  const canvas=$('plot');
  redraw=()=>{
    const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(3,window.devicePixelRatio||1);
    if(!w||!h)return;
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    const g=canvas.getContext('2d');g.scale(dpr,dpr);g.lineJoin=g.lineCap='round';
    g.font='12px system-ui, sans-serif';
    function line(points,color,width=1,dashes=[]){
      g.strokeStyle=color;g.lineWidth=width;g.setLineDash(dashes);g.beginPath();
      for(const [x,y] of points)g.lineTo(x,y);
      g.stroke();g.setLineDash([]);
    }
    function dot(x,y,color,r){
      g.fillStyle=color;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();
    }
    function label(str,x,y,align='left',color=muted){
      g.textAlign=align;g.fillStyle=color;g.fillText(str,x,y);
    }
    function grid(x0,x1,y0,y1,caption,top=0,height=h,nx=w<430?4:6,ny=4){
      const left=44,right=w-20,u=top+29,v=top+height-28;
      const X=x=>left+(x-x0)*(right-left)/(x1-x0),Y=y=>v-(y-y0)*(v-u)/(y1-y0);
      label(caption,9,top+17,'left',white);
      const fmt=(v,step)=>Math.abs(v)<step*.0001?'0':String(+v.toFixed(step<.1?3:step<1?2:1));
      for(let i=0;i<=nx;i++){
        const x=x0+(x1-x0)*i/nx;
        line([[X(x),u],[X(x),v]],'#223f56');label(fmt(x,(x1-x0)/nx),X(x),v+18,'center');
      }
      for(let i=0;i<=ny;i++){
        const y=y0+(y1-y0)*i/ny;
        line([[left,Y(y)],[right,Y(y)]],Math.abs(y)<1e-9?'#45647a':'#223f56');
        label(fmt(y,(y1-y0)/ny),left-7,Y(y)+4,'right');
      }
      function curve(xs,ys,c,width=2){
        if(!ys)return;
        g.save();g.beginPath();g.rect(left,u-2,right-left,v-u+2);g.clip();
        line(Array.from(xs,(x,i)=>[X(x),Y(ys[i])]),c,width);
        g.restore();
      }
      return {X,Y,u,v,left,right,curve};
    }
    paint({g,w,h,line,dot,label,grid});
  };
  redraw();
}
new ResizeObserver(()=>redraw?.()).observe($('plot'));

function angle(){
  const {sensors,gap,snr,coherent,sources,loading}=params;
  const truth=[-gap/2,gap/2];
  const r=angleSpectra(local?.rows||demoAngles({sensors,angles:truth,snr,coherent}),{sources,loading});
  const peak=k=>!r[k]?'不可用':r.peaks[k].map(x=>fixed(x)+'°').join(' / ')||'无显著峰';
  const keys=[[gold,'FFT / Bartlett'],[blue,'Capon'],[mint,'MUSIC']];
  if(!local)keys.push([white,'虚线 · 设定方向']);
  graph(keys,({w,line,grid})=>{
    const {X,u,v,curve}=grid(-90,90,-40,0,'相对响应 (dB)   /   方位角 (°)',0,undefined,w<420?4:6);
    if(!local)for(const t of truth)line([[X(t),u],[X(t),v]],white,1,[3,5]);
    curve(r.angles,r.fft,gold,2.4);curve(r.angles,r.capon,blue);curve(r.angles,r.music,mint);
  });
  const answer=local?'先看三条曲线的峰是否落在相近角度。缺少真实方向时，别把局部峰数当成人数。':
    coherent?'两个方向发出同步信号，独立变化变少。即使填了两个信源，MUSIC 也可能认错。':
    sources!==2?'示例中有两个人。修改信源数会改变 MUSIC 的判断，也会限制下方列出的峰数，普通测角的曲线没有因此改变。':
    r.peaks.fft.length===1&&r.peaks.music.length===2?'橙线在中间只有一个宽峰，绿线分出了两个候选方向。多次采样提供的变化帮 MUSIC 区分了两路信号。':
    r.peaks.fft.length===2?'橙线也出现了两个峰。对照白色虚线看，峰的位置离设定的方向有多远？':'观察白色虚线附近的峰。人数已知，但信号太弱或间隔太小，算法仍可能把方向认错。';
  stats([['FFT / Bartlett',peak('fft')],['Capon',peak('capon')],['MUSIC',peak('music')]],`${r.sensors} 根天线，同步采样 ${r.snapshots} 次。${answer}${r.warnings.join('')}`,r.warnings.length>0);
  download=()=>[['angle_deg','fft_db','bartlett_db','capon_db','music_db'],...Array.from(r.angles,(a,i)=>[a,r.fft[i],r.bartlett[i],r.capon?.[i],r.music?.[i]])];
}

// Keep the same metres per pixel on both axes, even on narrow screens.
function plan({w,h,grid,dot,line},groups,paths=[]){
  let xmin=Infinity,ymin=Infinity,xmax=-Infinity,ymax=-Infinity;
  for(const [pts] of [...groups,...paths])for(const {x,y} of pts){
    xmin=Math.min(xmin,x);xmax=Math.max(xmax,x);
    ymin=Math.min(ymin,y);ymax=Math.max(ymax,y);
  }
  const ratio=(w-64)/(h-57),cx=(xmin+xmax)/2,cy=(ymin+ymax)/2;
  const ry=Math.max(.1,(xmax-xmin)/ratio,ymax-ymin)*.54,rx=ry*ratio;
  const {X,Y}=grid(cx-rx,cx+rx,cy-ry,cy+ry,'俯视图   /   横轴 X、纵轴 Y (m)');
  for(const [pts,col,size] of groups)for(const p of pts)dot(X(p.x),Y(p.y),col,size);
  for(const [pts,col,dash] of paths)line(pts.map(p=>[X(p.x),Y(p.y)]),col,2.6,dash);
  return {X,Y};
}
const cm=r=>Number.isFinite(r)?fixed(r*100,2)+' cm':'—';
function icp(){
  const scans=local?.scans||demo;
  const {pair,gate}=params;
  const r=icp2d(scans[pair-1],scans[pair],{gate});
  const steps=r.history.length-1;
  function show(i){
    const {pose,rmse,matches,overlap}=r.history[i];
    const c=Math.cos(pose.yaw),s=Math.sin(pose.yaw);
    const moved=r.moving.map(({x,y})=>({x:c*x-s*y+pose.x,y:s*x+c*y+pose.y}));
    $('try').textContent=i>0?'试一试 · 看对齐前':'试一试 · 跑完配准';
    graph([[blue,'固定帧'],[gold,'移动前'],[mint,'当前迭代']],ctx=>{
      plan(ctx,[[r.moving,'#ffc267b0',3.1],[r.fixed,blue,4.5],[moved,mint,2.4]]);
    });
    const lesson=i===0?'这是初始位置。青点和橙点重合，观察它们与蓝点间的距离。':
      `第 ${i} 次调整后，青点沿 X 移了 ${fixed(pose.x,3)} m，沿 Y 移了 ${fixed(pose.y,3)} m，转过 ${fixed(pose.yaw*180/Math.PI,2)}°。起初配对误差为 ${cm(r.history[0].rmse)}。`;
    stats([['配对误差 RMSE',cm(rmse)],['互相匹配',matches+' 对'],['重叠估计',fixed(overlap*100,0)+'%']],
      r.ok?lesson:'未通过配准检查。'+r.reason,!r.ok);
    if(steps)$('o-step').textContent=i+' / '+steps;
    download=()=>[['iteration','x_m','y_m','yaw_rad','rmse_m','matches','overlap','final_accepted'],...r.history.map((p,j)=>[j,p.pose.x,p.pose.y,p.pose.yaw,p.rmse,p.matches,p.overlap,Number(r.ok)])];
  }
  if(steps){
    $('scrub').innerHTML=range('step','逐步看点云重合',0,steps,1,steps);
    $('step').oninput=e=>show(+e.target.value);
  }
  show(steps);
  $('try').onclick=()=>{
    if(!steps){reset();return}
    $('step').value=+$('step').value?0:steps;show(+$('step').value);
  };
  if(!steps)$('try').textContent='看配准示例';
}
function slam(){
  const scans=local?.scans||demo;
  const r=slam2d(scans,params);
  const last=r.poses.at(-1),raw=r.rawPoses.at(-1);
  const gap=p=>cm(Math.hypot(p.x,p.y)),enough=r.poses.length>1;
  graph([[blue,'静态假设下的散射点'],[gold,'逐帧累积'],[mint,'当前路线'],[white,'起点']],ctx=>{
    const {X,Y}=plan(ctx,[[r.map,'#8bbcffaf',2.2]],[[r.poses,mint],[r.rawPoses,gold,[3,8]]]);
    ctx.dot(X(0),Y(0),white,6);ctx.dot(X(last.x),Y(last.y),mint,3);
    for(const {i,j} of r.loops)for(const p of [r.poses[i],r.poses[j]]){
      ctx.g.strokeStyle=gold;ctx.g.lineWidth=1.5;ctx.g.beginPath();ctx.g.arc(X(p.x),Y(p.y),10,0,2*Math.PI);ctx.g.stroke();
    }
  });
  const hint=!params.loop?'只把每一步的移动接起来，沿途误差也会跟着累加。试试打开回环。':
    r.loops.length?`金圈表示认出了旧地点。第 ${r.loops[0].i+1} 和第 ${r.loops[0].j+1} 帧提供了一条额外约束。`:'没有通过几何检查的回环，保留逐帧累积路线。';
  stats([['有效帧',r.poses.length+' / '+scans.length],['回环',r.loops.length+' 条'],['累积首尾距',enough?gap(raw):'—'],['当前首尾距',enough?gap(last):'—']],
    r.ok?hint+(local?'首尾距离仅表示两端的相对位置。':'这条模拟路线的起点和终点在同一地点。放大到厘米看差别，数字比线条更容易分辨。'):'只显示通过检查的部分。'+r.reason,!r.ok);
  download=()=>[['frame','raw_x_m','raw_y_m','raw_yaw_rad','x_m','y_m','yaw_rad','sequence_complete'],...r.poses.map((p,i)=>[local?.frames[i]??i,r.rawPoses[i].x,r.rawPoses[i].y,r.rawPoses[i].yaw,p.x,p.y,p.yaw,Number(r.ok)])];
}
function vital(){
  const r=analyzeVital(local?.raw||demoVital(params),params.fc);
  const t=r.time.map(v=>v-r.time[0]);
  const size=Math.max(.1,Math.ceil(Math.max(...r.wave.map(Math.abs))*10)/10);
  graph([[white,'相对位移'],[mint,'呼吸候选区'],[gold,'心跳候选区']],({grid,g,h,w,line})=>{
    const n=w<460?4:5;
    grid(0,t.at(-1),-size,size,'位移 (mm)   /   时间 (s)',0,h/2,n,2).curve(t,r.wave,white,1.7);
    const box=grid(0,2.5,-60,0,'相对功率 (dB)   /   频率 (Hz)',h/2,h/2,5,3);
    for(const [low,high,col,rate] of [[.1,.5,mint,r.breath],[.8,2,gold,r.heart]]){
      g.fillStyle=col+'28';g.fillRect(box.X(low),box.u,box.X(high)-box.X(low),box.v-box.u);
      if(rate!==null){const x=box.X(rate/60);line([[x,box.u],[x,box.v]],col,1.6,[3,3])}
    }
    box.curve(r.hz,r.db,blue,1.6);
  });
  const per=x=>x===null?'暂不报告':fixed(x)+' 次/分';
  stats([['采样时长',fixed(r.seconds)+' 秒'],['呼吸候选',per(r.breath)],['心率候选',per(r.heart)]],
    r.flags.length?r.flags.join('')+' 测不清时保留原图，先核对信号。':
    `慢峰约 ${fixed(r.breath/60,2)} Hz，乘以 60 就是每分钟的次数。快峰约 ${fixed(r.heart/60,2)} Hz。图中虚线标出候选频率，单看频率无法确认来源。`,!!r.flags.length);
  download=()=>[['time_s','relative_mm','frequency_hz','relative_db','breath_candidate_per_min','heart_candidate_per_min'],...Array.from({length:Math.max(t.length,r.hz.length)},(_,i)=>[r.time[i],r.wave[i],r.hz[i],r.db[i],i===0?r.breath:null,i===0?r.heart:null])];
}
function compute(){
  message();$('scrub').replaceChildren();
  $('try').textContent='试一试 · '+(mode==='angle'?(local?(local.rows[0].length===4?'恢复仿真':'改变信源数'):params.sensors===16?'换回 8 根天线':'换成 16 根天线'):
    mode==='slam'?(params.loop?'关闭回环':'开启回环'):local?'恢复仿真':params.motion?'保持不动':'中途动一下');
  $('try').onclick=()=>{
    if(mode==='angle'){
      if(local?.rows[0].length===4){reset();return}
      if(local)params.sources=params.sources===1?Math.min(2,local.rows[0].length/2-1):1;
      else params.sensors=params.sensors===16?8:16;
    }else if(mode==='slam')params.loop=!params.loop;
    else if(local){reset();return}
    else params.motion=!params.motion;
    updateControls();compute();
  };
  $('save').disabled=false;
  try{({angle,icp,slam,vital})[mode]()}
  catch(e){
    message(e.message);redraw=null;download=null;$('save').disabled=true;
    $('plot').width=1;$('legend').textContent='当前数据未通过检查';$('metrics').replaceChildren();
    $('plot').setAttribute('aria-label','暂无结果');
    $('result').textContent='请检查输入和参数，也可以恢复示例继续。';
    $('try').textContent='恢复示例';$('try').onclick=reset;
  }
}
$('fields').oninput=({target:el})=>{
  const key=el.id;
  params[key]=el.type==='checkbox'?el.checked:+el.value;
  if(el.type==='range')$('o-'+key).textContent=key==='pair'?`${params.pair} → ${params.pair+1}`:el.value+el.dataset.unit;
  if(key==='sensors'){
    const s=$('sources');s.max=params.sensors-1;
    if(params.sources>=params.sensors){params.sources=params.sensors-1;s.value=params.sources;$('o-sources').textContent=params.sources+' 个'}
  }
  compute();
};
function reset(){
  serial++;
  if(mode==='icp'||mode==='slam'){
    delete imports.map;options.icp={...defaults.icp};options.slam={...defaults.slam};
  }else{delete imports[mode];options[mode]={...defaults[mode]}}
  render();
}
$('reset').onclick=reset;
$('pick').onclick=()=>$('file').click();
$('file').onchange=e=>{const file=e.target.files[0];e.target.value='';if(file)readFile(file)};
async function readFile(file){
  const job=++serial;
  try{
    if(file.size>8*1024*1024)throw Error('请先分段，每份不超过 8 MB。');
    const text=await file.text(),name=file.name;
    if(serial!==job)return;
    if(mode==='angle'){
      const rows=parseAngles(text);angleSpectra(rows);
      imports.angle={rows,name};
    }else if(mode==='vital'){
      const raw=parseVital(text);analyzeVital(raw,params.fc);
      imports.vital={raw,name};
    }else{
      const data=cloudData(text,name,100000),scans=cloudScans(data);
      if(scans.length<2)throw Error('只读到一帧。请提供两帧以上、带 frame 列的局部点云。');
      if(data.skipped)throw Error(`有 ${data.skipped} 行无效，请修复后再配准。`);
      if(data.gaps)throw Error('存在帧号缺口，请选取连续扫描段。');
      if(mode==='slam'&&scans.length>160)throw Error('请先选取不超过 160 帧的连续扫描。');
      imports.map={scans,frames:data.frames,name};options.icp.pair=1;
    }
    render();
  }catch(e){message('导入失败，仍保留此前数据。'+e.message)}
}
function csv(rows,suffix){
  const blob=new Blob([rows.map(r=>r.join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.download=`radarlab-${mode}-${suffix}.csv`;a.href=url;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
$('save').onclick=()=>{if(download)csv(download(),'result')};
$('sample').onclick=()=>{
  if(mode==='angle'){
    const rows=demoAngles();
    csv([Array.from(rows[0],(_,i)=>(i%2?'Q':'I')+Math.floor(i/2)),...rows],'sample');
  }else if(mode==='vital'){
    const {t,phase}=demoVital();
    csv([['time_s','phase_rad'],...t.map((v,i)=>[v,phase[i]])],'sample');
  }else csv([['frame','x','y','z'],...demo.flatMap((s,i)=>s.map(p=>[i,p.x,p.y,0]))],'sample');
};
function route(){
  serial++;
  const id=location.hash.slice(1);
  mode=id==='take-map'?'icp':Object.hasOwn(lessons,id)?id:'angle';
  render();
  if(id==='take-map'){
    acceptRadarFile('map',file=>{if(mode==='icp')readFile(file)},message);
    history.replaceState(null,'','#icp');
  }
}
window.addEventListener('hashchange',route);
route();
