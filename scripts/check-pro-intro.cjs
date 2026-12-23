// Exercise the first week in a disposable browser context. No actual lab files are required.
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.env.RADARLAB_URL||'http://127.0.0.1:8843/RadarLab-Pro/';
async function run(browser,width){
  const p=await browser.newPage({viewport:{width,height:900},isMobile:width<600,hasTouch:width<600});
  p.setDefaultTimeout(15000);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
  p.on('dialog',async d=>{errors.push(d.message());await d.dismiss()});
  const get=s=>p.locator(s);
  const click=s=>get(s).click();
  const see=s=>get(s).waitFor({state:'visible'});
  const text=(s,t)=>p.waitForFunction(([s,t])=>document.querySelector(s)?.textContent.includes(t),[s,t]);
  const fits=async()=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),p.url()+' overflow');
  const progress=async n=>{await text('#weekCount',n+' / 7');assert.equal(await get('#weekProgress').getAttribute('value'),String(n))};
  const day=async n=>{await see('#weekDays a:nth-child('+n+')[aria-current="step"]');await fits()};
  const check=async n=>{
    const a=[2,3,1,2,3,1,2][n-1];
    await click('.fw-choices button:nth-child('+(a===1?2:1)+')');
    await see('#weekAnswer.fw-try');assert.ok(await get('#weekSave').isHidden());
    await click('.fw-choices button:nth-child('+a+')');
    await see('#weekAnswer.fw-good');await progress(n-1);
    await click('#weekSave');await see('#weekNext');await progress(n);await fits();
    await click('#weekNext');
  };
  await p.goto(base);
  await see('#weekStart');await fits();
  for(const [q,href] of [
    ['雷达怎么测距离？','#teaching/range'],['雷达怎么测速','#teaching/doppler'],
    ['点云是什么','#glossary/glossary-term-51'],['两个目标为什么分不开','./lessons/fmcw.html#lab'],
    ['没有开发板能学吗','#roadmap']
  ]){
    await get('#hubSearch').fill(q);
    await get('.ds-item').first().waitFor({state:'visible'});
    assert.equal(await get('.ds-item').first().getAttribute('href'),href,q);
  }
  await get('#hubSearch').fill('znNoSuchTopic765');
  await text('#deskResults','没有匹配');await get('#hubSearch').fill('');
  await click('#weekStart');await day(1);await progress(0);
  await click('[data-meters="5"]');await text('#weekEstimate','4.95');
  await click('[data-meters="8"]');await text('#weekEstimate','7.94');
  await check(1);await day(2);
  await p.reload();await day(2);await progress(1);
  await click('.fw-lab .fw-action');await see('#labStats > :first-child');
  assert.ok(await get('#challengeDone').isHidden());
  for(const i of [0,1,2,3]){
    await click('[data-trial="'+i+'"]');
    await text('#challengeResult',i===2?'两个主峰分开了':'1 个主峰');
    assert.equal(await get('#challengeDone').isVisible(),i>=2);
    await fits();
  }
  await click('#challengeDone a');await day(2);await check(2);
  for(const n of [3,4,5,6,7]){
    await day(n);await click('.fw-lab .fw-action');await see('.fw-return');
    await see(['#dopplerResult','#hubAoaOut','#hubCfarOut','#clReport','#fftPlot'][n-3]);
    if(n===6){await text('#clReport','1 个簇');await click('#clNarrow');await text('#clReport','2 个簇')}
    await fits();await click('.fw-return');await day(n);await check(n);
  }
  await see('#advancedPlan');
  assert.equal(await get('.fw-step a').count(),7);
  assert.equal(await get('#roadmapList :checked').count(),0);
  await get('#roadmapList input').first().check();
  await click('#weekTab');await day(1);await progress(7);
  await click('#weekReview');await progress(6);
  await click('[data-tab="overview"]');await see('#weekStart');
  assert.equal(await get('#weekStart').getAttribute('href'),'#roadmap/1');
  await p.reload();await click('#weekStart');await day(1);await progress(6);
  await click('#researchTab');await see('#advancedPlan');assert.equal(await get('#roadmapList :checked').count(),1);
  await fits();assert.deepEqual(errors,[]);
  console.log('Intro OK',width);
  await p.close();
}
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try{for(const width of (process.env.WIDTHS||'1280,390,320').split(',').map(Number))await run(b,width)}
  finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)});
