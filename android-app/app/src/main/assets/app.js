const BASE = 'https://varshaguard-theta.vercel.app/api/';
const $ = id => document.getElementById(id);
const set = (id, value) => $(id).textContent = value;
const fmt = (n, unit, digits=1) => Number.isFinite(n) ? n.toFixed(digits)+unit : '—';
const instant = s => typeof s==="string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d)?(?:\+05:30)?$/.test(s) ? Date.parse(s.slice(0,16)+':00+05:30') : NaN;
const time = s => Number.isFinite(instant(s)) ? s.slice(0,16).replace('T',' ')+' IST' : '—';
const hour = 3600000;
const recent = (s,h=24) => Date.now() >= instant(s) && Date.now()-instant(s)<h*hour;
let district='patna', generation=0, snapshot=[], busy=false;
const names={patna:'Patna · Gandhighat',muzaffarpur:'Muzaffarpur · Sikandarpur'};

async function api(path, payload) {
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),path.endsWith("/voice")?95000:payload?45000:20000);
  try {
    const options={cache:'no-store', credentials:'omit', redirect:'error', signal:controller.signal};
    if(path.endsWith("/voice"))Object.assign(options,{method:"POST",body:payload});
    else if(payload) Object.assign(options,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
    const response=await fetch(BASE+path,options);
    if(!response.ok) throw Error(response.status);
    return await response.json();
  } finally { clearTimeout(timer); }
}

