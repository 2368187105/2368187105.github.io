// Run against a local static server after preparing KaTeX assets.
// PLAYWRIGHT_MODULE must point to the installed playwright module.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.env.RADARLAB_URL||'http://127.0.0.1:8765/SJTU-MmWave-RadarLab/';
const topics=['fmcw','doppler','aoa','cfar','capon-music','radar-maps','multipath','vital-signs','registration','slam-backend','ego-velocity','heatmap-mapping','multimodal','reproduction','radar-features','superresolution','autonomous-slam','active-vital'];
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
const failures=[];
async function inspect(page,label){
  const v=await page.evaluate(()=>{
    const visible=e=>e.getClientRects().length>0&&getComputedStyle(e).display!=='none';
    return {viewport:innerWidth,doc:document.documentElement.scrollWidth,tables:[...document.querySelectorAll('table')].filter(visible).map(t=>({wrapped:!!t.closest('.tablewrap'),width:t.closest('.tablewrap')?.getBoundingClientRect().width})),empty:[...document.querySelectorAll('figure>svg')].filter(e=>visible(e)&&!e.childElementCount&&!e.parentElement.querySelector('.media-wait:not([hidden])')).map(e=>e.id||'unnamed'),media:[...document.querySelectorAll('figure>svg,figure>canvas')].filter(visible).map(e=>({id:e.id,w:e.getBoundingClientRect().width,h:e.getBoundingClientRect().height})),videos:document.querySelectorAll('.video-resource').length};
  });
  if(v.doc>v.viewport+3)failures.push(label+' document overflow '+v.doc+' > '+v.viewport);
  if(v.tables.some(t=>!t.wrapped||t.width>v.viewport+3))failures.push(label+' uncontained table');
  if(v.empty.length)failures.push(label+' unexplained empty SVG '+v.empty.join(', '));
  if(v.media.some(m=>m.w>v.viewport+3||m.w<1||m.h<1))failures.push(label+' invalid media size '+JSON.stringify(v.media.filter(m=>m.w>v.viewport+3||m.w<1||m.h<1)));
  console.log(label,JSON.stringify({viewport:v.viewport,doc:v.doc,tables:v.tables.length,media:v.media.length,videos:v.videos}));
}
try{
  for(const width of [360,1280]){
    const page=await browser.newPage({viewport:{width,height:800}});
    let label='';page.on('pageerror',e=>failures.push(label+' runtime: '+e.message));
    for(const topic of topics){label=width+' '+topic;await page.goto(new URL('lessons/'+topic+'.html',base).href,{waitUntil:'load'});await page.waitForSelector('#courseVideos .video-resource',{timeout:15000});await page.waitForTimeout(100);await inspect(page,label);
      if(topic==='fmcw'&&width===360){const b=page.locator('.media-tools button:not([disabled])').first();await b.click();assert.ok(await page.locator('dialog[open]').count());await page.locator('dialog button').click();}
      if(topic==='active-vital'){await page.waitForFunction(()=>document.getElementById('spectrum').childElementCount>0);assert.ok(await page.locator('#phase > *').count());}
    }
    label=width+' main';await page.goto(base,{waitUntil:'load'});await page.waitForSelector('#radarVideoLibrary .video-resource',{state:'attached'});
    for(const tab of ['overview','radarcourse','ai','papers','research','researchTools','outputs','datasets','hardware','experiments','teaching','glossary']){label=width+' main '+tab;await page.locator('button[data-tab="'+tab+'"]').click();await page.waitForTimeout(200);await inspect(page,label);}
    await page.close();
  }
}finally{await browser.close()}
assert.deepEqual(failures,[],'Browser QA failures:\n'+failures.join('\n'));
