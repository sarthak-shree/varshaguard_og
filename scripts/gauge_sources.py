"""Download public snapshots outside Git. Use a new folder per run."""
import csv, hashlib, json, sys, urllib.parse, subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
def sources():
    def expr(field, op, value):
        return {"expression": dict(valueIsRelationField=False,fieldName="id."+field,operator=op,value=value)}
    for kind in ("HHS","MPS"):
        spec={"where":{"where":expr("stationCode","in","003-MGD5PTN,004-MGD4PTN"),
                       "and":expr("datatypeCode","eq",kind)},
              "and":expr("dataTime","btn","2026-11-27T00:00:00,2026-12-05T23:59:59")}
        params={"specification":json.dumps(spec),"sort-criteria":json.dumps({"sortOrderDtos":[{"fieldName":"id.dataTime","sortOrder":"ASC"}]})}
        yield kind+".json","https://ffs.india-water.gov.in/iam/api/new-entry-data/specification/sorted?"+urllib.parse.urlencode(params)
        for year in (range(2018,2027) if kind=="HHS" else [2025]):
                spec["and"]=expr("dataTime","btn",f"{year}-06-01T00:00:00,{year}-11-30T23:59:59")
                params["specification"]=json.dumps(spec)
                yield (f"{year}.json" if kind=="HHS" else "rain2025.json"),"https://ffs.india-water.gov.in/iam/api/new-entry-data/specification/sorted?"+urllib.parse.urlencode(params)
    for n in ("stations",):
        yield n+".parquet","https://diagram-chasing.github.io/cwc-flood-forecasts/"+n+".parquet"
    for n in ("patna","muzaffarpur"):
        yield n+".json","https://varshaguard-theta.vercel.app/api/bihar-live/forecast/rainfall?district="+n
        lat,lon=(25.62333,85.17111) if n=="patna" else (26.14278,85.37611)
        yield n+"-previous.json",f"https://previous-runs-api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}&hourly=precipitation_previous_day1&models=gfs_seamless&start_date=2025-06-01&end_date=2025-11-30&timezone=Asia%2FKolkata"
    with open(ROOT/"data/bihar_live/research/independent_flood_events.csv",encoding="utf8") as f:
        for row in csv.DictReader(f):
            yield row["event_id"]+".pdf",row["source_url"]

def minimize(path):
    # Retain measurements only. The upstream DTO can contain operator metadata.
    raw=path.read_bytes()
    rows=json.loads(raw)
    clean=[{"id":{k:r["id"][k] for k in ("stationCode","datatypeCode","dataTime")},
            "dataValue":r.get("dataValue")} for r in rows]
    if clean!=rows:
        path.with_suffix(".sha256").write_text(hashlib.sha256(raw).hexdigest())
        path.write_text(json.dumps(clean),encoding="utf8")

if __name__=="__main__":
    dest=Path(sys.argv[1])
    dest.mkdir(exist_ok=True,parents=True)
    for name,url in sources():
        path=dest/name
        if not path.exists():
            tmp=path.with_suffix(".part")
            subprocess.check_call(["curl","-fsSL","--compressed","--retry","2","--max-time","3600",url,"-o",str(tmp)])
            tmp.replace(path)
        if url.startswith("https://ffs."):minimize(path)
