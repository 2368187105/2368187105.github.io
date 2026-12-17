import {C} from './algorithms.mjs';

const tools = {
  range: {
    tab:'距离分辨率', metric:'理想距离分辨率', unit:'cm', formula:'ΔR = c / (2B)',
    note:'线性扫频，B 取采样窗口内的有效带宽。', link:'./lessons/fmcw.html#resolution',
    fields:[['Bandwidth','有效带宽 B','GHz',1,0.001,100]],
    run([b]) {
      const value = x => C / (2 * x * 1e9) * 100;
      return {n:value(b), digits:2, x:b, ticks:[.5,1,2,3,4], axis:'B (GHz)', y:'ΔR (cm)', value};
    }
  },
  doppler: {
    tab:'多普勒速度', metric:'理想速度分辨率', unit:'m/s', formula:'Δv = λ / (2MTᵣ)',
    note:'同一发射天线均匀采样，λ = c / f。', link:'./lessons/doppler.html#ambiguity',
    fields:[['Carrier','载频 f','GHz',60,0.1,1000],['Period','重复间隔 Tᵣ','μs',100,0.01,1e6],['Chirps','Chirp 数 M','',64,2,1e6]],
    run([f,t,m]) {
      const wavelength = C / (f * 1e9);
      const value = x => wavelength / (2 * m * x * 1e-6);
      const limit = wavelength / (4 * t * 1e-6);
      return {n:value(t), digits:3, x:t, ticks:[50,100,150,200,250], axis:'Tᵣ (μs)', y:'Δv (m/s)', value,
        extra:'无模糊速度上限 ' + format(limit,2) + ' m/s', relation:'|v|max = λ / (4Tᵣ)'};
    }
  },
  cfar: {
    tab:'CA-CFAR', metric:'门限因子 α', unit:'倍', formula:'α = N (Pfa<sup>−1/N</sup> − 1)',
    note:'假定待检与参考单元的噪声功率独立、同分布且服从指数分布。', link:'./lessons/cfar.html#ca',
    fields:[['Count','参考单元总数 N','',16,1,1e6],['Pfa','虚警概率 Pfa','',0.001,1e-15,1]],
    run([count,p]) {
      const value = x => x * Math.expm1(-Math.log(p) / x);
      return {n:value(count), digits:3, x:count, ticks:[8,16,32,48,64], axis:'N', y:'α', value,
        extra:'门限 = α × 参考功率均值'};
    }
  }
};
const format = (n,d) => n < Math.pow(10,-d) || n >= 10000 ? n.toExponential(2) : n.toFixed(d);
const tick = n => n<.01 || n>=1e4 ? n.toExponential(1) : Number(n.toPrecision(3)).toString();
const icon = path => '<svg aria-hidden="true" class="ui-icon" viewBox="0 0 24 24">'+path+'</svg>';

// Plot one independent parameter at a time. Keep the selected point in view even outside the presets.
function curve({value, x, n, ticks, axis, y}) {
  if (x < ticks[0] || x > ticks.at(-1)) {
    ticks = [.5,1,1.5,2].map(k=>x*k);
    if (axis==='N') ticks = x<8 ? [1,4,8,12,16] : ticks.map(Math.round);
  }
  const lo=ticks[0], hi=ticks.at(-1), top=value(lo);
  const px=v=>43+186*(v-lo)/(hi-lo), py=v=>77-55*v/top;
  const line=Array.from({length:81},(_,i)=>{
    const v=lo+(hi-lo)*i/80;
    return px(v).toFixed(1)+','+py(value(v)).toFixed(1);
  }).join(' ');
  return '<svg viewBox="0 0 254 98" aria-hidden="true">'+
    '<defs><linearGradient id="calcInk" x2="0" y2="1"><stop stop-color="#2aab96" stop-opacity=".29"/><stop offset="1" stop-color="#2aab96" stop-opacity=".02"/></linearGradient></defs>'+
    '<text x="43" y="12">'+y+'</text><text x="229" y="12" text-anchor="end">'+axis+'</text>'+
    [top,top/2,0].map(v=>'<path d="M43 '+py(v)+'h186" stroke="#cddfdf"/><text x="38" y="'+(py(v)+3)+'" text-anchor="end">'+(v?tick(v):0)+'</text>').join('')+
    ticks.map(v=>'<text x="'+px(v)+'" y="92" text-anchor="middle">'+tick(v)+'</text>').join('')+
    '<polygon points="43,77 '+line+' 229,77" fill="url(#calcInk)"/><polyline points="'+line+'" fill="none" stroke="#087b71" stroke-width="2"/>'+
    '<path d="M'+px(x)+' '+py(n)+'V77" stroke="#0e8076" stroke-dasharray="3 2"/>'+
    '<circle cx="'+px(x)+'" cy="'+py(n)+'" r="4.3" fill="#e78337" stroke="white" stroke-width="1.8"/></svg>';
}

