import {rangeLesson} from './algorithms.mjs';

const days=[
  {
    name:'看懂第一张距离谱',title:'物体离雷达有多远？',time:3,
    lead:'雷达发出信号，物体把一部分信号反射回来，这就是回波。把目标从 3 米移到 8 米，看看最高的蓝峰往哪边走。',
    task:'目标离雷达越来越远时，最高峰会怎样移动？',choices:['向左移动','向右移动','留在原地'],key:1,
    hint:'看横轴，左边是 0 米，越往右距离越大。再切换一次 3 米和 8 米。',
    why:'横轴是距离。蓝峰越靠右，表示回波来自越远的地方。峰有多高表示信号强弱。'
  },
  {
    name:'分开两个近目标',title:'相隔 6 厘米，能分开吗？',time:5,
    lead:'把两个物体放在离雷达 1 米和 1.06 米的地方。只看到一个大峰时，你会怎么让它们分开？',
    lab:'./lessons/fmcw.html#lab',action:'挑战双目标测距',
    steps:['按顺序试“基准”和“只补零”。补零是在采样末尾添上零，观察横轴的格子。','切到“增大带宽”，看两条橙线之间有没有出现低谷。再试试第 4 步。'],
    task:'在这组模拟中，哪一步让两个主峰明显分开？',choices:['只补零','换 Hann 窗','增大带宽'],key:2,
    hint:'看第 2、3 步之间的区别。留意“理想分辨率”在何时小于目标间距。',
    why:'增大带宽让这组信号的理想距离分辨率从约 15 厘米变成 3.75 厘米。补零只让距离网格更密。'
  },
  {
    name:'判断运动方向',title:'同样快，方向反过来会怎样？',time:4,
    lead:'只看一张距离图，很难确认人是在走近还是走远。把连续多次回波放在一起，信号的变化就能给出线索。',
    lab:'#teaching/doppler?cfg=v1,2',action:'试试多普勒测速',
    steps:['先看 +2 m/s 时最高峰在零刻度哪边。把速度调到 0，再调到 −2 m/s。','观察最高峰的位置和读数的正负号。这里只测沿雷达视线方向的速度。'],
    task:'速度从 +2 m/s 换成 −2 m/s，最高峰去了哪里？',choices:['零刻度的另一侧','仍在原处','一定停在零点'],key:0,
    hint:'把速度停在 0 看一次，然后分别试正速度和负速度。',
    why:'沿视线的运动方向反过来，回波相位变化的方向也跟着反过来。只看速度大小会漏掉这条线索。'
  },
  {
    name:'分辨左右方向',title:'一样远的两个目标，怎么分左右？',time:5,
    lead:'同一个回波到达两根接收天线的路程略有差别。比较两路信号在波形上错开了多少，就得到相位差。',
    lab:'#teaching/aoa?cfg=v1,30,0.5',action:'调节目标角度',
    steps:['把天线间距保持在半个波长（0.5λ）。把目标角度从 +30° 调到 −30°。','比较两次相位差的大小与正负号，再试试 0°。'],
    task:'按这组设置，目标从 +30° 移到 −30°，相位差会怎样？',choices:['始终是零','大小相同，符号相反','变成两倍'],key:1,
    hint:'先试 0°，再比较两边等角度的位置。只改角度，别改天线间距。',
    why:'目标换到另一侧，哪根天线先接到回波也会对调。在这组设置下，相位差的正负号随之翻转。'
  },
  {
    name:'从背景中找回波',title:'回波有多强才算检测到了？',time:5,
    lead:'背景里也会有小起伏。检测器参考旁边的背景强度，给待测位置画出一道门槛。这种方法叫恒虚警检测（CFAR）。',
    lab:'#teaching/cfar?cfg=v1,-3,12',action:'比较回波与门限',
    steps:['先把待测功率从 12 调到 16，观察中间的橙色柱有没有越过红线。','保持功率为 16，把虚警概率的对数从 −3 改为 −5，看看红线往哪走。'],
    task:'在这组固定背景里，要求虚警更少，红线会怎样？',choices:['降低','不变','升高'],key:2,
    hint:'保持橙色柱高度不变，对比红线经过它的位置。',
    why:'门限变高能挡住更多噪声，也可能漏掉较弱的目标。通过检测只表示有候选回波。'
  },
  {
    name:'把点云分成组',title:'两团点，为什么只剩一簇？',time:5,
    lead:'把每个检测点放回空间，就得到点云。按距离把相互靠近的点连成组，每组叫一个簇。这里仅比较水平面上的距离。',
    lab:'#bench/cloud?lab=pair',action:'打开 30 点示例',
    steps:['保持最少点数为 4，先试 0.50 m，再试 0.20 m。记录簇数和噪声点数。','两团点最近相隔 0.40 m。观察哪种半径让两团之间的连接断开。'],
    task:'得到两个簇，能直接断定现场有两个人吗？',choices:['不能，还要验证','可以，一个簇就是一个人'],key:0,
    hint:'同一帧里的点没有变，为什么调半径后簇数就变了？',
    why:'同一个人可能被分成多簇，两个人也可能被合成一簇。聚类只描述点的分组，还要结合时间和场景判断。'
  },
  {
    name:'跑通第一次分析',title:'拿到一个文件，先选哪个工具？',time:8,
    lead:'先用网站自带的文件做一次完整分析。有开发板时，再换成自己的单通道、单次扫频采样，按真实采集设置填写采样率和斜率。',
    lab:'#bench/fft',action:'用示例跑一次距离谱',
    steps:['在距离谱里下载示例 CSV，再用“选择或拖入文件”读回来。记下主峰距离。','点“固定为 A”，换一种窗函数。用“记到工作簿”生成草稿，补上观察结果再保存。','若接入设备，先看输出字段。只有 x、y、z 的文件可交给三维点云工具。'],
    task:'手里的 CSV 只有每个点的 x、y、z 坐标，该怎么打开？',choices:['当作原始采样算距离谱','用三维点云逐帧查看'],key:1,
    hint:'先判断每行代表一个时刻的采样，还是已经算好的位置。',
    why:'点坐标已经是处理结果，可以看空间分布。只靠这些坐标无法还原那次采集的原始波形。'
  }
];

