"""Research only. Run with the frozen gauge_sources.py downloads."""
import csv, hashlib, json, sys
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
import numpy as np
from sklearn.linear_model import LogisticRegression
if __package__:
    from .gauge_sources import sources
else:
    from gauge_sources import sources

CODES=["003-MGD5PTN","004-MGD4PTN"]
H=3600
EPOCH=datetime(1970,1,1)  # naive IST throughout, not UTC epochs

def features(t,v,i,w):
    if v[i]>=w:return None
    rates=[]
    for lag in (6,24):
        j=t.searchsorted(t[i]-lag*H,side="right")-1
        if j<0 or t[i]-t[j]>(lag+3)*H:return None
        rates.append((v[i]-v[j])*24*H/(t[i]-t[j]))
    return [w-v[i],*rates]

def samples(t,v,w):
    # Cluster all above-warning samples separated by <=72h. Score first onset only.
    onsets=[]
    last=None
    for i in np.flatnonzero(v>=w):
        if (last is None or t[i]-t[last]>72*H) and i and t[i]-t[i-1]<=6*H:
            onsets.append(int(t[i]))
        last=i
    rows=[]
    for i,s in enumerate(t):
        if i and s//(6*H)==t[i-1]//(6*H):continue
        x=features(t,v,i,w)
        if x is None:continue
        end=t.searchsorted(s+24*H,side="right")
        if t[end-1]<s+22*H or np.max(np.diff(t[i:end]))>6*H:continue
        hits=np.flatnonzero(v[i+1:end]>=w)
        k=i+1+hits[0] if hits.size else None
        rows.append([int(s),*x,int(t[k]) if k else 0,int(t[k-1]) if k else 0])
    return rows,onsets

def ratio(a,b):return float(a/b) if b else None

def scores(rows,p,events):
    year,station,s,gap,r6,r24,hit,prior=rows.T
    y=hit>0
    a=p>=.5
    tp=int(sum(a&y));fp=int(sum(a&~y));fn=int(sum(~a&y))
    leads=[]
    covered=0
    for st,onset in events:
        eligible=(station==st)&(hit==onset)
        covered+=int(eligible.any())
        ix=np.flatnonzero(eligible&a)
        if ix.size:
            i=ix[0]
            leads.append([int(st),int(onset),round((prior[i]-s[i])/H,3),round((hit[i]-s[i])/H,3)])
    bins=[]
    for lo,hi in zip([0,.01,.1,.5],[.01,.1,.5,1.01]):
        m=(p>=lo)&(p<hi)
        if m.any():bins.append([lo,int(m.sum()),float(p[m].mean()),float(y[m].mean())])
    # Resample entire years jointly across stations to preserve within-season dependence.
    blocks=np.array([[sum(a&m&y),sum(a&m),sum(y&m),sum((p[m]-y[m])**2),sum(m)]
                     for z in np.unique(year) for m in [year==z]])
    rng=np.random.default_rng(41)
    boot=blocks[rng.integers(len(blocks),size=(2000,len(blocks)))].sum(axis=1)
    def interval(i,j):
        valid=boot[:,j]>0
        return dict(valid_draws=int(valid.sum()),bounds=np.quantile(boot[valid,i]/boot[valid,j],[.025,.975]).tolist()
                    if valid.any() and len(blocks)>1 else None)
    return dict(n=len(y),tp=tp,fp=fp,fn=fn,tn=int(sum(~a&~y)),precision=ratio(tp,tp+fp),
        recall=ratio(tp,tp+fn),false_positive_rate=ratio(fp,sum(~y)),brier=float(np.mean((p-y)**2)),
        calibration_bins=bins,season_bootstrap_95=dict(precision=interval(0,1),recall=interval(0,2),brier=interval(3,4)),
        onset_clusters=len(events),covered_clusters=covered,detected_clusters=len(leads),lead_intervals_hours=leads)