export function setupDeskCalc(){
  const root=document.getElementById('deskCalc');
  if (!root || root.childElementCount) return;
  const select=s=>root.querySelector(s);
  const copyIcon=icon('<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M4 16H3V4q0-1 1-1h11v2"/>');
  root.innerHTML='<div class="calc-head"><h2>'+icon('<rect x="4" y="2" width="16" height="20" rx="3"/><path d="M8 7h8m-8 4h.2m3.8 0h.2m3.8 0h.2M8 15h.2m3.8 0h.2m3.8 0v3M8 18h.2m3.8 0h.2"/>')+'参数速算</h2>'+
    '<button type="button" class="calc-copy" aria-live="polite">'+copyIcon+'<span>复制结果</span></button></div>'+
    '<div class="calc-picker" role="group" aria-label="选择计算项目">'+Object.entries(tools).map(([key,t])=>
      '<button type="button" data-calc="'+key+'">'+t.tab+'</button>').join('')+'</div>'+
    '<div class="calc-fields"></div><div class="calc-result" aria-live="polite" aria-atomic="true"></div>'+
    '<div class="calc-foot"><span></span><a>查看推导 '+icon('<path d="M5 12h14m-6-6 6 6-6 6"/>')+'</a></div>';
  const form=select('.calc-fields'), out=select('.calc-result'), copy=select('.calc-copy'), label=select('.calc-copy span');
  const values={};
  let mode, timer, summary;
  function render() {
    const tool=tools[mode], inputs=[...form.querySelectorAll('input')];
    const vals=inputs.map(i=>i.valueAsNumber);
    values[mode]=inputs.map(i=>i.value);
    clearTimeout(timer);
    label.textContent='复制结果';
    let error='';
    inputs.forEach((input,i)=>{
      const [name,title,unit,,min,max]=tool.fields[i], v=vals[i];
      const bad=!input.validity.valid || (name==='Pfa' && v>=1);
      input.setAttribute('aria-invalid',String(bad));
      if (bad && !error) error=name==='Pfa' ? '虚警概率需大于或等于 1e-15 且小于 1。'
        : title+' 需为 '+min+' 到 '+max+' '+unit+' 之间的'+(input.step==='1'?'整数。':'数值。');
    });
    form.querySelectorAll('[data-band]').forEach(b=>b.setAttribute('aria-pressed', String(+b.dataset.band===vals[0])));
    copy.disabled=!!error;
    if(error){out.textContent=error;summary='';return;}
    const r=tool.run(vals), answer=format(r.n,r.digits)+' '+tool.unit;
    out.innerHTML='<div class="calc-main"><div>'+tool.metric+'</div><strong>'+format(r.n,r.digits)+' <small>'+tool.unit+'</small></strong>'+
      '<div class="calc-formula">'+tool.formula+'</div>'+(r.extra?'<div>'+r.extra+'</div>':'')+'</div>'+curve(r);
    summary=['RadarLab · '+tool.tab,tool.fields.map(([,s,u],i)=>s+' = '+vals[i]+(u?' '+u:'')).join('，'),
      tool.metric+' ≈ '+answer,r.extra,tool.formula.replace('<sup>','^(').replace('</sup>',')'),r.relation,tool.note].filter(Boolean).join('\n');
  }
  function choose(key){
    if(!Object.hasOwn(tools,key))return;
    mode=key;
    const t=tools[key];
    root.querySelectorAll('[data-calc]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.calc===key)));
    form.innerHTML=t.fields.map(([id,title,unit,init,min,max])=>
      '<label>'+title+'<span><input type="number" id="calc'+id+'" min="'+min+'" max="'+max+'" step="'+
      (['Chirps','Count'].includes(id)?'1':'any')+'" value="'+init+'" required>'+unit+'</span></label>').join('')+
      (key==='range'?'<div class="calc-preset" role="group" aria-label="常用带宽">'+[.5,1,2,4].map(v=>
      '<button type="button" data-band="'+v+'" aria-label="'+v+' GHz">'+v+' <span>GHz</span></button>').join('')+'</div>':'');
    if(values[key])form.querySelectorAll('input').forEach((input,i)=>input.value=values[key][i]);
    select('.calc-foot span').textContent=t.note;
    select('.calc-foot a').href=t.link;
    select('.calc-foot a').dataset.visit=t.tab+'推导';
    render();
  }
  form.addEventListener('input',render);
  root.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(b?.dataset.calc)choose(b.dataset.calc);
    if(b?.dataset.band){select('#calcBandwidth').value=b.dataset.band;render();}
  });
  copy.addEventListener('click',async()=>{
    const text=summary;
    if(!text)return;
    let ok=false;
    try{await navigator.clipboard.writeText(text);ok=true;}
    catch{
      const temp=document.createElement('textarea');
      temp.value=text;
      temp.style.cssText='position:fixed;top:0;left:0;opacity:0';
      root.append(temp);temp.select();
      try{ok=document.execCommand('copy');}catch{}
      temp.remove();copy.focus({preventScroll:true});
    }
    if(summary!==text)return;
    if(!ok){window.prompt('请手动复制计算结果',text);return;}
    label.textContent='已复制';
    clearTimeout(timer);
    timer=setTimeout(()=>label.textContent='复制结果',1800);
  });
  document.addEventListener('deskcalc',e=>{
    if(!Object.hasOwn(tools,e.detail))return;
    choose(e.detail);
    root.scrollIntoView({block:'center',behavior:'instant'});
    form.querySelector('input').focus({preventScroll:true});
  });
  choose('range');
}
