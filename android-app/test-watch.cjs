const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'msedge'});
 try{
  const page=await browser.newPage({viewport:{width:360,height:780}});
  const assets=process.argv[2]||__dirname+'/app/src/main/assets';
  await page.route('https://appassets.androidplatform.net/assets/*',r=>r.fulfill({path:assets+'/'+r.request().url().split('/').pop()}));
  const stamp=h=>new Date(Date.now()+(5.5+h)*3600000).toISOString().slice(0,16);
  let row={district:'Patna',station_code:'003-MGD5PTN',status:'predicted',current_stage_m:4,warning_level_m:5,danger_level_m:6,
    observed_at_ist:stamp(-2),risk_percentage:20,model_probability:.2,decision_threshold:.2,risk_level:'medium',feature_coverage:{available:32,total:43}};
  let prob={district:'patna',status:'predicted',available:true,observed_at_ist:row.observed_at_ist,forecast_end_ist:stamp(22),probability_percent:20};
  await page.route('**/api/bihar-live/**',r=>r.fulfill({json:r.request().url().includes('model/live')?{predictions:[row]}:
    r.request().url().includes('probability')?prob:{}}));
  await page.goto('https://appassets.androidplatform.net/assets/index.html');
  async function check(level,number,button='#refresh'){
    if(button)await page.click(button);
    await page.waitForFunction(()=>!document.querySelector('#refresh').disabled);
    assert.equal(await page.getAttribute('#watch','data-level'),level);
    assert.equal(await page.innerText('#probability'),number);
    assert.equal((await page.title()).split('|')[2],level);
  }
  await check('elevated','20',null);
  await page.click('summary');
  const artifact=require('../models/research/stage-logit-1.json');
  assert.equal(artifact.live_score_enabled,false);
  for(const [code,{logistic:m,linear:l}] of Object.entries(artifact.results.pooled.evaluation)){
    if(code==='both')continue;
    assert.deepEqual(await page.evaluate(c=>study[c],code),[m.detected_clusters,m.onset_clusters,m.tp,m.fp,m.fn,l.detected_clusters,l.fp,m.n]);
  }
  assert.equal(await page.innerText('#caught'),'8 / 9');
  row.model_probability=.19999;row.risk_level='low';
  await check('below','20');
  row.risk_level='medium';await check('unknown','—');
  prob={};row.current_stage_m=5;await check('warning','!');
  row.current_stage_m=6;await check('danger','!');
  row.observed_at_ist=stamp(-25);await check('unknown','—');
  row.observed_at_ist=stamp(-1);await check('unknown','—','[data-district=muzaffarpur]');
  row.district='Muzaffarpur';row.station_code='004-MGD4PTN';await check('danger','!');
  assert.equal(await page.innerText('#caught'),'1 / 2');
  await page.unroute('**/api/bihar-live/**');
  await page.route('**/api/bihar-live/**',r=>r.abort());
  await check('unknown','—');
  console.log('9 API-to-display and notification signal checks passed');
 }finally{await browser.close()}
})();
