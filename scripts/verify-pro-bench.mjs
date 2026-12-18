import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseConfig,preset,evaluateConfig,signalData,rangeSpectrum,cloudData} from '../public/RadarLab-Pro/assets/bench-data.mjs';
import {demoSignal,demoCloud} from '../public/RadarLab-Pro/assets/bench-plots.mjs';
import {parseSignalText,decodeText,readColumns,binaryLayout,unpack} from '../public/RadarLab-Pro/assets/signal-import.mjs';

const cfg=[
  '% test parameters for parsing only',
  'dfeDataOutputMode 1','channelCfg 15 3 0','adcCfg 2 1',
  'profileCfg 0 60 7 3 57 0 0 70 1 256 5209 0 0 158',
  'chirpCfg 0 0 0 0 0 0 0 1','chirpCfg 1 1 0 0 0 0 0 2','frameCfg 0 1 64 0 100 1 0'
].join('\r\n');
test('legacy TDM timing, sampling and byte budget',()=>{
  const p=parseConfig(cfg),r=evaluateConfig(p);
  assert.deepEqual([p.fs,p.chirps,p.interval,p.tx,p.rx,p.delay,p.fps],[5.209,64,128,2,4,3,10]);
  assert.ok(Math.abs(r.slope-70)<1e-10);
  assert.ok(Math.abs(p.ghz-(60+0.07*(3+128/5.209)))<1e-10);
  assert.equal(r.load,5.24288);
  assert.equal(r.busy,8.192);
  assert.ok(Math.abs(evaluateConfig(preset).resolution-4.39149108)<1e-7);
});
test('reject unsupported frames, overlap and impossible windows',()=>{
  for(const bad of [cfg.replace('Mode 1','Mode 3'),cfg.replace('7 3 57','7 18 57'),cfg.replace('1 1 0 0 0 0 0 2','1 1 0 0 0 0 0 1'),cfg+'\nprofileCfg 0'])assert.throws(()=>parseConfig(bad));
  for(const patch of [{delay:12},{tx:5},{fps:90},{samples:1.5},{fs:0}])assert.throws(()=>evaluateConfig({...preset,...patch}));
});
test('known 703.125 kHz tone and round trip distance',()=>{
  const s=rangeSpectrum(signalData(demoSignal(),'s.csv'),5,60);
  assert.equal(s.peak,36);assert.equal(s.peak*s.df,703125);
  assert.ok(Math.abs(s.peak*s.dr-1.75659643359375)<1e-8);
  assert.equal(s.db[s.peak],0);
});
test('little endian I/Q, negative frequencies and real-valued input',()=>{
  const iq=Buffer.alloc(64*4);
  for(let j=0;j<64;j++){
    iq.writeInt16LE(Math.round(1000*Math.cos(j*Math.PI/4)),4*j);
    iq.writeInt16LE(Math.round(-1000*Math.sin(j*Math.PI/4)),4*j+2);
  }
  const samples=signalData(iq.buffer,'iq.bin','iq');
  assert.deepEqual(samples[2],[0,-1000]);
  assert.equal(rangeSpectrum(samples,5,60,'rect',-1).peak,8);
  assert.equal(rangeSpectrum(samples.map(([i])=>[i,0]),5,60,'hann').peak,8);
  const short=rangeSpectrum(samples.slice(0,50),5,60,'hann',-1);
  assert.equal(short.size,64);assert.ok(short.nominal>short.dr);
});
test('do not report bogus peaks for invalid readings or DC',()=>{
  assert.throws(()=>signalData(new ArrayBuffer(17),'bad.bin'));
  assert.throws(()=>signalData('i,q\n2,0\n3,','bad.csv'));
  assert.throws(()=>rangeSpectrum(signalData(new ArrayBuffer(128),'zeros.bin'),5,60));
});
test('PCD field order, invalid points, CSV playback and frame gaps',()=>{
  const p=cloudData('FIELDS z x y\nCOUNT 1 1 1\nPOINTS 2\nDATA ascii\n0 3 4\n0 nan 1','x.pcd');
  assert.equal(p.skipped,1);assert.deepEqual(p.map.get(0)[0],{x:3,y:4,z:0,range:5});
  const j=cloudData('[{"x":2,"y":1,"z":0,"frame":4},{"x":0,"y":0,"z":1,"frame":2}]','j.json');
  assert.deepEqual(j.frames,[2,4]);assert.equal(j.gaps,1);
  assert.equal(cloudData(demoCloud(),'a.csv').frames.length,18);
  assert.throws(()=>cloudData('DATA binary','x.pcd'));
  assert.throws(()=>cloudData('x,y,z\n'+'0,0,0\n'.repeat(5001),'a.csv'));
});
test('CSV, TXT, TSV and JSON preserve the sample sequence',()=>{
  const seq=Array.from({length:16},(_,i)=>i-5);
  const expected=seq.map(v=>[v,0]);
  for(const input of [seq.join('\r\n'),seq.join(' '),'# header\n'+seq.join('\n'),'Time (s);Voltage (V)\n'+seq.map((v,i)=>i+';'+v).join('\n')]){
    assert.deepEqual(signalData(input,'x.TXT'),expected);
  }
  const tsv='时间\t实部\t虚部\n'+seq.map((v,i)=>[i,v,-v].join('\t')).join('\n');
  const decoded=decodeText(Buffer.from('\uFEFF'+tsv,'utf16le'));
  assert.deepEqual(signalData(decoded,'input.tsv'),seq.map(v=>[v,-v||0]));
  assert.deepEqual(signalData(JSON.stringify({samples:seq}),'x.json'),expected);
  assert.deepEqual(signalData(JSON.stringify(seq.map(i=>({i,q:1}))),'x.json'),seq.map(v=>[v,1]));
  assert.equal(signalData('ADC\n'+'0.01\n'.repeat(8192),'long.csv').length,8192);
});
test('ambiguous columns require explicit mapping; malformed files cannot produce a spectrum',()=>{
  const t=parseSignalText('1,2\n3,4\n5,6','x.csv');
  assert.equal(t.i,-1);
  assert.deepEqual(readColumns(t,1,0,1,2),[[4,3],[6,5]]);
  assert.throws(()=>readColumns(t,1,1,0,2));
  assert.throws(()=>signalData('frame,x,y,z\n1,2,3,4','x.csv'),/点云/);
  assert.throws(()=>signalData('i,q\n1,2\n3','x.csv'),/列数/);
  assert.throws(()=>signalData('i,q\n1,2\n3,','x.csv'),/空值/);
  const header=new Uint8Array(128);header.set([2,1,4,3,6,5,8,7]);
  assert.throws(()=>signalData(header.buffer,'uart.bin'),/串口/);
});
test('large binary windows, explicit channel, QI order, big endian and header offset',()=>{
  const b=new ArrayBuffer(4+8*70000),v=new DataView(b);
  v.setInt16(4+65536*8+4,-234,false);v.setInt16(4+65536*8+6,1024,false);
  const layout=binaryLayout('qi',b.byteLength,4,2,2);
  assert.equal(layout.total,70000);
  const start=layout.offset+65536*layout.block;
  assert.deepEqual(unpack(b.slice(start,start+8),layout,false),[[1024,-234]]);
  assert.throws(()=>binaryLayout('iq',32,0,2,3));
  assert.throws(()=>binaryLayout('iq',37,0,2,1));
});
