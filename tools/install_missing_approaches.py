"""Install prepared two-way county streets, preserving all original choices."""
import json
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def main():
    routes = json.loads((ROOT/'docs/diagnostics/missing_approach_candidates.json').read_text())['paths']
    prepared = {r['id']:r for r in json.loads((ROOT/'docs/diagnostics/missing_approach_ready.json').read_text())['rows']}
    game = ROOT/'live/js/game.js'
    body = game.read_text(encoding='utf-8')
    marker = '  // BEGIN GENERATED TWO-WAY COUNTY APPROACHES'
    if marker in body:
        raise SystemExit('Approaches already installed; existing payloads retained')
    rows = []
    for r in routes:
        if not r.get('twoWay') or r['id'] not in prepared:
            raise ValueError('Unprepared two-way street '+r['id'])
        for prefix in ['track_','furniture_']:
            name = prefix+r['id']+'.json'
            if (ROOT/'live/data'/name).exists():
                raise ValueError('Existing payload '+name)
            if not (ROOT/'_out/missing-approach-ready'/name).exists():
                raise ValueError('Missing prepared payload '+name)
        rows.append(dict(id=r['id'],host=r['toRoad'],name=r['name'],length=prepared[r['id']]['lengthM'],
                         bakerM=r['sourcePin']['metres'],hostM=r['destinationPin']['metres'],
                         bakerNode=r['nodes'][0],hostNode=r['nodes'][-1],hostDir=r['joinDir']))
    block = marker+'\n  '+json.dumps(rows,indent=2)+'''.forEach(function(r){
    // A small two-way street fills a missing asset interval. The original
    // destination menus remain intact and the physical planner drives here.
    STAGES[r.id]={id:r.id,name:r.name,dest:STAGES[r.host].dest,connector:true,streetConnection:r,
      twoWayConnector:true,checkpoints:[],forks:[
        {metres:0,fromDir:-1,left:'baker_stjoe',right:null,turn:'W',
          automatic:true,leftLabel:'SR-542 / MOUNT BAKER HIGHWAY',rightLabel:'CONTINUE',
          leftEntry:{dir:1}},
        {metres:r.length,fromDir:1,left:r.host,right:null,automatic:true,turn:r.hostDir>0?'N':'S',
          leftLabel:STAGES[r.host].name,rightLabel:'CONTINUE',leftEntry:{dir:r.hostDir}}
      ]};
    var original=STAGES.baker_stjoe.forks.find(function(f){return f.left===r.host||f.right===r.host;});
    if(!original)throw new Error('Missing original county approach choice '+r.id);
    var side=original.left===r.host?'left':'right';
    original[side]=r.id;original[side+'Destination']=r.host;
    original[side+'Entry']={dir:1};original.metres=r.bakerM;
    STAGES[r.host].forks.push({metres:r.hostM,fromDir:-r.hostDir,left:r.id,right:null,
      turn:r.hostDir>0?'S':'N',prompt:'SR-542 APPROACH - CHOOSE',
      leftLabel:'SR-542 / MOUNT BAKER HIGHWAY',rightLabel:'CONTINUE',leftEntry:{dir:-1}});
    VERIFIED_JUNCTIONS.push(
      {a:'baker_stjoe',b:r.id,aM:r.bakerM,bM:0,node:r.bakerNode},
      {a:r.id,b:r.host,aM:r.length,bM:r.hostM,node:r.hostNode});
  });
  // END GENERATED TWO-WAY COUNTY APPROACHES
'''
    needle = '  VERIFIED_JUNCTIONS.forEach(function (j) {\n    [[j.a, j.b, j.aM'
    if body.count(needle)!=1:
        raise ValueError('Missing calibration insertion point')
    track = ROOT/'live/js/track.js'
    track_body = track.read_text(encoding='utf-8')
    track_needle = '  function available() { return BUILT.slice(); }'
    if track_body.count(track_needle)!=1:
        raise ValueError('Missing track registry insertion point')
    game.write_text(body.replace(needle,block+needle),encoding='utf-8',newline='\n')
    track.write_text(track_body.replace(track_needle,'  BUILT = BUILT.concat('+json.dumps([r['id'] for r in rows])+');\n\n'+track_needle),encoding='utf-8',newline='\n')
    for r in routes:
        for prefix in ['track_','furniture_']:
            name = prefix+r['id']+'.json'
            shutil.copy2(ROOT/'_out/missing-approach-ready'/name,ROOT/'live/data'/name)
    print('Installed',len(rows),'two-way approaches; actual loader and driving checks still required')


if __name__ == '__main__':
    main()