def main(folder,out):
    import duckdb
    manifest={}
    for name,url in sources():
        path=folder/name
        if not path.exists():
            manifest[name]=dict(url=url,missing=True)
            continue
        data=path.read_bytes()
        if name.endswith(".pdf"):assert data.startswith(b"%PDF") and b"%%EOF" in data[-4096:]
        item=dict(url=url,sha256=hashlib.sha256(data).hexdigest(),bytes=len(data),
            saved_utc=datetime.fromtimestamp(path.stat().st_mtime,timezone.utc).isoformat())
        if name.endswith(".json"):
            obj=json.loads(data)
            if isinstance(obj,list):
                item["rows"]=len(obj)
                if path.with_suffix(".sha256").exists():
                    item["source_sha256"]=path.with_suffix(".sha256").read_text()
                if name=="rain2025.json":
                    for code in CODES:
                        hours={r["id"]["dataTime"][:13] for r in obj if r["id"]["stationCode"]==code
                            and r["dataValue"] is not None and 0<=float(r["dataValue"])<=500}
                        item[code]={"absent_hour_bins":183*24-len(hours)}
            elif "hourly" in obj:
                values=obj["hourly"]["precipitation_previous_day1"]
                item.update(hours=len(values),missing_hours=values.count(None))
            else:item.update(start=obj.get("forecast_start_ist"),quality=obj.get("data_quality"))
        manifest[name]=item
    meta=duckdb.connect().execute("select station_code,name,lat,lon,warning_level,danger_level,highest_flow_level from read_parquet(?) where station_code in (?,?) order by station_code",
        [str(folder/"stations.parquet"),*CODES]).fetchall()
    assert [r[0] for r in meta]==CODES and [r[4] for r in meta]==[47.6,51.53]
    rows=[];events=[];audit=[]
    for year in range(2018,2027):
        raw=json.loads((folder/f"{year}.json").read_bytes())
        for st,(code,_,_,_,w,d,highest) in enumerate(meta):
            obs=defaultdict(set);count=0
            for rec in raw:
                key=rec["id"]
                if key["stationCode"]!=code or key["datatypeCode"]!="HHS":continue
                count+=1
                date=datetime.fromisoformat(key["dataTime"])
                assert date.year==year and 6<=date.month<=11
                value=rec.get("dataValue")
                if value is not None and w-25<=float(value)<=highest+2:
                    obs[int((date-EPOCH).total_seconds())].add(float(value))
            clean=[]
            for time,values in sorted(obs.items()):
                if len(values)!=1:continue
                value=next(iter(values))
                if clean and abs(value-clean[-1][1])>0.15+0.3*(time-clean[-1][0])/H:continue
                clean.append((time,value))
            t,v=np.array(clean).reshape(-1,2).T
            issues,onsets=samples(t,v,w)
            rows.extend([year,st,*r] for r in issues)
            events.extend((year,st,o) for o in onsets)
            audit.append(dict(year=year,station=st,raw=count,accepted=len(t),missing_hour_bins=183*24-len(set(t//H)),
                eligible=len(issues),positive=sum(r[-2]>0 for r in issues),clusters=len(onsets)))
    arr=np.asarray(rows)
    results={}
    for held in (None,0,1):
        train=arr[(arr[:,0]<2023)&((arr[:,1]!=held) if held is not None else True)]
        test=arr[(arr[:,0]>=2023)&((arr[:,1]==held) if held is not None else True)]
        assert train[:,2].max()+24*H<test[:,2].min()-27*H
        y=train[:,6]>0
        name="pooled" if held is None else "unseen_"+CODES[held]
        if len(set(y))<2:
            results[name]={"unavailable":"single class training"}
            continue
        model=LogisticRegression(C=10,max_iter=1000).fit(train[:,3:6],y)
        z=test[:,3:6]@model.coef_[0]+model.intercept_[0]
        np.testing.assert_allclose(np.exp(-np.logaddexp(0,-z)),model.predict_proba(test[:,3:6])[:,1])
        result=results[name]=dict(train=len(train),train_positive=int(y.sum()),coef=model.coef_[0].tolist(),
            intercept=float(model.intercept_[0]),evaluation={})
        for group in ([None,0,1] if held is None else [held]):
            r=test if group is None else test[test[:,1]==group]
            ev=[(st,o) for yr,st,o in events if yr>=2023 and (group is None or st==group)]
            predictions=dict(logistic=model.predict_proba(r[:,3:6])[:,1],persistence=np.zeros(len(r)),
                prevalence=np.full(len(r),y.mean()),linear=(r[:,4]>=r[:,3]).astype(float))
            result["evaluation"]["both" if group is None else CODES[group]]={k:scores(r,p,ev) for k,p in predictions.items()}
    out.write_text(json.dumps(dict(id="stage-logit-1",operational=False,live_score_enabled=False,
        features=["warning_minus_stage_m","6h_rate_m_day","24h_rate_m_day"],stations=meta,manifest=manifest,
        audit=audit,results=results),indent=2,allow_nan=False),encoding="utf8")
    with open(folder/"issues.csv","w",newline="") as f:
        writer=csv.writer(f)
        writer.writerow(["year","station_index","ist_seconds","gap","rate6","rate24","first_hit","previous"])
        writer.writerows(rows)

if __name__=="__main__":main(*map(Path,sys.argv[1:]))
