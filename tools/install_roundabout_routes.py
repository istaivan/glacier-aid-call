"""Install reviewed short road connectors and generate their runtime registry.

Roundabout classification comes from mapped ways, so shared-highway handoffs
also use this installer without acquiring fictitious traffic circles.
"""
import argparse
import json
import math
import shutil
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--audit',default='docs/diagnostics/roundabout_connector_candidates.json')
    ap.add_argument('--ready',default='docs/diagnostics/roundabout_connector_ready.json')
    ap.add_argument('--input',default='_out/roundabout-ready')
    ap.add_argument('--tag',default='ROUNDABOUT')
    args=ap.parse_args()
    if not args.tag.replace('_','').isalnum():ap.error('Registry tag must be letters, digits or underscores')
    routes=json.loads((ROOT/args.audit).read_text())['paths']
    ready={r['id']:r for r in json.loads((ROOT/args.ready).read_text())['rows']}
    rows=[]
    for r in routes:
        if r['id'] not in ready or any(g['planarM']>=.001 or g['heightM']>=.001 for g in ready[r['id']]['gaps']):
            raise SystemExit('Connector endpoints have not passed preparation: '+r['id'])
        roundabout=any(w.get('tags',{}).get('junction')=='roundabout' for w in r['ways'])
        p,q=r['coordinates'][:2]
        bearing=math.degrees(math.atan2((q[0]-p[0])*math.cos(math.radians(p[1])),q[1]-p[1]))%360
        p,q=r['coordinates'][-2:]
        exit_bearing=math.degrees(math.atan2((q[0]-p[0])*math.cos(math.radians(p[1])),q[1]-p[1]))%360
        if r.get('label'):label=r['label']
        elif r['automatic']:label='CONTINUE '+r.get('name',('SR-542' if r['fromRoad']=='baker_stjoe' else 'GUIDE MERIDIAN'))
        elif r['toRoad']=='kendall_sr547':label='SR-547 NORTH / SUMAS'
        elif r['toRoad']=='polerd_west':label='POLE RD / SR-544 EAST / EVERSON'
        elif r['toRoad']=='guide_sr539':label='GUIDE '+('NORTH / LYNDEN' if r['joinDir']>0 else 'SOUTH / BELLINGHAM')
        else:label='SR-542 '+('WEST / BELLINGHAM' if r['joinDir']>0 else 'EAST / GLACIER')
        rows.append(dict(id=r['id'],fromM=r['sourcePin']['metres'],toM=r['destinationPin']['metres'],
            **{'from':r['fromRoad'],'to':r['toRoad']},length=ready[r['id']]['lengthM'],
            startNode=r['nodes'][0],endNode=r['nodes'][-1],fromDir=r['fromDir'],joinDir=r['joinDir'],
            bearing=bearing,exitBearing=exit_bearing,automatic=r['automatic'],roundabout=roundabout,
            label=label,name=label+(' ROUNDABOUT' if roundabout else ' HIGHWAY LINK')))
    game=ROOT/'live/js/game.js';body=game.read_text(encoding='utf-8')
    marker='  // BEGIN GENERATED '+args.tag+' CONNECTIONS'
    if marker in body:raise SystemExit('Registry already installed; retain existing payloads')
    for r in rows:
        for prefix in ['track_','furniture_']:
            if (ROOT/'live/data'/(prefix+r['id']+'.json')).exists():raise SystemExit('Existing payload '+r['id'])
    block=marker+'\n  RAMP_CONNECTIONS = RAMP_CONNECTIONS.concat('+json.dumps(rows,indent=2)+');\n  // END GENERATED '+args.tag+' CONNECTIONS\n'
    needle='  // Preserve each original named destination through its connecting pavement.'
    assert body.count(needle)==1
    game.write_text(body.replace(needle,block+needle),encoding='utf-8',newline='\n')
    track=ROOT/'live/js/track.js';body=track.read_text(encoding='utf-8')
    needle='  function available() { return BUILT.slice(); }'
    assert body.count(needle)==1
    track.write_text(body.replace(needle,'  BUILT = BUILT.concat('+json.dumps([r['id'] for r in rows])+');\n\n'+needle),encoding='utf-8',newline='\n')
    for r in rows:
        for prefix in ['track_','furniture_']:
            name=prefix+r['id']+'.json';shutil.copy2(ROOT/args.input/name,ROOT/'live/data'/name)
    print('Installed',len(rows),'reviewed short connectors; runtime checks still required')

if __name__=='__main__':main()
