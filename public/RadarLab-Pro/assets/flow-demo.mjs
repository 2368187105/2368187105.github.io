import {defaultConfig as c} from './rd-core.mjs';
// A fixed 1 TX, 2 × 2 RX virtual experiment, in horizontal-then-vertical order.
// Everything downstream, including the cloud, must consume these ADC values alone.
export function demoFrame(mode='cross',frame=0){
  // Off-grid strong return leaks into a weaker target at the same speed.
  // Two compact groups of scatterers, one moving away and one approaching.
  // Their centres move one range bin in 80 ms at +/-6 Doppler bins.
  const targets=mode==='sequence'?[-1,0,1].flatMap(k=>[
    [14+frame,6+3*k,-.28+.014*k,.055,3200,.31+k],
    [48-frame,-6+3*k,.27+.012*k,.09,2900,1.57+k]
  ]):mode==='sidelobe'?[
    [22.45,-6,-.37,.088,10200,.31],
    [30,-6,.28,.165,270,1.57]
  ]:[
    // fast and slow DFT bins, x/r, z/r, peak level in ADC counts, phase
    [30,-8,-.37,.088,5800, .31],
    [30,10, .28,.165,4400,1.57],
    [45, 0,-.08,.033,mode==='weak'?50:3240,2.83]
  ];
  const channels=[],tau=2*Math.PI;
  let seed=0x35fa3+frame;
  const uniform=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)+.5)/4294967296;
  const encode=x=>Math.min(32767,Math.max(-32768,Math.round(x)))||0;
  for(let rx=0;rx<(mode==='mono'?1:4);rx++){
    const iq=new Float64Array(c.n*c.m*2);
    for(let m=0,k=0;m<c.m;m++)for(let n=0;n<c.n;n++){
      const a=uniform()*tau,b=Math.sqrt(-2*Math.log(uniform()))*920;
      let re=b*Math.cos(a),im=b*Math.sin(a);
      for(const [j,i,x,z,v,phi] of targets){
        const phase=tau*(j*n/c.n+i*m/c.m)+Math.PI*((rx&1)*x+(rx>>1)*z)+phi;
        re+=v*Math.cos(phase);im+=v*Math.sin(phase);
      }
      iq[k++]=encode(re);iq[k++]=encode(im);
    }
    channels.push(iq);
  }
  return channels;
}
export function demoBin(){
  const ch=demoFrame(),out=new ArrayBuffer(ch[0].length*ch.length*2),view=new DataView(out);
  let at=0;
  for(let k=0;k<ch[0].length;k+=2)for(const row of ch){
    view.setInt16(at,row[k],true);view.setInt16(at+2,row[k+1],true);at+=4;
  }
  return out;
}
