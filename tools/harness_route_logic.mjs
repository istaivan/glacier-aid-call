/* Logical routing combinations: actual player choices, directed reachability,
 * source-road junctions and explicit east/west arms. No animation timing. */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
globalThis.window=globalThis;
(0,eval)(fs.readFileSync(path.join(root,'live/js/game.js'),'utf8'));
const A=AidGame,G=A.state,report=[];let pass=0,fail=0;
function check(name,ok){if(ok)pass++;else{fail++;report.push('FAIL '+name);}}
const t={id:'__origin',length:1000,metresAtMilepost:mp=>mp*100};
const origin={id:'__origin',forks:[{metres:800,left:'__via'}]},via={id:'__via',forks:[{metres:100,left:'__care'}]},care={id:'__care',dest:'TEST CARE',forks:[]};
Object.assign(A.STAGES,{__origin:origin,__via:via,__care:care});
// A destination sign is not proof of a campus.
A.HELI_PAD.__care=[{name:"TEST CARE",frac:.9}];
// This table used to fabricate a direct shortcut and use the wrong source pin.
Object.assign(A.STAGE_ENTRY,{'__origin>__care':{metres:100,dir:1},'__care>__origin':{metres:100,dir:-1},'__via>__origin':{metres:100,dir:-1}});
Object.assign(G,{track:t,stage:origin,dir:1,mission:{dest:'TEST CARE'},careDest:'TEST CARE',junction:null});
const entered=A.resolveStageEntry('__other','__origin',t,{metres:500,dir:1,clear:0});
check('care guidance uses the real departing junction, not reverse landing data',entered.dir===1);
if(!A.careHopDistances)check('directed route graph is available for journey checks',false);
else{
  const d=A.careHopDistances('TEST CARE');
  check('a table-only shortcut cannot bypass the connecting road',d.__origin===2&&d.__via===1&&d.__care===0);
  via.forks=[];
  check('a reverse-only entry cannot invent a drivable route',A.careHopDistances('TEST CARE').__origin==null);
}
delete A.HELI_PAD.__care;
for(const key of ['__origin','__via','__care'])delete A.STAGES[key];
for(const key of ['__origin>__care','__care>__origin','__via>__origin'])delete A.STAGE_ENTRY[key];
const fakeTrack={id:'baker_stjoe',length:100000,metresAtMilepost:mp=>100000-mp*1609.344};
for(const [stage,eastDir] of [['whatcom_lakes',-1],['chuckanut_sr11',-1]]){
  const fork=A.STAGES[stage].forks.find(f=>f.left&&f.left===f.right);
  for(const heading of ['N','E','S','W'])for(const careDest of ['PEACEHEALTH ST JOSEPH','HARBORVIEW MEDICAL CENTER','VANCOUVER GENERAL']){
    const sides=A.resolveForkSides(fork,heading);
    Object.assign(G,{careDest,mission:{dest:careDest},junction:null});
    const track=stage==='whatcom_lakes'?fakeTrack:{...fakeTrack,id:'skagit_sr20'};
    const eastSide=/EAST/.test(sides.leftLabel)?'left':'right';
    const westSide=eastSide==='left'?'right':'left';
    const east=A.resolveStageEntry(stage,sides[eastSide],track,{entry:sides[eastSide+'Entry']});
    const west=A.resolveStageEntry(stage,sides[westSide],track,{entry:sides[westSide+'Entry']});
    check(`${stage} explicit EAST arm survives care=${careDest} heading=${heading}`,east.dir===eastDir);
    check(`${stage} explicit WEST arm survives care=${careDest} heading=${heading}`,west.dir===-eastDir);
  }
}
const destinations=[...new Set(Object.values(A.MISSION).map(m=>m.dest).filter(d=>d&&d!=='THE SCENE'))];
if(A.careHopDistances)for(const dest of destinations){
  const distances=A.careHopDistances(dest);
  for(const [id,hops] of Object.entries(distances)){
    if(!hops)continue;
    const s=A.STAGES[id],forks=s.forks||(s.fork?[s.fork]:[]);
    check(`${id} has an actual next choice toward ${dest}`,forks.some(f=>[f.left,f.right].some(to=>to&&distances[to]===hops-1)));
  }
}
report.push(`PASS ${pass} FAIL ${fail}`);
fs.writeFileSync(path.join(root,'docs/diagnostics/route_logic.txt'),report.join('\n')+'\n');
console.log(report.join('\n'));process.exitCode=fail?1:0;
