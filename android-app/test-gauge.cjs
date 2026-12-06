const vm=require('node:vm');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const nodes={};
const get=id=>nodes[id] ||= {style:{},dataset:{}};
const ctx=vm.createContext({
  document:{getElementById:get,querySelectorAll:()=>[],addEventListener(){}},
  navigator:{onLine:true},location:{},window:{scrollTo(){}},setInterval(){},AbortController,setTimeout(){},
  fetch:()=>new Promise(()=>{})
});
vm.runInContext(fs.readFileSync(__dirname+'/app/src/main/assets/app.js','utf8'),ctx);
function check(patch,expected,age=2){
  const stamp=h=>new Date(Date.now()+(5.5+h-age)*3600000).toISOString().slice(0,16);
  const common={district:'Patna',status:'predicted',observed_at_ist:stamp(0)};
  const p={...common,available:true,probability_percent:4,forecast_end_ist:stamp(24)};
  const row={...common,station_code:'003-MGD5PTN',current_stage_m:4,warning_level_m:5,
    danger_level_m:6,model_probability:.04,decision_threshold:.2,risk_level:"low",risk_percentage:4,feature_coverage:{available:32,total:43},...patch};
  ctx.fixture=[p,null,null,{predictions:[row]}];
  vm.runInContext('snapshot=fixture;render()',ctx);
  assert.equal(nodes.riskLabel.textContent,expected);
  assert.equal(nodes.probabilityUnit.hidden,expected!=='Experimental estimate');
}
check({},'Experimental estimate');
check({current_stage_m:5},'Warning level reached');
check({current_stage_m:6},'Danger level reached');
const missing='Estimate unavailable';
for(const patch of [{station_code:'wrong'},{risk_percentage:5},{observed_at_ist:null},
  {warning_level_m:null},{feature_coverage:{available:2,total:43}},{status:'stale'}])check(patch,missing);
check({},missing,-1);
check({},missing,24);
console.log('11 gauge display checks passed');
