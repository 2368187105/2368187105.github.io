// Run against a local static server after preparing KaTeX assets.
// PLAYWRIGHT_MODULE must point to the installed playwright module.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.env.RADARLAB_URL||'http://127.0.0.1:8765/SJTU-mmWave-RadarLab/';
const topics=['fmcw','doppler','aoa','cfar','capon-music','radar-maps','multipath','vital-signs','registration','slam-backend','ego-velocity','heatmap-mapping','multimodal','reproduction','radar-features','superresolution','autonomous-slam','active-vital'];
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||undefined,args:['--no-sandbox']});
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
  for(const width of [390,1440,360,1280]){
    const page=await browser.newPage({viewport:{width,height:width<600?844:900},isMobile:width<600,hasTouch:width<600});
    let label='';page.on('pageerror',e=>failures.push(label+' runtime: '+e.message));
    page.on('console',m=>{if(m.type()==='error') failures.push(label+' console: '+m.text());});

    for(const topic of topics){label=width+' '+topic;await page.goto(new URL('lessons/'+topic+'.html',base).href,{waitUntil:'load'});await page.waitForSelector('#courseVideos .video-resource',{timeout:15000});await page.waitForTimeout(100);await inspect(page,label);
      const issues=await page.evaluate(()=>{
        const ids=[...document.querySelectorAll('[id]')].map(el=>el.id);
        const problems=ids.filter((id,i)=>ids.indexOf(id)!==i);
        for(const a of document.querySelectorAll('.toc a')) {
          if(!document.getElementById(a.hash.slice(1))?.matches('section')) problems.push('bad anchor '+a.hash);
        }
        if(!document.querySelector('.toc a[aria-current]')) problems.push('no active chapter');
        if(document.querySelector('article .math-display:not(:has(.katex))')) problems.push('formula fallback');
        for(const figure of document.querySelectorAll('article figure')){
          if(!figure.getClientRects().length) continue;
          const frame=figure.getBoundingClientRect();
          const plot=figure.querySelector(':scope > :is(svg,canvas,img)')?.getBoundingClientRect();
          const zoom=figure.querySelector('.media-tools button')?.getBoundingClientRect();
          const caption=figure.querySelector('figcaption')?.getBoundingClientRect();
          if(!plot||!zoom){problems.push('missing plot or zoom control'); continue;}
          if(zoom.bottom>frame.bottom+1||zoom.right>frame.right+1||zoom.top<plot.bottom-1)
            problems.push('zoom control outside figure footer');
          if(caption&&(caption.top<plot.bottom-1||caption.bottom>frame.bottom+1||caption.right>zoom.left+1))
            problems.push('misaligned figure caption');
        }
        return problems;
      });
      for(const issue of issues) failures.push(label+' '+issue);
      if(topic==='ego-velocity'){
        for(const hash of ['#papers','#resources','#courseVideos','#projection']){
          if(width<=900) await page.click('#chapterToggle');
          await page.click('#lessonToc a[href="'+hash+'"]');
          await page.waitForFunction(target=>document.querySelector('#lessonToc [aria-current]')?.hash===target,hash,{timeout:4000});
        }
      }
      if(topic==='radar-maps'||topic==='heatmap-mapping'){
        const plots=await page.locator('canvas').evaluateAll(cs=>cs.map(c=>{
          const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
          return new Set(new Uint32Array(data.buffer)).size;
        }));
        assert.equal(plots.length,topic==='radar-maps'?4:3,label);
        assert.ok(plots.every(n=>n>5),label+' empty canvas '+plots);
      }
      if(topic==='fmcw'){
        if(width<600)await page.click('#chapterToggle');
        await page.click('#lessonToc a[href="#lab"]');
        await page.waitForFunction(()=>document.querySelector('#lessonToc [aria-current]')?.hash==='#lab');
        assert.equal(await page.locator('#lessonToc').isVisible(),width>=900);
        for(const [i,expected] of ['14.99','14.99','3.75','3.75'].entries()){
          await page.click('[data-trial="'+i+'"]');
          assert.ok((await page.textContent('#labStats b')).startsWith(expected));
          assert.equal(await page.locator('#spectrum polyline').count(),1);
        }
        await page.click('#animNext');
        assert.match(await page.textContent('#animCaption'),/2 \/ 4/);
      }
      if(topic==='fmcw'&&width===360){const b=page.locator('.media-tools button:not([disabled])').first();await b.click();assert.ok(await page.locator('dialog[open]').count());await page.locator('dialog button').click();}
      if(topic==='active-vital'){await page.waitForFunction(()=>document.getElementById('spectrum').childElementCount>0);assert.ok(await page.locator('#phase > *').count());}
    }
    label=width+' main';await page.goto(base,{waitUntil:'load'});await page.waitForSelector('#radarVideoLibrary .video-resource',{state:'attached'});
    for(const tab of ['overview','roadmap','review','radarcourse','ai','papers','research','researchTools','outputs','datasets','hardware','experiments','teaching','glossary']){label=width+' main '+tab;await page.locator('button[data-tab="'+tab+'"]').click();await page.waitForTimeout(200);await inspect(page,label);}
    await page.click('[data-tab="radarcourse"]');
    await page.click('[data-group="2"]');
    assert.equal(await page.locator('.deep-card:visible').count(),6);
    await page.click('[data-group="0"]');
    assert.equal(await page.locator('.deep-card:visible').count(),18);
    await page.click('[data-tab="teaching"]');
    for(const lab of ['range','doppler','aoa','cfar','ego','icp']){
      label=width+' lab '+lab;
      await page.click('[data-lab="'+lab+'"]');
      await page.waitForSelector('#lab-'+lab,{timeout:5000});
      await inspect(page,label);
      const slider=async(id,value)=>page.locator('#'+id).evaluate((el,v)=>{
        el.value=String(v);el.dispatchEvent(new Event('input',{bubbles:true}));
      },value);
      if(lab==='range'){await slider('rangeDistance',5.3);assert.match(await page.textContent('#rangeResult'),/5\.3 m/);}
      if(lab==='doppler'){await slider('dopplerVelocity',-2);assert.match(await page.textContent('#dopplerResult'),/估计 -/);}
      if(lab==='aoa'){await slider('hubSpacing',1);await slider('hubAngle',60);assert.match(await page.textContent('#hubAoaOut'),/主值 -/);}
      if(lab==='cfar'){
        await slider('hubAmp',16);assert.match(await page.textContent('#hubCfarOut'),/检测到候选/);
        await slider('hubPfa',-5);assert.match(await page.textContent('#hubCfarOut'),/未超过/);
        assert.equal(await page.locator('#hubCfarChart rect').count(),65);
      }
      if(lab==='ego'){await page.selectOption('#egoGeometry','line');await page.click('#egoRun');assert.match(await page.textContent('#egoResult'),/几何退化/);}
    }
    await page.click('#icpStep');
    assert.equal(await page.locator('#icpHistory tr').count(),1);
    await page.selectOption('#icpScene','corridor');
    await page.click('#icpStep');
    assert.match(await page.textContent('#icpResult'),/匹配 RMSE 0\.000 m.*真值 RMSE 2\.000 m/);
    await page.fill('#icpGate','2');
    assert.match(await page.textContent('#icpResult'),/当前匹配 12\/12.*匹配 RMSE 1\.000 m/);
    await page.click('#icpReset');
    await page.fill('#icpGate','0.05');
    assert.ok(await page.isDisabled('#icpStep'));
    await page.close();
  }
}finally{await browser.close()}
assert.deepEqual(failures,[],'Browser QA failures:\n'+failures.join('\n'));
