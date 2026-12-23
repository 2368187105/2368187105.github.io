// Run with node scripts/check-spectrum-python.mjs. Uses only Node and Python 3.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,readFileSync,readdirSync,unlinkSync,rmdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {rangeSpectrum} from '../public/RadarLab-Pro/assets/bench-data.mjs';
import {fmcwSpectrum} from '../public/RadarLab-Pro/assets/fmcw-lesson.mjs';
import {samplesCSV,spectrumPython} from '../public/RadarLab-Pro/assets/spectrum-python.mjs';
import {spectrumPack} from '../public/RadarLab-Pro/assets/spectrum-pack.mjs';

const dir=mkdtempSync(join(tmpdir(),'radarlab-spectrum-'));
const input=join(dir,'radarlab_samples.csv'),script=join(dir,'radarlab_spectrum.py');
const python=process.env.PYTHON||(process.platform==='win32'?'python':'python3');
const execute=(...args)=>spawnSync(python,['-X','utf8',...args],{encoding:'utf8',timeout:20000});
const run=(...args)=>execute(script,...args);
let trials=0,total=0,errBench=0,errLesson=0;

function check(raw,options,lesson=null,rename=false){
  const pairs=Array.from(raw,x=>typeof x==='number'?[x,0]:x);
  const {fs,slope,window,sign=1}=options;
  const expected=rangeSpectrum(pairs,fs,slope,window,sign,options);
  const path=rename?join(dir,'自选 samples.csv'):input;
  writeFileSync(script,spectrumPython(options));
  writeFileSync(path,(rename?'\uFEFF':'')+samplesCSV(raw));
  const result=rename?run(path):run();
  assert.equal(result.status,0,String(result.error||result.stderr));
  assert.ok(result.stdout.includes('bin='+expected.peak+' '),result.stdout);
  const name='radarlab_spectrum'+(trials?'_'+trials:'')+'.csv';
  const lines=readFileSync(join(dir,name),'utf8').trim().split(/\r?\n/);
  assert.equal(lines.shift(),'bin,beat_Hz,range_m,relative_dB');
  assert.equal(lines.length,expected.db.length);
  if(lesson)assert.equal(lines.length,lesson.spectrum.length);
  lines.forEach((line,k)=>{
    const [bin,beat,range,db]=line.split(',').map(Number);
    assert.equal(bin,k);
    assert.ok(Math.abs(beat-sign*k*expected.df)<1e-7);
    assert.ok(Math.abs(range-k*expected.dr)<1e-9);
    errBench=Math.max(errBench,Math.abs(db-expected.db[k]));
    if(lesson){
      assert.ok(Math.abs(range-lesson.spectrum[k].r)<1e-10);
      errLesson=Math.max(errLesson,Math.abs(db-lesson.spectrum[k].db));
    }
  });
  trials++;total+=lines.length;
}

async function checkPack(raw,options,reference=null){
  const out=mkdtempSync(join(tmpdir(),'radarlab-unzip-'));
  try{
    const blob=spectrumPack(raw,options,reference);
    assert.equal(blob.type,'application/zip');
    const archive=join(dir,'test.zip');
    writeFileSync(archive,new Uint8Array(await blob.arrayBuffer()));
    const names=['radarlab_spectrum.py','radarlab_samples.csv'];
    if(reference)names.push('radarlab_reference.py');
    const unzip=execute('-c',`import sys, zipfile
with zipfile.ZipFile(sys.argv[1]) as z:
    assert z.namelist() == sys.argv[3:]
    assert z.testzip() is None
    z.extractall(sys.argv[2])`,archive,out,...names);
    assert.equal(unzip.status,0,String(unzip.error||unzip.stderr));
    assert.equal(readFileSync(join(out,names[1]),'utf8'),samplesCSV(raw));
    for(const [stem,cfg] of [['radarlab_spectrum',options],['radarlab_reference',reference]]){
      if(!cfg)continue;
      const expected=rangeSpectrum(raw,cfg.fs,cfg.slope,cfg.window,cfg.sign,cfg);
      const run=execute(join(out,stem+'.py'));
      assert.equal(run.status,0,String(run.error||run.stderr));
      assert.ok(run.stdout.includes('bin='+expected.peak+' '),run.stdout);
      const csv=readFileSync(join(out,stem+'.csv'),'utf8').trim().split(/\r?\n/).slice(1);
      assert.equal(csv.length,expected.db.length);
      csv.forEach((line,k)=>{
        const [bin,beat,range,db]=line.split(',').map(Number);
        assert.equal(bin,k);
        assert.ok(Math.abs(beat-(cfg.sign??1)*k*expected.df)<1e-7);
        assert.ok(Math.abs(range-k*expected.dr)<1e-9);
        assert.ok(Math.abs(db-expected.db[k])<1e-7);
      });
    }
  }finally{
    for(const f of readdirSync(out))unlinkSync(join(out,f));
    rmdirSync(out);
  }
}

try{
  const config={fs:5,slope:60.25};
  check(Float64Array.from({length:171},(_,k)=>1.4+Math.cos(k*1.7)),config);
  check(Array.from({length:257},(_,k)=>[2+Math.cos(.81*k),-3-Math.sin(.81*k)]),
    {...config,window:'rect',sign:-1},null,true);
  check([10,11,14,8,7,5,6,8],{...config,removeMean:false,window:'rect'});
  check(Array.from({length:65536},(_,k)=>[Math.sin(.5*k),-Math.cos(.5*k)]),config);

  // Generate the exact two unwindowed tones used by the four course trials.
  for(const [bw,nfft,window] of [[1,256,'rect'],[1,1024,'rect'],[4,1024,'rect'],[4,1024,'hann']]){
    const lesson=fmcwSpectrum(bw,6,nfft,window);
    const samples=Array.from({length:256},(_,k)=>{
      const [a,b]=lesson.freqs.map((f,j)=>2*Math.PI*f*k/(256/40e-6)+j*Math.PI/3);
      return [Math.cos(a)+.8*Math.cos(b),Math.sin(a)+.8*Math.sin(b)];
    });
    check(samples,{fs:6.4,slope:25*bw,window,nfft,removeMean:false},lesson);
  }
  assert.ok(errBench<1e-7,'bench dB '+errBench);
  assert.ok(errLesson<1e-6,'lesson dB '+errLesson);
  for(const options of [{fs:Infinity},{slope:0},{window:'"\nprint(1)'},{nfft:99},{sign:0},{removeMean:'false'}])
    assert.throws(()=>spectrumPython({...config,...options}));
  assert.throws(()=>samplesCSV([1,2,3,4,5,6,7,NaN]));
  writeFileSync(script,spectrumPython(config));
  for(const csv of ['bin,relative_dB\n0,1\n','i,q\nNaN,0\n',samplesCSV(Array(8).fill(1))]){
    writeFileSync(input,csv);
    const result=run();
    assert.notEqual(result.status,0);
    assert.match(result.stderr,/无法复现距离谱/);
  }
  const iq=Array.from({length:257},(_,k)=>[3+Math.cos(k*.8),2-Math.sin(k*.8)]);
  const current={...config,sign:-1};
  await checkPack(iq,current);
  await checkPack(iq,current,{...current,window:'rect',nfft:1024,removeMean:false});
  assert.throws(()=>spectrumPack(iq,current,{...current,nfft:256}));
  console.log({trials,total,errBench,errLesson,zipPacks:2});
}finally{
  for(const f of readdirSync(dir))unlinkSync(join(dir,f));
  rmdirSync(dir);
}