// Frozen pooled holdout from stage-logit-1. Never used for live signals.
const study={"003-MGD5PTN":[8,9,17,10,19,8,19,1478],"004-MGD4PTN":[1,2,2,3,6,2,5,2345]};
const refreshed={};
const offline=()=>navigator.onLine===false;
function render(received=false) {
  const matches = row => row && String(row.district).toLowerCase()===district;
  const [p,r,t]=[0,1,2].map(i=>matches(snapshot[i])?snapshot[i]:{});
  const rows=(snapshot[3]||{}).predictions;
  const stage=(Array.isArray(rows)&&rows.find(matches))||{};
  const code=district==='patna'?'003-MGD5PTN':'004-MGD4PTN';
  const [caught,total,tp,fp,fn,linear,linearFp,checks]=study[code];
  set('studyGauge',names[district]);
  set('caught',caught+' / '+total);
  set('false',fp+' / '+(tp+fp));
  set('studyNumbers',checks+' eligible checks · '+tp+' correct flags · '+fn+' missed positive checks. '+(total-caught)+' episode missed.');
  set('comparison','Simple trend flagged '+linear+' of '+total+' episodes with '+linearFp+' false flags.');
  const stageOk=(snapshot[3]||{}).available!==false&&stage.station_code===code && recent(stage.observed_at_ist) &&
    stage.status!=='stale' && Number.isFinite(stage.current_stage_m);
  const thresholds=Number.isFinite(stage.warning_level_m)&&Number.isFinite(stage.danger_level_m)&&stage.danger_level_m>stage.warning_level_m;
  const reached=stageOk&&thresholds&&stage.current_stage_m>=stage.warning_level_m;
  const danger=reached&&stage.current_stage_m>=stage.danger_level_m;
  const c=stage.feature_coverage||{};
  const inputs=Number.isInteger(c.available)&&Number.isInteger(c.total)&&c.available<=c.total&&
    c.available>=Math.max(8,Math.floor(c.total*.35));
  const n=p.probability_percent;
  const consistent=stageOk&&thresholds&&!reached&&stage.status==='predicted'&&
    instant(stage.observed_at_ist)===instant(p.observed_at_ist)&&stage.risk_percentage===n;
  const prob=stage.model_probability, threshold=stage.decision_threshold;
  const band=prob>=0.5?'high':prob>=threshold?'medium':'low';
  const validBand=Number.isFinite(prob)&&prob>=0&&prob<=1&&Number.isFinite(threshold)&&
    threshold>0&&threshold<=0.5&&stage.risk_level===band&&Math.abs(prob*100-n)<=0.0501;
  const estimate=validBand&&consistent&&inputs&&p.available===true&&p.status==='predicted'&&
    instant(p.forecast_end_ist)-instant(p.observed_at_ist)===24*hour&&Number.isFinite(n)&&n>=0&&n<=100;
  const stamp=stage.station_code===code?stage.observed_at_ist:null;
  const minutes=Math.floor((Date.now()-instant(stamp))/60000);
  const duration=m=>Math.floor(m/60)+'h '+m%60+'m';
  let quality=stageOk?'Reading age · '+duration(minutes)+'. ':'No verified recent gauge reading. ';
  if(estimate){
    quality+='Window remaining · '+duration(Math.max(0,Math.floor((instant(p.forecast_end_ist)-Date.now())/60000)))+'. '+
      c.available+'/'+c.total+' model inputs available. ';
    if(stage.local_validation_note)quality+='Local test data cannot reliably verify these percentages.';
  } else if(stageOk&&!reached){
    quality+='Estimate withheld. Model inputs or matching reports are missing or inconsistent.';
  }
  const elevated=estimate&&band!=='low';
  const level=danger?'danger':reached?'warning':elevated?'elevated':estimate?'below':'unknown';
  const signal={danger:'Danger level observed',warning:'Warning level observed',elevated:'Elevated model estimate',
    below:'Below model trigger · risk remains',unknown:'Gauge signal unavailable'};
  set('watch',names[district]+' · '+signal[level]);
  $('watch').dataset.level=level;
  if(estimate)quality+=' Research trigger · '+Number((threshold*100).toFixed(4))+'% (before rounding).';
  if(!stageOk)quality+=offline()?'Offline.':!snapshot.length?'Checking CWC feed.':!snapshot[3]?'CWC model feed unreachable.':'CWC reading missing, expired or invalid.';
  document.title=['VG',district,level,stageOk?instant(stamp):0].join('|');
  set('quality',quality);
  set('basis',reached?'OBSERVED':estimate?'24H WINDOW':'CWC');
  set('probability',estimate?String(n):reached?'!':'—');
  $('probabilityUnit').hidden=!estimate;
  $('ring').style.background=reached?'#ffb65e':'conic-gradient(#49dfb8 '+(estimate?n*3.6:0)+'deg,#2b5360 0deg)';
  set('riskLabel',elevated?'Elevated estimate':estimate?'Experimental estimate':reached?(danger?'Danger level reached':'Warning level reached'):'Estimate unavailable');
  set('riskMessage',elevated?'Experimental warning-level signal. Check official CWC and local alerts now.':estimate?'Chance of reaching warning level within 24 hours of the reading.':reached?'Threshold observed at this gauge. Check official alerts.':'No current, usable estimate. Refresh to check again.');
  set('observedAt','Observed · '+time(stamp));
  set('forecastEnd',estimate?'Until · '+time(p.forecast_end_ist):'');
  set('stage',stageOk?fmt(stage.current_stage_m,' m',2):'—');
  set('stageDetail',stageOk?time(stage.observed_at_ist)+' · Warning '+fmt(stage.warning_level_m,' m',2):'No recent reading');
  const direction={rising:'Rising ↗',falling:'Falling ↘',near_steady:'Near steady →'}[t.trend_direction];
  const trend=t.available===true&&recent(t.latest_observation_ist)&&Number.isFinite(t.trend_m_per_hour)&&typeof direction==='string';
  set('trend',trend?direction:'Unavailable');
  set('trendValue',trend?fmt(t.trend_m_per_hour,' m/h',3):'—');
  set('trendNote',trend?'Through '+time(t.latest_observation_ist)+'. Unvalidated linear trend.':'No usable recent trend.');
  const hours=[1,3,6,24];
  const vals=hours.map(h=>(r.rainfall_accumulation_mm||{})['next_'+h+'h']);
  const rain=r.available===true&&recent(r.forecast_start_ist,2)&&
    (r.data_quality||{}).valid_hourly_values===24&&vals.every((v,i)=>Number.isFinite(v)&&v>=(i?vals[i-1]:0));
  hours.forEach((h,i)=>{
    set('rain'+h,rain?fmt(vals[i],' mm'):'—');
    $('bar'+h).style.width=(rain&&vals[3]?60*vals[i]/vals[3]:0)+'%';
  });
  set('rain',$('rain24').textContent);
  set('rainStart',rain?'From '+time(r.forecast_start_ist):'Missing, incomplete or outdated');
  const count=[estimate||reached,stageOk,trend,rain].filter(Boolean).length;
  if(received&&count) refreshed[district]=new Date(Date.now()+5.5*hour).toISOString().slice(0,16);
  const state=offline()?'OFFLINE':$('refresh').disabled?'UPDATING':count===4?'AVAILABLE':
    count?'PARTIAL DATA':snapshot.some(Boolean)?'NO USABLE DATA':'REFRESH FAILED';
  set('sync',state);
  $('sync').dataset.ok=String(state==='AVAILABLE');
  set('lastRefresh',refreshed[district]?'Last data refresh · '+time(refreshed[district]):'No data refreshed yet');
  set('chatDistrict',names[district]);
}