const topics=[
  ['FMCW 与测距','fmcw'],['多径与动态点','multipath'],['点云配准','registration'],
  ['热力图建图','heatmap-mapping'],['回环与后端','slam-backend'],['多传感器融合','multimodal'],['主动感知','active-vital']
];
const $=id=>document.getElementById(id);
const address=n=>'#roadmap/'+n;
const token=n=>'intro-'+n;
const number=n=>String(n).padStart(2,'0');
const sampleUI=`
  <div class="fw-plot">
    <div class="fw-readings"><span>目标位置 <b id="weekPosition"></b></span><span>蓝峰读数 <b id="weekEstimate"></b></span></div>
    <svg id="weekChart" viewBox="0 0 480 158" role="img"></svg>
    <div class="fw-knobs">
      <input id="weekDistance" type="range" aria-label="模拟目标距离，单位米" min="1" max="9" step="0.1" value="3">
      <div>${[3,5,8].map(v=>'<button type="button" data-meters="'+v+'">'+v+' 米</button>').join('')}</div>
    </div>
    <p>橙线标出设定位置。这个实验按约 15 厘米一格取读数，蓝峰会落在附近的格子上。</p>
  </div>`;

function setupChart(){
  const slider=$('weekDistance'),svg=$('weekChart');
  const presets=[...$('weekLesson').querySelectorAll('[data-meters]')];
  const x=m=>26+43*m;
  function draw(){
    const r=Number(slider.value), {bins,peak,estimate,resolution}=rangeLesson(r,1);
    const top=bins[peak],px=x(estimate),tx=x(r);
    const line=bins.slice(0,Math.floor(10/resolution)+1).map((v,i)=>x(i*resolution).toFixed(2)+','+(128-81*v/top).toFixed(2)).join(' ');
    $('weekPosition').textContent=r.toFixed(1)+' m';
    $('weekFmcw').href='./fmcw/?distance='+r;
    $('weekEstimate').textContent=estimate.toFixed(2)+' m';
    slider.setAttribute('aria-valuetext',r.toFixed(1)+' 米，蓝峰读数 '+estimate.toFixed(2)+' 米');
    svg.setAttribute('aria-label','距离谱，目标距离 '+r+' 米，最高峰在 '+estimate.toFixed(2)+' 米');
    svg.innerHTML=`
      ${[0,2,4,6,8,10].map(m=>`<path d="M${x(m)} 38V129" stroke="#dae6ef"/><text x="${x(m)}" y="150" text-anchor="middle">${m} m</text>`).join('')}
      <path stroke="#a4baca" d="M26 128H456"/>
      <path d="M${tx} 27V130" stroke="#ca6412" stroke-width="1.8" stroke-dasharray="5 4"/>
      <path fill="#dd7524" d="M${tx-5} 22h10l-5 7z"/>
      <text fill="#984909" x="${tx}" y="16" text-anchor="middle">目标</text>
      <polygon points="26,128 ${line} 456,128" fill="#2f86db" opacity=".12"/>
      <polyline stroke="#1d68bb" stroke-width="2.3" fill="none" points="${line}" stroke-linejoin="round"/>
      <circle cx="${px}" cy="47" r="4.5" fill="#1266bb" stroke="#fff" stroke-width="1.6"/>`;
    for(const b of presets)b.setAttribute('aria-pressed',String(+b.dataset.meters===r));
  }
  for(const b of presets)b.onclick=()=>{slider.value=b.dataset.meters;draw()};
  slider.oninput=draw;draw();
}

