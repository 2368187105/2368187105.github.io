// Exercise course → analysis → workbook in a disposable browser, using synthetic data only.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
const base=process.env.RADARLAB_URL||'http://127.0.0.1:8837/RadarLab-Pro/';
async function exercise(browser,width){
  const page=await browser.newPage({viewport:{width,height:915},isMobile:width<600,hasTouch:width<600});
  const errors=[];
  page.setDefaultTimeout(20000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('dialog',async d=>{errors.push(d.message());await d.dismiss()});
  page.on('request',r=>{if(r.method()!=='GET'||/^https?:/.test(r.url())&&new URL(r.url()).origin!==new URL(base).origin)errors.push(r.url())});
  const get=s=>page.locator(s),wait=s=>get(s).waitFor({state:'visible'}),click=s=>get(s).click();
  const text=(s,t)=>page.waitForFunction(([s,t])=>document.querySelector(s)?.textContent.includes(t),[s,t]);
  const check=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  const save=async name=>{
    await click('#bxSave');await get('#bxDialog .bp-name input').fill(name);
    await click('#bxDialog .bp-ok');await text('#bxResume',name);
  };
  const resume=async()=>{
    await page.goto(base+'#overview');await click('#deskContinue');await click('#deskProgress .bp-row:first-of-type .bp-open');
    await click('#bxDialog .bp-ok');await text('#bxNotice','已恢复');
  };
  const draft=async btn=>{
    await click(btn);await wait('#experiments.active #experimentForm');
    await check();
    return JSON.parse(await get('#experimentForm [name=parameters]').inputValue());
  };
  const download=async sel=>{
    const [item]=await Promise.all([page.waitForEvent('download'),click(sel)]);
    return fs.readFileSync(await item.path());
  };
  await page.goto(base+'lessons/fmcw.html#lab');await wait('#labStats > :first-child');
  await click('[data-trial="2"]');await click('#openSpectrum');await wait('#fftCase');
  await text('#fftStats','3.75');
  assert.equal(await get('#fftSlope').inputValue(),'100');
  assert.equal(await get('#fftMean').inputValue(),'off');
  assert.equal(await get('#fftNfft').inputValue(),'1024');
  await click('#fftPin');await get('#fftWindow').selectOption('hann');
  await text('#fftCompare','矩形窗');await text('#fftCompare','Hann');
  assert.ok((await get('#fftBack').getAttribute('href')).includes('win=hann'));
  await check();
  const pkg=await download('#fftPython');
  for(const name of ['radarlab_spectrum.py','radarlab_samples.csv','radarlab_reference.py'])assert.ok(pkg.includes(name));
  await save('双目标 Hann');
  const fft=await draft('#fftNoteBtn');assert.equal(fft.reference.window,'rect');assert.equal(fft.options.window,'hann');
  assert.equal(fft.peakBin,109);assert.equal(fft.samples,256);
  await get('#experimentForm [name=results]').fill('同一组数据的两种窗函数');
  await click('#experimentSave');await text('#experimentList','同一组数据');
  await page.reload();await text('#experimentList','同一组数据');
  await resume();await wait('#fftCase');assert.equal(await get('#fftWindow').inputValue(),'hann');
  await click('#fftBack');await wait('#labStats > :first-child');assert.equal(await get('#window').inputValue(),'hann');
  await page.goto(base+'#overview');await get('#hubSearch').fill('DBSCAN');
  await click('.ds-item[href="#bench/cloud?lab=pair"]');await text('#clReport','1 个簇');
  await page.reload();await text('#clReport','1 个簇');
  assert.equal(new URL(page.url()).hash,'#bench/cloud?lab=pair');
  await click('#cloudDemo');await text('#cloudInfo','示例.csv');
  assert.equal(new URL(page.url()).hash,'#bench/cloud');
  await page.goto(base+'#bench/cloud?lab=pair');await text('#clReport','1 个簇');
  await get('#cloudFile').setInputFiles({name:'changed.csv',mimeType:'text/csv',buffer:Buffer.from('frame,x,y,z\n1,1,1,1\n1,2,2,2\n')});
  await text('#cloudInfo','changed.csv');
  assert.equal(new URL(page.url()).hash,'#bench/cloud');
  await page.reload();await wait('#clPair');await click('#clPair');await wait('#clNarrow');await text('#clReport','1 个簇');
  await click('#clNarrow');await text('#clReport','2 个簇');await check();
  const cloud=(await download('#cloudExport')).toString().trim().split(/\r?\n/);
  assert.equal(cloud.length,31);assert.equal(cloud.filter(l=>l.endsWith(',-1')).length,2);
  await save('双目标点云');const note=await draft('#cloudNote');assert.equal(note.dbscanXY.groups,2);
  await click('#experimentCancel');await page.reload();await resume();await wait('#clReport');await text('#clReport','2 个簇');
  await page.goto(base+'#bench/config');await wait('#cfgNote');const cfg=await draft('#cfgNote');assert.ok(cfg.baseline.bw>0);
  await click('#experimentCancel');await page.goto(base+'#bench/fft');
  const upload=txt=>page.setInputFiles('#fftFile',{name:'private-demo.csv',mimeType:'text/csv',buffer:Buffer.from(txt)});
  await upload('frame,x,y,z\n6,1,0,0\n6,2,0,0\n');await text('#recTitle','检测点距离分布');
  assert.equal((await draft('#recNoteBtn')).count,2);
  await click('#experimentCancel');await page.goto(base+'#bench/fft');
  await upload('frame,bin_spacing_m,rp_0,rp_1,rp_2,rp_3,rp_4,rp_5,rp_6,rp_7\n5,,2,0,8,8,1,4,2,1\n17,,1,2,3,4,7,6,2,1');
  await click('#recNext');assert.equal((await draft('#recNoteBtn')).number,17);
  await click('#experimentCancel');await page.goto(base+'#bench/fft');
  await upload('i,q\n'+Array.from({length:128},(_,k)=>Math.cos(k)+','+Math.sin(k)).join('\n'));
  await wait('#fftColumns');await wait('#fftPlot');assert.equal(await get('#fftNfft').inputValue(),'auto');
  await get('#fftNfft').selectOption('512');await click('#fftPin');await get('#fftNfft').selectOption('1024');await text('#fftCompare','512');
  assert.ok((await download('#fftPython')).includes('radarlab_reference.py'));
  const sample=await draft('#fftNoteBtn');assert.equal(sample.options.nfft,1024);assert.equal(sample.reference.nfft,512);
  assert.ok(!JSON.stringify(sample).includes('private-demo'));
  assert.deepEqual(errors,[]);await page.close();console.log('Case workflow OK',width);
}
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});try{
 for(const width of (process.env.WIDTHS||'1440,390,320').split(',').map(Number))await exercise(browser,width);
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
