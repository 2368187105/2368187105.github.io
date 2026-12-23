import {samplesCSV,spectrumPython} from './spectrum-python.mjs?v=1';

// ZIP store mode. The 65,536-sample limit keeps these 2–3 files well below
// ZIP32 limits. File names are fixed ASCII, contents are always UTF-8.
const table=Uint32Array.from({length:256},(_,n)=>{
  for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0);
  return n;
});
function crc32(bytes){
  let crc=0xffffffff;
  for(const b of bytes)crc=(crc>>>8)^table[(crc^b)&255];
  return (crc^0xffffffff)>>>0;
}

function zip(files){
  const encoder=new TextEncoder(),local=[],central=[];
  let offset=0,centralSize=0;
  for(const [filename,text] of files){
    const name=encoder.encode(filename),data=encoder.encode(text);
    const header=new DataView(new ArrayBuffer(30));
    header.setUint32(0,0x04034b50,true);
    header.setUint16(4,10,true); // minimum ZIP version 1.0
    header.setUint16(12,0x21,true); // DOS date 1980-01-01, no local timestamps
    header.setUint32(14,crc32(data),true);
    header.setUint32(18,data.length,true);
    header.setUint32(22,data.length,true);
    header.setUint16(26,name.length,true);
    local.push(header,name,data);

    const entry=new DataView(new ArrayBuffer(46));
    entry.setUint32(0,0x02014b50,true);
    entry.setUint16(4,20,true);
    // The version-needed through extra-length fields match the local header.
    new Uint8Array(entry.buffer).set(new Uint8Array(header.buffer,4),6);
    entry.setUint32(42,offset,true);
    central.push(entry,name);
    centralSize+=entry.byteLength+name.length;
    offset+=header.byteLength+name.length+data.length;
  }
  const end=new DataView(new ArrayBuffer(22));
  end.setUint32(0,0x06054b50,true);
  end.setUint16(8,files.length,true);
  end.setUint16(10,files.length,true);
  end.setUint32(12,centralSize,true);
  end.setUint32(16,offset,true);
  return new Blob([...local,...central,end],{type:'application/zip'});
}

export function spectrumPack(samples,options,reference=null){
  const csv=samplesCSV(samples);
  if([options,reference].some(o=>o?.nfft!=null&&o.nfft<samples.length))
    throw Error('FFT 点数不能小于当前样本数。');
  const files=[
    ['radarlab_spectrum.py',spectrumPython(options)],
    ['radarlab_samples.csv',csv]
  ];
  if(reference!==null)files.push(['radarlab_reference.py',spectrumPython(reference,true)]);
  return zip(files);
}