export function setupFirstWeek(store){
  const lesson=$('weekLesson'),list=$('weekDays'),start=$('weekStart');
  let current=0,solved=false;
  const compactNames=['回波','测距','测速','方向','检测','点云','分析'];
  list.innerHTML=days.map((d,i)=>`<a href="${address(i+1)}"><span></span><b>${d.name}</b><em>${compactNames[i]}</em></a>`).join('');
  const links=[...list.children];

  const trail=document.createElement('a');
  trail.className='fw-return';trail.hidden=true;
  $('roadmap').before(trail);
  // Keep the original research checklist and its saved identifiers intact.
  $('roadmapList').querySelectorAll('.step').forEach((label,i)=>{
    const row=document.createElement('div');
    row.className='fw-step';
    const a=document.createElement('a');
    a.href='./lessons/'+topics[i][1]+'.html';
    a.textContent=topics[i][0]+' →';
    label.before(row);row.append(label,a);
  });
  const done=()=>store.get().steps;
  const next=steps=>days.findIndex((d,i)=>!steps[token(i+1)])+1;

  function sync(){
    const steps=done(),n=next(steps),count=days.filter((d,i)=>steps[token(i+1)]).length;
    $('weekCount').textContent=count+' / 7';
    $('weekProgress').value=count;
    start.href=n?address(n):'#roadmap/research';
    $('weekTitle').textContent=count===7?'7 天入门已完成':count?'继续学雷达':'第一次学雷达？';
    $('weekDesc').textContent=count===7?'选一门专题，把实验带到研究中':count?'第 '+n+' 天 · '+days[n-1].name:'不用开发板，3 分钟看懂第一张距离谱';
    $('weekAction').textContent=count===7?'进阶研究':count?'继续学习':'开始实验';
    links.forEach((a,i)=>{
      const complete=!!steps[token(i+1)];
      a.classList.toggle('fw-passed',complete);
      a.firstElementChild.textContent=complete?'✓':number(i+1);
      a.setAttribute('aria-label','第 '+(i+1)+' 天 · '+days[i].name+(complete?'，已完成':''));
      if(i+1===current)a.setAttribute('aria-current','step');else a.removeAttribute('aria-current');
    });
    if(!current)return;
    const passed=!!steps[token(current)];
    $('weekSaved').hidden=!passed;
    $('weekSave').hidden=passed||!solved;
    $('weekNext').hidden=!passed;
    $('weekNext').href=n?address(n):'#roadmap/research';
    $('weekNext').textContent=n?'去第 '+n+' 天 · '+days[n-1].name+' →':'进入进阶研究 →';
    $('weekReview').hidden=!passed;
  }

  function showDay(n){
    current=n;solved=false;
    const d=days[n-1];
    lesson.innerHTML=`
      <div class="fw-meta">第 ${n} 天　·　约 ${d.time} 分钟${n===1?'　·　仿真数据':''}<span id="weekSaved" hidden>已完成 ✓</span></div>
      <h3>${d.title}</h3><p>${d.lead}</p>
      ${n===1?sampleUI:`<div class="fw-lab"><ol>${d.steps.map(step=>'<li>'+step+'</li>').join('')}</ol>
        <a class="fw-action" href="${d.lab}">${d.action} →</a>
        ${n===7?'<a href="#hardware">查看开发板与 SDK</a>':''}</div>`}
      <div class="fw-check" role="group" aria-labelledby="weekQuestion">
        <strong id="weekQuestion">${d.task}</strong>
        <div class="fw-choices">${d.choices.map(choice=>'<button type="button" aria-pressed="false">'+choice+'</button>').join('')}</div>
        <p id="weekAnswer" role="status"></p>
      </div>
      <div class="fw-actions">
        <button id="weekSave" class="fw-action" hidden>标记第 ${n} 天完成</button>
        <a id="weekNext" class="fw-action" hidden></a>
        <button id="weekReview" hidden>撤销完成</button>
        ${n===1?'<a id="weekFmcw" href="./fmcw/">跟着回波看蓝峰怎么来 →</a><a href="#teaching/range?cfg=v1,5,1">再试一次，自己调带宽 →</a>':''}
      </div>`;
    if(n===1)setupChart();
    const options=lesson.querySelectorAll('.fw-choices button');
    options.forEach((button,i)=>button.onclick=()=>{
      solved=i===d.key;
      options.forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
      const message=$('weekAnswer');
      message.className=solved?'fw-good':'fw-try';
      message.textContent=solved?'答对了！'+d.why:'再试一次。'+d.hint;
      sync();
    });
    function mark(value){
      if(!store.update(s=>{if(value)s.steps[token(n)]=true;else delete s.steps[token(n)]})){
        $('weekAnswer').textContent='这次进度没能保存。仍可从入门任务列表选择任意一天。';
        return;
      }
      sync();
      (value?$('weekNext'):solved?$('weekSave'):options[0]).focus({preventScroll:true});
    }
    $('weekSave').onclick=()=>mark(true);
    $('weekReview').onclick=()=>mark(false);
    sync();
  }

  function route(id,part){
    const key=id+'/'+(part||'');
    const target={'teaching/range':1,'teaching/doppler':3,'teaching/aoa':4,'teaching/cfar':5,'bench/cloud':6,'bench/fft':7}[key];
    const fromTask=target&&target===current;
    trail.hidden=!fromTask;
    if(fromTask){
      trail.href=address(target);trail.textContent='← 返回第 '+target+' 天 · '+days[target-1].name+'，完成自测';
      $(id).before(trail);
      window.scrollTo(0,0);
    }
    if(id!=='roadmap'){
      current=0;
      if(id==='overview')sync();
      return;
    }
    const research=part==='research';
    $('firstWeek').hidden=research;$('advancedPlan').hidden=!research;
    const tab=research?'researchTab':'weekTab';
    for(const name of ['weekTab','researchTab']){
      if(name===tab)$(name).setAttribute('aria-current','page');else $(name).removeAttribute('aria-current');
    }
    if(research)current=0;
    else showDay(/^[1-7]$/.test(part)?Number(part):next(done())||1);
    window.scrollTo(0,0);
  }
  return {sync,route};
}

