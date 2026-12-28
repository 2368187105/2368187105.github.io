import {defaultConfig, validateConfig} from './rd-core.mjs?v=2';

// Compare the original I/Q values before windowing or clutter removal.
// Exact equality can also occur in ideal simulations, so it is not proof of lost data.
export function iqHealth(channels, cfg=defaultConfig, {binary=false}={}) {
  validateConfig(cfg);
  const {n,m}=cfg, count=channels?.length, stride=2*n;
  if (!Array.isArray(channels) || ![1,4].includes(count))
    throw Error('请提供 1 或 4 个接收通道。');
  const facts=[], issues=[];
  const fact=(label,value)=>facts.push({label,value:String(value)});
  const tell=(level,text)=>issues.push({level,text});
  const zeros=[], flat=[], fixed=[], blanks=[], rails=[], levels=[];
  const same=new Uint8Array(m).fill(1), active=new Uint8Array(m);
  let peak=0, emptySamples=0;

  for (const [r,iq] of channels.entries()) {
    const name='RX'+r;
    if (!(iq instanceof Float64Array) || iq.length!==stride*m)
      throw Error(name+' 的采样长度与当前参数不符。');
    let max=0, changedI=false, changedQ=false, hits=0, firstBlank=0, missing=0;
    for (let row=0,k=0;row<m;row++) {
      let nonzero=false;
      for (let j=0;j<n;j++,k+=2) {
        const i=iq[k], q=iq[k+1];
        if (!Number.isFinite(i) || !Number.isFinite(q))
          throw Error(name+' 第 '+(row+1)+' 条 chirp 第 '+(j+1)+' 点含无效值。');
        if (i===0 && q===0) emptySamples++;
        else nonzero=true;
        if (binary) {
          if (i===32767 || i===-32768) hits++;
          if (q===32767 || q===-32768) hits++;
        }
        if (i!==iq[0]) changedI=true;
        if (q!==iq[1]) changedQ=true;
        if (row && same[row] && (i!==iq[k-stride] || q!==iq[k-stride+1])) same[row]=0;
        max=Math.max(max,Math.abs(i),Math.abs(q));
      }
      if (nonzero) active[row]=1;
      else {
        if (!missing) firstBlank=row+1;
        missing++;
      }
    }
    peak=Math.max(peak,max);
    if (!max) { zeros.push(name); continue; }
    if (!changedI && !changedQ) flat.push(name);
    else if (!changedI || !changedQ) fixed.push(name+' 的 '+(changedI?'Q':'I'));
    if (missing) blanks.push(name+' 有 '+missing+' 条全零（首条在第 '+firstBlank+' 条）');
    if (hits) rails.push({name,hits});

    // Scale each receiver separately to avoid squaring extreme CSV values.
    let power=0;
    for (let k=0;k<iq.length;k++) power+=(iq[k]/max)**2;
    levels.push({name,db:20*Math.log10(max)+10*Math.log10(power/(n*m))});
  }

  fact('I/Q 分量峰值',peak>=1e5 || (peak>0 && peak<1e-3) ? peak.toExponential(3) : Number(peak.toPrecision(5)));
  fact('全零复数样本',emptySamples+' / '+(count*n*m));
  if (zeros.length)
    tell('warn',zeros.join('、')+' 全为零，请核对接收通道和解包顺序。');
  if (flat.length)
    tell('warn',flat.join('、')+' 的 I 和 Q 均为常量，请检查采集输出。');
  if (fixed.length)
    tell('info',fixed.join('、')+' 分量固定不变，请确认输入是否为复数采样。');
  if (blanks.length)
    tell('warn',blanks.join('，')+'。请核对原文件中对应的 chirp。');
  if (rails.length) {
    const details=rails.map(v=>v.name+' 有 '+v.hits+' 个分量').join('，');
    // A 1% hit rate in any receiver elevates this from a notice to a warning.
    const frequent=rails.some(v=>v.hits>=stride*m*0.01);
    tell(frequent?'warn':'info',details+' 达到 int16 上下限之一。'+
      (frequent?'存在削顶风险，请核对接收增益。':'仅凭极值无法确认削顶。'));
  }
  if (zeros.length+flat.length<count) {
    let repeats=0, first=0;
    for (let j=1;j<m;j++) if (same[j] && active[j]) {
      if (!repeats) first=j+1;
      repeats++;
    }
    fact('相邻重复 chirp',repeats+' 对');
    if (repeats)
      tell('info',repeats===m-1?'所有 chirp 逐点相同，去静态后将没有信号。':
        '第 '+first+' 条 chirp 与上一条逐点相同。请核对原始记录，静态仿真也可能重复。');
  }
  if (levels.length===count && count>1) {
    levels.sort((a,b)=>a.db-b.db);
    const low=levels[0], high=levels[count-1], gap=high.db-low.db;
    fact('通道 RMS 最大差',gap.toFixed(1)+' dB');
    if (gap>=20)
      tell('warn',high.name+' 与 '+low.name+' 的整帧均方根幅度相差 '+gap.toFixed(1)+' dB，请检查各通道的增益和标定。');
  }
  return {summary:count+' RX · '+m+' 条 chirp × '+n+' 点',facts,issues};
}