async function load(background=false) {
  const id=++generation;
  if(background!==true||offline())snapshot=[];
  $('refresh').disabled=!offline();
  render();
  if(offline())return;
  const q='?district='+district;
  const paths=['probability'+q+'&type=flood','forecast/rainfall'+q,'forecast/river-stage'+q,'model/live'];
  const results=await Promise.all(paths.map(path=>api('bihar-live/'+path).catch(()=>null)));
  if(id!==generation)return;
  snapshot=offline()?[]:results;
  $('refresh').disabled=false;
  render(true);
}
document.querySelectorAll('.district').forEach(b=>b.onclick=()=>{
  district=b.dataset.district;
  document.querySelectorAll('.district').forEach(x=>x.classList.toggle('active',x===b));
  load();
});
function screen(){
  const chat=location.hash==='#assistant';
  $('overviewScreen').hidden=chat;
  $('assistantScreen').hidden=!chat;
  document.querySelectorAll('[data-screen]').forEach(b=>b.classList.toggle('selected',(b.dataset.screen==='assistant')===chat));
  if(!chat&&window.stopVoice)window.stopVoice();
  window.scrollTo(0,0);
}
document.querySelectorAll('[data-screen]').forEach(b=>b.onclick=()=>{
  if(b.dataset.screen==='assistant') location.hash='assistant';
  else if(location.hash) history.back();
});
window.onhashchange=screen;
function bubble(role,message){
  const log=$('chatMessages');
  const el=document.createElement('div');
  el.className='chat-bubble '+role;
  el.textContent=message;
  log.appendChild(el);
  while(log.children.length>41)log.firstChild.remove();
  log.scrollTop=log.scrollHeight;
  return el;
}
function getContext(){
  render();
  const context={district:names[district],scope:'Stage is a measured CWC observation. Only warning_level_percent is an experimental probability. To change gauge select Patna or Muzaffarpur on Overview. Missing values are unknown. No official alerts or neighborhood predictions.'};
  for(const key of ['watch','sync','lastRefresh','quality','riskLabel','riskMessage','observedAt','forecastEnd','stage','stageDetail','trend','trendValue','trendNote','rainStart','rain1','rain3','rain6','rain24']) context[key]=$(key).textContent;
  context.warning_level_percent=$('probabilityUnit').hidden?null:Number($('probability').textContent);
  return context;
}
$('chatForm').onsubmit=async e=>{
  e.preventDefault();
  const input=$('chatInput'), message=input.value.trim();
  if(!message||busy)return;
  const context=getContext();
  busy=$('mic').disabled=$('chatSend').disabled=true;
  $('assistantScreen').classList.add('thinking');
  input.blur();
  input.value='';
  bubble('user',context.district+'\n'+message);
  const reply=bubble('bot','Thinking…');
  try {
    const result=await api('assistant',{message,context});
    if(!result.success||typeof result.answer!=='string'||!result.answer.trim())throw Error();
    reply.textContent=result.answer.replace(/\*\*([^*]+)\*\*/g,'$1');
  } catch {
    reply.textContent='Assistant unavailable. Check your connection and try again.';
    if(!input.value)input.value=message;
  } finally {
    busy=$('mic').disabled=$('chatSend').disabled=false;
    $('assistantScreen').classList.remove('thinking');
    reply.scrollIntoView({block:'nearest'});
  }
};
$('refresh').onclick=load;
window.onoffline=()=>load();
window.ononline=()=>{if(!document.hidden)load(true)};
document.addEventListener('visibilitychange',()=>{if(!document.hidden)load(true)});
setInterval(()=>{if(!document.hidden)render()},60000);
setInterval(()=>{if(!document.hidden&&!$('refresh').disabled)load(true)},300000);
screen();
load();
let recording=null, player=null;
const panel=$('assistantScreen');
function unlock(){
  busy=$('mic').disabled=$('language').disabled=$('chatSend').disabled=false;
  panel.classList.remove('listening','thinking');
  $('cancelVoice').hidden=true;
  set('mic','◉ Record');
}
function cancelRecording(reason){
  const session=recording;
  if(!session)return;
  recording=null;
  clearTimeout(session.timer);
  if(session.rec && session.rec.state==='recording')session.rec.stop();
  if(session.stream)session.stream.getTracks().forEach(t=>t.stop());
  unlock();
  set('voiceState',reason);
}
window.stopVoice=()=>{
  if(player)player.pause();
  cancelRecording('Recording discarded.');
};
document.addEventListener('visibilitychange',()=>{if(document.hidden)window.stopVoice()});
$('cancelVoice').onclick=window.stopVoice;
$('mic').onclick=async()=>{
  if(recording&&recording.finish){recording.finish();return;}
  if(busy)return;
  if(offline()){set('voiceState','Reconnect to use voice.');return;}
  if(player)player.pause();
  const session=recording={};
  busy=$('chatSend').disabled=$('mic').disabled=$('language').disabled=true;
  $('cancelVoice').hidden=false;
  set('voiceState','Waiting for microphone permission…');
  try{
    const stream=await navigator.mediaDevices.getUserMedia({audio:true});
    if(recording!==session){stream.getTracks().forEach(t=>t.stop());return;}
    session.stream=stream;
    const rec=session.rec=new MediaRecorder(stream,{mimeType:'audio/webm;codecs=opus',audioBitsPerSecond:64000});
    const chunks=[];
    let size=0,send=false;
    const start=performance.now();
    rec.ondataavailable=e=>{
      if(session!==recording)return;
      size+=e.data.size;
      if(size>3800000)cancelRecording('Too large. Try a shorter question.');
      else chunks.push(e.data);
    };
    rec.onerror=()=>{if(session===recording)cancelRecording('Recording failed. Try again.')};
    rec.onstop=()=>{
      if(session!==recording)return;
      if(!send||!size||document.hidden||performance.now()-start>21000){
        cancelRecording('Recording interrupted or empty. Try again.');return;
      }
      cancelRecording('');
      sendVoice(new Blob(chunks,{type:'audio/webm'}));
    };
    session.finish=()=>{
      if(session!==recording||rec.state!=='recording')return;
      send=true;
      rec.stop();
      stream.getTracks().forEach(t=>t.stop());
    };
    rec.start(500);
    session.timer=setTimeout(session.finish,20000);
    panel.classList.add('listening');
    $('mic').disabled=false;
    set('mic','■ Send');
    set('voiceState','Listening · sends automatically after 20 seconds.');
  }catch(e){
    if(recording===session)cancelRecording(e.name==='NotAllowedError'?'Allow microphone access in Android Settings or type instead.':'Microphone unavailable. Check System WebView or type instead.');
  }
};
async function sendVoice(blob){
  busy=$('chatSend').disabled=$('mic').disabled=$('language').disabled=true;
  panel.classList.add('thinking');
  set('voiceState','Transcribing and preparing your spoken reply…');
  const context=getContext();
  const form=new FormData();
  form.append('context',JSON.stringify(context));
  form.append('reply_language',$('language').value);
  form.append('audio',blob,'question.webm');
  try{
    const r=await api('assistant/voice',form);
    if(!r.success||!r.transcript||!r.answer)throw Error();
    bubble('user',context.district+'\n'+r.transcript);
    const answer=bubble('bot',String(r.answer).replace(/\*\*([^*]+)\*\*/g,'$1'));
    set('voiceState','Answer received. Audio unavailable.');
    if(r.audio_mime_type!=='audio/mpeg'||!r.audio_base64||r.audio_base64.length>6000000)return;
    const bytes=Uint8Array.from(atob(r.audio_base64),c=>c.charCodeAt(0));
    if(player){player.pause();URL.revokeObjectURL(player.src);player.remove();}
    player=document.createElement('audio');
    player.controls=true;
    player.setAttribute('aria-label','Play spoken answer');
    player.src=URL.createObjectURL(new Blob([bytes],{type:'audio/mpeg'}));
    player.onplay=()=>{if(recording)player.pause();else panel.classList.add('speaking')};
    player.onpause=player.onended=()=>panel.classList.remove('speaking');
    player.onerror=()=>set('voiceState','Playback failed. Read the answer above.');
    answer.appendChild(player);
    set('voiceState','Replay the latest spoken answer above.');
    if(!document.hidden&&!panel.hidden&&context.district===names[district])player.play().catch(()=>{});
    $('chatMessages').scrollTop=$('chatMessages').scrollHeight;
  }catch(e){set('voiceState','Voice request failed. Check your connection or type instead.');}
  finally{unlock()}
}

