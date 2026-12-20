// The supported SDK 3.6 OOB format stores the zero-Doppler range profile as TLV 2.
// Keep the firmware's unsigned values in their native units.
const sync=[2,1,4,3,6,5,8,7];
export function packetStart(bytes,from=0){
  const a=new Uint8Array(bytes);
  for(let j=a.indexOf(2,from);j>=0;j=a.indexOf(2,j+1)){
    if(sync.every((v,k)=>a[j+k]===v))return j;
  }
  return -1;
}
export function uartProfile(bytes){
  const v=new DataView(bytes),u=i=>v.getUint32(i,true);
  let at=packetStart(bytes),skipped=0,rejected=0,other=false;
  const frames=[];
  while(at>=0){
    const next=()=>{
      rejected++;
      return packetStart(bytes,at+8);
    };
    if(at+40>v.byteLength){rejected++;break}
    if((u(at+8)>>>16)!==0x0306){other=true;at=next();continue}
    const length=u(at+12),end=at+length,number=u(at+20),count=u(at+32);
    if(length<40||end>v.byteLength||length%32||count>128||40+8*count>length){at=next();continue}
    let off=at+40,record=null,valid=true;
    for(let i=0;i<count;i++){
      if(off+8>end){valid=false;break}
      const kind=u(off),n=u(off+4);off+=8;
      if(off+n>end){valid=false;break}
      if(kind===2){
        if(record||n<16||n>32768||n%2){valid=false;break}
        record={number,values:Array.from({length:n/2},(_,k)=>v.getUint16(off+2*k,true))};
      }
      off+=n;
    }
    if(!valid||Math.ceil((off-at)/32)*32!==length){at=next();continue}
    if(record)frames.push(record);else skipped++;
    at=packetStart(bytes,end);
  }
  if(!frames.length)throw Error(other?'此串口协议不在支持范围内。请使用 TI SDK 3.6 OOB 的距离谱记录，或将点云 CSV 拖入此页。':'没有读到完整的 TLV 2 距离谱。请检查文件是否截断或未开启距离谱输出。');
  return {frames,spacing:null,skipped,rejected};
}

export function profileCSV(text){
  if(!/^\uFEFF?frame,bin_spacing_m,rp_0,/i.test(text))return null;
  const [header,...lines]=text.trim().split(/\r?\n/);
  const cols=header.split(',').slice(2);
  if(!lines.length||cols.length<8||cols.length>16384||cols.some((x,i)=>x!=='rp_'+i))throw Error('距离谱表头或数据不完整。');
  let spacing;
  const frames=lines.map((line,i)=>{
    const [f,s,...data]=line.split(',');
    if(data.length!==cols.length||!/^\d+$/.test(f)||!Number.isSafeInteger(+f)||
        (s!==''&&(!Number.isFinite(+s)||+s<=0))||data.some(x=>!/^\d+$/.test(x)||+x>65535)){
      throw Error(`距离谱第 ${i+1} 帧存在无效数值。`);
    }
    const step=s===''?null:+s;
    if(i>0&&step!==spacing)throw Error('距离单元间隔不一致，请分组读取。');
    spacing=step;
    return {number:+f,values:data.map(Number)};
  });
  return {frames,spacing,rejected:0,skipped:0};
}

export function distanceCounts(cloud){
  const step=Math.max(1,Math.ceil(cloud.radius/25))/10;
  const values=Array(Math.floor(cloud.radius/step)+1).fill(0);
  for(const frame of cloud.map.values()){
    for(const p of frame)values[Math.floor(p.range/step)]++;
  }
  return {step,values};
}
