"""Fill incomplete public-road junction extracts with bounded OSM map requests."""
import datetime
import json
import math
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT=Path(__file__).resolve().parents[2]
CACHE=ROOT/'tools/geo/cache'
OUT=CACHE/'roundabouts'

def gap(a,b):
    return math.hypot((a[0]-b[0])*111320*math.cos(math.radians(b[1])),(a[1]-b[1])*111320)

def main():
    points=[]
    for file in (ROOT/'live/data').glob('track_*.json'):
        tr=json.loads(file.read_text(encoding='utf-8'))
        points.extend(zip([v/1e5 for v in tr.get('lon',[])],[v/1e5 for v in tr.get('lat',[])]))
    buckets={}
    for p in points:buckets.setdefault((int(p[0]*100),int(p[1]*100)),[]).append(p)
    candidates=json.loads((CACHE/'osm_junctions.json').read_text())['roundabouts']
    report=ROOT/'docs/diagnostics/roundabout_models.json'
    if report.exists():
        ways={}
        for f in CACHE.glob('osm*.json'):
            j=json.loads(f.read_text(encoding='utf-8'))
            for w in j.get('ways',j.get('elements',[])):
                if w.get('geometry'):ways[w['id']]=w
        for group in json.loads(report.read_text())['incomplete']:
            pts=[p for wid in group['ways'] if wid in ways for p in ways[wid]['geometry']]
            if pts:candidates.append({'lon':sum(p['lon'] for p in pts)/len(pts),'lat':sum(p['lat'] for p in pts)/len(pts)})
    clusters=[]
    for r in candidates:
        p=(r['lon'],r['lat']);bx,by=int(p[0]*100),int(p[1]*100)
        near=[q for dx in [-1,0,1] for dy in [-1,0,1] for q in buckets.get((bx+dx,by+dy),[])]
        if not near or min(gap(p,q) for q in near)>85:continue
        if any(gap(p,q)<65 for q in clusters):continue
        clusters.append(p)
    OUT.mkdir(exist_ok=True)
    print('Public junction extracts:',len(clusters),flush=True)
    for lon,lat in clusters:
        dest=OUT/('osm_circle_'+f'{abs(lon):.6f}_{lat:.6f}'+'.json')
        if dest.exists():continue
        bbox=[lon-.0017,lat-.0011,lon+.0017,lat+.0011]
        url='https://api.openstreetmap.org/api/0.6/map?bbox='+','.join(f'{v:.7f}' for v in bbox)
        req=urllib.request.Request(url,headers={'User-Agent':'GlacierAidCall-road-geometry-audit/1.0'})
        with urllib.request.urlopen(req,timeout=40) as response:raw=response.read()
        xml=ET.fromstring(raw)
        nodes={int(n.attrib['id']):{'lat':float(n.attrib['lat']),'lon':float(n.attrib['lon'])} for n in xml.findall('node')}
        entities=[]
        for w in xml.findall('way'):
            tags={t.attrib['k']:t.attrib['v'] for t in w.findall('tag')}
            if not tags.get('highway'):continue
            ids=[int(n.attrib['ref']) for n in w.findall('nd')]
            if not all(i in nodes for i in ids):continue
            entities.append({'type':'way','id':int(w.attrib['id']),'nodes':ids,'geometry':[nodes[i] for i in ids],'tags':tags})
        for r in xml.findall('relation'):
            tags={t.attrib['k']:t.attrib['v'] for t in r.findall('tag')}
            if tags.get('type')!='restriction':continue
            entities.append({'type':'relation','id':int(r.attrib['id']),'tags':tags,
                'members':[{'type':m.attrib['type'],'ref':int(m.attrib['ref']),'role':m.attrib.get('role','')} for m in r.findall('member')]})
        dest.write_text(json.dumps({'source':url,'retrievedUTC':datetime.datetime.now(datetime.timezone.utc).isoformat(),
            'bbox':bbox,'centre':[lon,lat],'elements':entities},separators=(',',':'))+'\n',encoding='utf-8')
        print(dest.name,len(entities),'road entities',flush=True)

if __name__=='__main__':main()
