const BASE='https://varshaguard-theta.vercel.app';
let district='patna';
let requestId=0;
const $=id=>document.getElementById(id);
const set=(id,value)=>{$(id).textContent=value};
const number=(value,digits=1)=>value!==null&&value!==undefined&&value!==''&&Number.isFinite(Number(value))?Number(value).toFixed(digits):null;
const shortTime=value=>value?String(value).replace('T',' · ').slice(0,16)+' IST':'—';
async function get(path){const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),18000);try{const response=await fetch(BASE+path,{cache:'no-store',signal:controller.signal});if(!response.ok)throw Error('HTTP '+response.status);return await response.json()}finally{clearTimeout(timeout)}}
function showProbability(data){
  const available=data.available&&number(data.probability_percent)!==null;
  const value=available?number(data.probability_percent):'—';
  set('probability',value);$('probabilityUnit').style.display=available?'':'none';
  const percent=available?Math.max(0,Math.min(100,Number(data.probability_percent))):0;
  $('ring').style.background=`conic-gradient(#49dfb8 ${percent*3.6}deg,#2b5360 0deg)`;
  const labels={predicted:'Experimental gauge estimate',warning_level_reached:'Warning level observed',danger_level_reached:'Danger level observed',stale:'Reading is stale',unavailable:'Estimate unavailable',model_not_available:'Model unavailable'};
  set('riskLabel',labels[data.status]||'Estimate unavailable');
  set('riskMessage',data.message||'Current gauge data could not be loaded.');
  set('observedAt','Observed · '+shortTime(data.observed_at_ist));
  set('forecastEnd','Until · '+shortTime(data.forecast_end_ist));
}
function showRain(data){const a=data.rainfall_accumulation_mm||{};const vals=[1,3,6,24].map(h=>a['next_'+h+'h']);const max=Math.max(1,...vals.map(x=>Number(x)||0));for(const h of [1,3,6,24]){const v=a['next_'+h+'h'];set('rain'+h,number(v)!==null?number(v)+' mm':'—');$('bar'+h).style.width=(number(v)!==null?Math.max(4,(Number(v)/max)*65):4)+'%'}set('rain',data.available&&number(a.next_24h)!==null?number(a.next_24h)+' mm':'—')}
function showStage(live,trend){const row=(live.predictions||[]).find(item=>item.district===district)||{};set('stage',number(row.current_stage_m,2)!==null?number(row.current_stage_m,2)+' m':'—');set('stageDetail',number(row.warning_level_m,2)!==null?'Warning level '+number(row.warning_level_m,2)+' m':'CWC observed reading');if(trend.available){const labels={rising:'Rising ↗',falling:'Falling ↘',near_steady:'Near steady →'};set('trend',labels[trend.trend_direction]||'Trend available');set('trendValue',number(trend.trend_m_per_hour,3)+' m/hour');set('trendNote','Recent CWC stage trend baseline; not a validated forecast.')}else{set('trend','Unavailable');set('trendValue','—');set('trendNote',trend.message||'Not enough recent readings for a trend.')}}
async function load(){const id=++requestId;set('sync','UPDATING');const paths=[`/api/bihar-live/probability?district=${district}&type=flood`,`/api/bihar-live/forecast/rainfall?district=${district}`,`/api/bihar-live/forecast/river-stage?district=${district}`,'/api/bihar-live/model/live'];const results=await Promise.allSettled(paths.map(get));if(id!==requestId)return;const value=i=>results[i].status==='fulfilled'?results[i].value:{};showProbability(value(0));showRain(value(1));showStage(value(3),value(2));set('sync',results.every(r=>r.status==='fulfilled')?'JUST UPDATED':'PARTIAL DATA')}
document.querySelectorAll('.district').forEach(button=>button.addEventListener('click',()=>{district=button.dataset.district;document.querySelectorAll('.district').forEach(b=>b.classList.toggle('active',b===button));load()}));
$('refresh').addEventListener('click',load);
load();
