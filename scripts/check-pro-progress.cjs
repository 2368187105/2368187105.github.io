// Run against a local preview of public/. All fixtures are synthetic.
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.env.RADARLAB_URL||'http://127.0.0.1:8837/RadarLab-Pro/';
const raw=(name,bytes)=>({name,mimeType:'application/octet-stream',buffer:Buffer.from(bytes)});
const xyz='frame,x,y,z\n5,1,1,2\n17,-1,2,3\n18,4,0,1\n';
const profile='frame,bin_spacing_m,rp_0,rp_1,rp_2,rp_3,rp_4,rp_5,rp_6,rp_7\n5,,2,0,8,8,1,4,2,1\n17,,1,2,3,4,7,6,2,1';
async function test(browser,width){
 const mobile=width<600,errors=[];
 const p=await browser.newPage({viewport:{width,height:mobile?850:965},isMobile:mobile,hasTouch:mobile});
 p.setDefaultTimeout(5500);
 p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{if(r.method()!=='GET'||(/^https?:/.test(r.url())&&!r.url().startsWith(new URL(base).origin)))errors.push(r.url())});
 const text=sel=>p.textContent(sel),input=sel=>p.inputValue(sel),click=sel=>p.click(sel);
 const waitText=(selector,s)=>p.waitForFunction(([id,s])=>document.querySelector(id)?.textContent.includes(s),[selector,s]);
 const save=async title=>{
   await click('#bxSave');await p.fill('#bxDialog .bp-name input',title);
   await click('#bxDialog .bp-ok');await p.waitForSelector('#bxDialog',{state:'hidden'});
   await waitText('#bxResume',title);
 };
 const checkWidth=async()=>{
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   assert.ok(await p.evaluate(()=>[...document.querySelectorAll('#deskProgress,#bxResume,#bxDialog')].every(x=>x.scrollWidth<=x.clientWidth+2)));
 };
 const shot=async label=>{
   await checkWidth();
   if(process.env.PREVIEW_DIR)await p.screenshot({path:process.env.PREVIEW_DIR+'/'+label+width+'.png'});
 };
 const file=async(data,name)=>{await p.setInputFiles('#bxDialog [type=file]',raw(name,data))};
 const restore=async(data,name)=>{
   await p.reload();await click('#bxResume .bp-open');await file(data,name);
   await p.waitForSelector('#bxDialog',{state:'hidden'});
 };
 await p.goto(base+'#bench/config');
 await p.fill('#cfg-bw','3');await click('#cfgPin');await p.fill('#cfg-bw','3.6');
 await save('带宽对比');await p.goto(base);await p.reload();
 assert.equal(await p.isVisible('#deskProgress'),false);
 await click('#deskContinue');await click('#deskProgress .bp-open');await click('#bxDialog .bp-ok');await p.waitForSelector('#cfgTable');
 assert.equal(await input('#cfg-bw'),'3.6');await click('#cfgRestore');assert.equal(await input('#cfg-bw'),'3');
 await click('.bx-tabs a[href="#bench/fft"]');
 await p.selectOption('#fftWindow','rect');await p.fill('#fftSlope','72');
 await save('示例 FFT');await p.reload();await click('#bxResume .bp-open');await click('#bxDialog .bp-ok');
 assert.equal(await input('#fftWindow'),'rect');assert.equal(await input('#fftSlope'),'72');
 await p.setInputFiles('#fftFile',raw('lab-private.csv',xyz));await p.waitForSelector('#recCloud');
 await save('分布');await restore(xyz,'renamed.csv');await p.waitForSelector('#recCloud');
 await click('#recCloud');await p.waitForSelector('#cloudPlot');await waitText('#cloudInfo','renamed.csv');
 await p.fill('#cloudFrame','1');await click('#cloudTop');await click('#cloudPlus');
 await p.fill('#cloudLimit','940');await p.selectOption('#cloudGrid','0.2');
 const image=()=>p.locator('#cloudPlot').evaluate(el=>el.toDataURL());
 const before=await image();await save('走廊复测');
 const local=await p.evaluate(()=>JSON.stringify(localStorage));
 assert.ok(!local.includes('renamed.csv')&&!local.includes('lab-private.csv')&&!local.includes('frame,x,y,z'));
 await p.reload();await click('#bxResume .bp-open');await shot('check');
 const initial=await text('#cloudInfo');
 await file(xyz.replace('17,','16,'),'renamed.csv');
 await waitText('#bxDialog [role=alert]','不一致');assert.equal(await text('#cloudInfo'),initial);
 await file(xyz,'another.csv');await waitText('#cloudInfo','another.csv');
 assert.equal(await input('#cloudFrame'),'1');assert.equal(await input('#cloudGrid'),'0.2');assert.equal(await input('#cloudLimit'),'940');
 assert.match(await text('#cloudStats'),/17/);assert.equal(await image(),before);
 await p.evaluate(()=>scrollTo(0,0));await shot('cloud-restored');
 await click('.bx-tabs a[href="#bench/fft"]');
 await p.setInputFiles('#fftFile',raw('test.csv',profile));await p.waitForSelector('#recNext');
 await click('#recNext');await p.selectOption('#recUnits','custom');await p.fill('#recSpacing','0.25');
 await save('距离谱复查');await restore(profile,'test.csv');
 assert.equal(await input('#recFrame'),'1');assert.equal(await input('#recSpacing'),'0.25');assert.match(await text('#recStats'),/17/);
 await click('.nav [data-tab="overview"]');await p.evaluate(()=>scrollTo(0,0));await p.waitForTimeout(325);await shot('home-progress');
 assert.equal(await p.isVisible('#deskActivity'),false);
 assert.equal(await text('#deskContinue small'),'3');
 await click('#deskContinue');await shot('open-progress');
 assert.equal(await p.locator('#deskProgress .bp-row').count(),3);
 await click('#deskVisits button');await p.waitForSelector('#deskVisits',{state:'hidden'});
 assert.equal(await p.locator('#deskProgress .bp-row').count(),3);
 if(width>600){
   await p.goto(base+'#bench/fft');
   const table=['t,I,Q',...Array.from({length:64},(_,i)=>[i,Math.sin(i),Math.cos(i)].join(','))].join('\n');
   await p.setInputFiles('#fftFile',raw('iq.txt',table));await p.waitForSelector('#fftColumns');
   await p.fill('#fftCount','32');await p.fill('#fftStart','7');await p.selectOption('#fftSign','-1');await p.fill('#fftFs','6');
   await save('采样区间');const stats=await text('#fftStats');await restore(table,'iq.txt');
   assert.equal(await input('#fftStart'),'7');assert.equal(await input('#fftSign'),'-1');assert.equal(await text('#fftStats'),stats);
   const buf=Buffer.alloc(8192);for(let i=0;i<4096;i++)buf.writeInt16BE(Math.round(400*Math.cos(i*.3)),i*2);
   await p.setInputFiles('#fftFile',raw('capture.raw',buf));await p.waitForSelector('#fftBinary');
   await p.selectOption('#fftMode','qi');await p.selectOption('#fftEndian','be');
   await p.fill('#fftChannels','2');await p.fill('#fftChannel','2');await p.fill('#fftCount','256');await p.fill('#fftStart','33');
   await p.waitForFunction(()=>!document.querySelector('#fftExport').disabled);
   await save('原始信号');const expected=await text('#fftStats');await restore(buf,'capture.raw');
   for(const [id,v] of Object.entries({Mode:'qi',Endian:'be',Channels:'2',Channel:'2',Count:'256',Start:'33'}))assert.equal(await input('#fft'+id),v);
   assert.equal(await text('#fftStats'),expected);
 }
 if(mobile){
   await click('#deskProgress button[aria-label$="三维点云"]');
   await file(xyz,'from-home.csv');await waitText('#cloudInfo','from-home.csv');
   assert.equal(await input('#cloudFrame'),'1');
 }else await click('.bx-tabs a[href="#bench/cloud"]');
 await click('#bxResume .bp-forget');await click('#bxDialog .bp-ok');
 assert.equal(await p.locator('#bxResume').isVisible(),false);
 await p.evaluate(()=>localStorage.setItem('radarlab-pro-progress-v1/cloud','bad data'));
 await p.reload();await p.waitForSelector('#cloudPlot');assert.equal(await p.locator('#bxResume').isVisible(),false);
 assert.deepEqual(errors,[]);await p.close();console.log('Progress OK',width);
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
 try{for(const width of (process.env.WIDTHS||'1440,390,320').split(',').map(Number))await test(browser,width)}
 finally{await browser.close()}
})().catch(e=>{console.error(e.stack.slice(0,1200));process.exitCode=1});

