import {rangeLesson,dopplerLesson,nearestPairs,icpStep,icpExample} from './algorithms.mjs';
import {drawOn,spectrumPlot} from './charts.mjs';
const $=id=>document.getElementById(id);

export function showLab(id) {
  const links=[...document.querySelectorAll('.lab-nav a')];
  const current=links.find(a=>a.dataset.lab===id) || links[0];
  for(const link of links) {
    $('lab-'+link.dataset.lab).hidden = link!==current;
    if(link===current) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  }
}

function setupRegistration(compact) {
  const scene=$('icpScene'), gate=$('icpGate'), history=$('icpHistory');
  let source,target,iteration,last;
  function draw() {
    const valid=gate.value!=='' && gate.validity.valid;
    const pairs=valid ? nearestPairs(source,target,+gate.value) : [];
    const truth=Math.sqrt(source.reduce((sum,[x,y],i)=>sum+(x-target[i][0])**2+(y-target[i][1])**2,0)/source.length);
    const rmse=pairs.length?Math.sqrt(pairs.reduce((s,p)=>s+p.d**2,0)/pairs.length).toFixed(3):'—';
    const repeated=scene.value==='corridor';
    const width=compact.matches?352:570, scale=(width-60)/10, height=scale*8+63;
    const x=v=>32+(v+4)*scale, y=v=>23+(4-v)*scale;
    const {add,line,label}=drawOn($('icpChart'),'绿色空心参考点、蓝色观测点和橙色最近邻连线，两轴同尺度',width,height);
    for(let i=-4;i<=6;i+=2) {
      line(x(i),y(-4),x(i),y(4));
      label(x(i),y(-4)+17,i);
    }
    for(let i=-4;i<=4;i+=2) {
      line(x(-4),y(i),x(6),y(i));
      label(23,y(i)+4,i,'end');
    }
    label(4,13,'y / m','start'); label(width/2,height-3,'x / m');
    for(const {p,q} of pairs) add('line',{x1:x(p[0]),y1:y(p[1]),x2:x(q[0]),y2:y(q[1]),stroke:'#c26519','stroke-width':2});
    for(const p of target) add('circle',{cx:x(p[0]),cy:y(p[1]),r:6,fill:'none',stroke:'#087768','stroke-width':2});
    for(const p of source) add('circle',{cx:x(p[0]),cy:y(p[1]),r:3.6,fill:'#285cab'});
    $('icpStep').disabled=pairs.length<3;
    const result=$('icpResult');
    result.textContent='第 '+iteration+' 轮 · 当前匹配 '+pairs.length+'/'+source.length+' 对 · 匹配 RMSE '+rmse+' m · 同编号点真值 RMSE '+truth.toFixed(3)+' m';
    if(last) result.textContent+='。上一步旋转 '+(last.theta*180/Math.PI).toFixed(2)+'°，平移 ('+last.tx.toFixed(3)+', '+last.ty.toFixed(3)+') m。';
    let tip;
    if(!valid) tip='请输入 0.05 到 5 m 之间的门限，步长 0.05 m。';
    else if(pairs.length<3) tip='门限过小，通过的匹配少于三对。请放宽门限或重置。';
    else if(!iteration) tip=(repeated?'每隔 2 m 有一列反射点，蓝点向右偏移了 2.25 m。':'蓝点由参考点旋转 6°，再平移 (0.6, −0.3) m 得到。')+'橙线连接门限内的最近邻，未连线的观测不参与拟合。';
    else if(truth<.001) tip='两种误差都接近零，已恢复已知位置。切换到重复走廊，看看相同的验证方法能发现什么。';
    else if(+rmse<.001 && truth>.1) tip='入选点与圆环重合，但错开了一列。同编号点仍有 '+truth.toFixed(2)+' m 的误差。再迭代一次，或把门限放宽至 2 m，观察哪些点重新参与匹配。';
    else tip='查看下表中同一批匹配的更新前后误差。图上已用新位置重选最近邻，继续迭代并对照真值误差。';
    $('icpInsight').textContent=tip;
  }
  function reset(){
    ({target,source}=icpExample(scene.value==='corridor'));
    iteration=0; last=null; gate.value=scene.value==='corridor' ? 1 : 2;
    history.replaceChildren();
    draw();
  }
  $('icpStep').addEventListener('click',()=>{
    last=icpStep(source,target,+gate.value);
    source=last.points;
    const row=history.insertRow(0);
    row.dataset.gate = String(gate.valueAsNumber);
    const values=[++iteration,last.matches,last.before.toFixed(3)+' → '+last.rmse.toFixed(3),(last.theta*180/Math.PI).toFixed(2),last.tx.toFixed(3),last.ty.toFixed(3)];
    for(const value of values) row.insertCell().textContent=value;
    draw();
  });
  $('icpReset').addEventListener('click',reset);
  scene.addEventListener('change',reset);
  gate.addEventListener('input',draw);
  compact.addEventListener('change',draw);
  reset();
}

export function setupTeaching(){
  const compact=matchMedia('(max-width: 600px)');
  const distance=$('rangeDistance'), bandwidth=$('rangeBandwidth'), velocity=$('dopplerVelocity');
  function range(){
    const r=rangeLesson(+distance.value,+bandwidth.value);
    $('rangeResult').textContent='设定 '+distance.value+' m · 带宽 '+bandwidth.value+' GHz · 第 '+r.peak+' 格 → '+r.estimate.toFixed(3)+' m · ΔR = '+r.resolution.toFixed(3)+' m · 拍频 '+(r.beat/1e6).toFixed(3)+' MHz · 无混叠距离 < '+r.max.toFixed(2)+' m';
    spectrumPlot($('rangeChart'),r);
  }
  function doppler(){
    const r=dopplerLesson(+velocity.value);
    $('dopplerResult').textContent='设定 '+velocity.value+' m/s · 估计 '+r.estimate.toFixed(3)+' m/s · 速度分辨率 '+r.resolution.toFixed(3)+' m/s · 无模糊速度 ±'+r.max.toFixed(2)+' m/s';
    spectrumPlot($('dopplerChart'),r,true);
  }
  distance.addEventListener('input',range);
  bandwidth.addEventListener('input',range);
  velocity.addEventListener('input',doppler);
  compact.addEventListener('change',()=>{range();doppler();});
  range();
  doppler();
  setupRegistration(compact);
}
