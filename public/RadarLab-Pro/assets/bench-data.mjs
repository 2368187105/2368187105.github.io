import {radarParameters} from './research-workbench.mjs?v=20261215-26';
import {parseTable,numeric} from './experiment-data.mjs?v=2';
import {C} from './algorithms.mjs';
import {binaryLayout,unpack,rejectPackets,parseSignalText,readColumns,maxSamples} from './signal-import.mjs?v=5';

export const preset={ghz:60,bw:4,microseconds:60,fs:5,samples:256,tx:3,rx:4,interval:240,chirps:64,fps:10,complexBytes:4,delay:0};

// TI mmWave SDK 3.4 User Guide, CLI commands for the legacy frame demo.
// Only consume parameters for analysis. Never execute CLI commands.
export function parseConfig(text){
  const rows=text.split(/\r?\n/).map(l=>l.replace(/[%#].*$/,'').trim().split(/\s+/));
  function read(key,length,all=false){
    const matches=rows.filter(r=>r[0]===key);
    if(!matches.length||!all&&matches.length!==1)throw Error('缺少或重复的 '+key+'。');
    const values=matches.map(r=>r.slice(1).map(Number));
    if(values.some(r=>r.length!==length||r.some(x=>!Number.isFinite(x))))throw Error(key+' 字段数量或数值不正确。');
    return all?values:values[0];
  }
  if(read('dfeDataOutputMode',1)[0]!==1||rows.some(([k])=>['advFrameCfg','subFrameCfg'].includes(k)))throw Error('仅支持普通帧模式。');
  const [rxMask,txMask,cascade]=read('channelCfg',3);
  const [bits,format]=read('adcCfg',2);
  if(bits!==2||format!==1||cascade!==0)throw Error('仅支持非级联、16 位复数 1× 采样。');
  if(!Number.isInteger(rxMask)||rxMask<1||rxMask>15||!Number.isInteger(txMask)||txMask<1||txMask>7)throw Error('通道掩码超出支持范围。');
  const [id,start,idle,delay,ramp,,,slope,,samples,ksps]=read('profileCfg',14);
  const [first,last,loops,,period]=read('frameCfg',7);
  if(!(start>0&&idle>=0&&delay>=0&&slope>0&&ramp>0&&ksps>0&&period>0))throw Error('请检查频率、上升斜率、采样率与时间参数。');
  if(!Number.isInteger(first)||!Number.isInteger(last)||first<0||last>511||last<first||last-first>2)throw Error('仅支持每循环 1 至 3 个 chirp。');
  const tx=last-first+1,used=new Set(),indices=new Set();
  for(const [a,b,p,f,s,t,d,mask] of read('chirpCfg',8,true)){
    if(a!==b||a<first||a>last||!Number.isInteger(a)||indices.has(a)||p!==id||f||s||t||d||
        ![1,2,4].includes(mask)||!(mask&txMask)||used.has(mask))throw Error('仅支持各 TX 依次单独发射一次、无参数偏移的均匀 TDM。');
    indices.add(a);used.add(mask);
  }
  if(used.size!==tx)throw Error('chirpCfg 未覆盖指定帧。');
  const fs=ksps/1000;
  const params={ghz:start+slope*(delay+samples/fs/2)/1000,bw:ramp*slope/1000,microseconds:ramp,delay,fs,samples,
    tx,rx:rxMask.toString(2).replaceAll('0','').length,interval:(idle+ramp)*tx,chirps:loops,fps:1000/period,complexBytes:4};
  evaluateConfig(params);
  return params;
}
export function evaluateConfig(p) {
  for(const k of Object.keys(preset)){
    if(!Number.isFinite(p[k]) || (k==='delay'?p[k]<0:p[k]<=0) || p[k]>1e9)throw Error('参数应为正数，起采延迟可为零。');
  }
  if(['samples','tx','rx','chirps','complexBytes'].some(k=>!Number.isSafeInteger(p[k])))throw Error('采样数、通道数、chirp 数及字节数需为整数。');
  const window=p.samples/p.fs, minPeriod=p.microseconds*p.tx, busy=p.chirps*p.interval/1000;
  if(window+p.delay>p.microseconds+1e-9)throw Error(`采样窗口 ${window.toFixed(3)} μs 加起采延迟超过扫频时长。请减少采样数或提高采样率。`);
  if(p.interval<minPeriod)throw Error(`均匀 TDM 下，同一 TX 重复周期至少需要 ${minPeriod} μs。`);
  if(busy*p.fps>1000+1e-9)throw Error(`每帧采集需 ${busy.toFixed(3)} ms。请降低帧率或减少 chirp 数。`);
  const r=radarParameters(p);
  const result={resolution:r.resolution*100, range:r.range, velocityMax:r.velocityMax,
    velocityResolution:r.velocityResolution, window, effective:p.bw*window/p.microseconds,
    busy, load:r.bytesPerSecond/1e6,channels:r.channels, slope:p.bw*1000/p.microseconds};
  if(Object.values(result).some(n=>!Number.isFinite(n)||n<=0))throw Error('参数超出计算范围。');
  return result;
}

function table(text,name,limit) {
  if(/\.csv$/i.test(name)){
    let lines=0;
    for(const row of text.split(/\r\n?|\n/,limit+2)){
      if(++lines>limit+1&&row.trim())throw Error('CSV 最多 '+limit+' 行数据。');
      if(row.length>32768)throw Error('CSV 单行过长。');
    }
  }
  const data=parseTable(text.replace(/^\uFEFF/,''),name,limit);
  if(data.total>limit)throw Error('CSV / JSON 超过 '+limit+' 行，请先分段导出。');
  const keys=data.columns.map(k=>k.trim().toLowerCase());
  if(keys.some(k=>!k)||new Set(keys).size!==keys.length)throw Error('请检查空列名或同名列。');
  return data.rows.map(r=>Object.fromEntries(data.columns.map((k,i)=>[keys[i],r[k]])));
}

export function signalData(data,name,mode='real'){
  let samples;
  if(/\.(bin|adc|raw|dat)$/i.test(name)){
    rejectPackets(data.slice(0,65536));
    const layout=binaryLayout(mode,data.byteLength,0,1,1);
    if(layout.total>maxSamples)throw Error('请指定分析区间。');
    samples=unpack(data,layout);
  }else{
    const t=parseSignalText(data,name);
    if(t.rows.length>maxSamples)throw Error('请指定分析区间。');
    samples=readColumns(t,t.i,t.q,0,t.rows.length);
  }
  if(samples.length<8)throw Error('请提供至少 8 个采样点。');
  return samples;
}

// One chirp, radix-2 FFT. Zero padding refines the axis grid only.
export function rangeSpectrum(samples,fs,slope,window='hann',sign=1,{nfft=null,removeMean=true}={}){
  if(samples.length<8||samples.length>maxSamples)throw Error('请选择 8 至 65,536 个采样点。');
  if(![fs,slope].every(x=>x>0&&x<1e8)||![1,-1].includes(sign))throw Error('采样率与斜率必须为有效正数。');
  const n=samples.length, size=nfft??2**Math.ceil(Math.log2(n));
  if(!Number.isInteger(size)||size<n||size>65536||(size&(size-1)))throw Error('FFT 长度要覆盖当前样本，并为不大于 65,536 的 2 次幂。');
  if(!['rect','hann'].includes(window))throw Error('不支持的窗函数。');
  const re=new Float64Array(size),im=new Float64Array(size);
  let mr=0,mi=0;
  if(removeMean)for(const [a,b] of samples){mr+=a/n;mi+=b/n}
  for(let i=0;i<n;i++){
    const w=window==='hann'?0.5-0.5*Math.cos(2*Math.PI*i/(n-1)):1;
    re[i]=(samples[i][0]-mr)*w;
    im[i]=(samples[i][1]-mi)*w*sign;
  }
  for(let i=1,j=0;i<size;i++){
    let bit=size>>1;
    while(j&bit){j^=bit;bit>>=1}
    j^=bit;
    if(i<j){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]]}
  }
  for(let step=2;step<=size;step*=2){
    for(let j=0;j<step/2;j++){
      const a=-2*Math.PI*j/step,co=Math.cos(a),si=Math.sin(a);
      for(let u=j;u<size;u+=step){
        const v=u+step/2,tr=co*re[v]-si*im[v],ti=si*re[v]+co*im[v];
        re[v]=re[u]-tr;im[v]=im[u]-ti;re[u]+=tr;im[u]+=ti;
      }
    }
  }
  const mags=Array.from({length:size/2},(_,i)=>Math.hypot(re[i],im[i]));
  let peak=1;
  for(let j=2;j<mags.length;j++)if(mags[j]>mags[peak])peak=j;
  const max=Math.max(mags[0],mags[peak]),df=fs*1e6/size,dr=C*df/(2*slope*1e12);
  if(!(mags[peak]>0)||!Number.isFinite(max)||!Number.isFinite(dr)||!dr||samples.every(([a,b])=>a===samples[0][0]&&b===samples[0][1]))throw Error('未检出有效交流分量，请检查数据与频率方向。');
  return {size,peak,df,dr,nominal:dr*size/n,db:mags.map(x=>20*Math.log10(Math.max(1e-6,x/max)))};
}

function asciiPCD(text){
  const lines=text.trim().split(/\r?\n/).map(s=>s.trim()).filter(s=>s&&!s.startsWith('#'));
  const data=lines.findIndex(s=>/^DATA\s/i.test(s));
  if(data<0||!/^DATA\s+ascii$/i.test(lines[data]))throw Error('仅支持 DATA ascii 的 PCD 文件。');
  const header=Object.fromEntries(lines.slice(0,data).map(l=>{const [key,...values]=l.split(/\s+/);return [key.toUpperCase(),values]}));
  const fields=header.FIELDS?.map(k=>k.toLowerCase()),rows=lines.slice(data+1);
  if(!fields||fields.length>100||new Set(fields).size!==fields.length||header.COUNT&&(header.COUNT.length!==fields.length||header.COUNT.some(x=>x!=='1')))throw Error('PCD 需要唯一的 FIELDS 和标量字段。');
  if(header.POINTS&&Number(header.POINTS[0])!==rows.length)throw Error('PCD 声明的点数与数据行数不一致。');
  if(rows.length>100000)throw Error('ASCII PCD 最多 100,000 点。');
  return rows.map(line=>{
    const values=line.split(/\s+/);
    return values.length===fields.length?Object.fromEntries(fields.map((k,i)=>[k,values[i]])):{};
  });
}

export function cloudData(text,name,limit=5000){
  if(!Number.isInteger(limit)||limit<1||limit>100000)throw Error("点云记录上限无效。");
  const rows=/\.pcd$/i.test(name)?asciiPCD(text):table(text,name,limit);
  const hasFrame=rows.some(r=>'frame' in r);
  const map=new Map(),invalidRows=[];let count=0,radius=0;
  for(const [index,r] of rows.entries()){
    if(![r.x,r.y,r.z,hasFrame?r.frame:0].every(numeric)){if(invalidRows.length<3)invalidRows.push(index+1);continue}
    const x=+r.x,y=+r.y,z=+r.z,f=hasFrame?+r.frame:0,range=Math.hypot(x,y,z);
    if(!Number.isSafeInteger(f)||f<0||!Number.isFinite(range)||range>1e8){if(invalidRows.length<3)invalidRows.push(index+1);continue}
    if(!map.has(f))map.set(f,[]);
    const point={x,y,z,range};
    if(numeric(r.speed_m_s))point.speed=+r.speed_m_s;
    if(numeric(r.snr_db))point.snr=+r.snr_db;
    if(numeric(r.simulated)&&+r.simulated===1)point.simulated=1;
    map.get(f).push(point);radius=Math.max(radius,range);count++;
  }
  if(!count)throw Error('没有有效点。请检查 x、y、z 数值及可选的非负整数 frame。');
  const frames=[...map.keys()].sort((a,b)=>a-b);
  const gaps=frames.at(-1)-frames[0]+1-frames.length;
  return {frames,map,count,skipped:rows.length-count,radius,gaps,hasFrame,invalidRows};
}

export function visibleCloudCSV(points,frame,clusters,simulated=false){
  const columns=['frame','x','y','z','range_m'];
  const metrics=[['speed','speed_m_s'],['snr','snr_dB']].filter(([key])=>points.some(p=>Number.isFinite(p[key])));
  for(const [,name] of metrics)columns.push(name);
  const markSimulation=simulated||points.some(p=>p.simulated===1);
  if(markSimulation)columns.push('simulated');
  if(clusters)columns.push('cluster_id');
  const rows=points.map((p,i)=>{
    const row=[frame,p.x,p.y,p.z,p.range];
    for(const [key] of metrics)row.push(Number.isFinite(p[key])?p[key]:'');
    if(markSimulation)row.push(simulated||p.simulated===1?1:'');
    if(clusters)row.push(clusters.labels[i]);
    return row.join(',');
  });
  return columns.join(',')+'\n'+rows.join('\n');
}
