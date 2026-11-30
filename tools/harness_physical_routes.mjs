/* Walk connected calibrated roads, checking geographical continuity at every
 * load. Uncalibrated components are reported separately, never called passes. */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
globalThis.window=globalThis;
globalThis.fetch=async url=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(path.join(root,'live',url),'utf8'))});
for(const name of ['track','game'])(0,eval)(fs.readFileSync(path.join(root,'live/js/'+name+'.js'),'utf8'));
const A=AidGame,tracks={};
for(const id of AidTrack.available())tracks[id]=await AidTrack.load(id);
const ids=[...new Set(A.VERIFIED_JUNCTIONS.flatMap(j=>[j.a,j.b]))];
let pass=0,fail=0;const failures=[],journeys=[],unverified=[];
function check(name,ok){if(ok)pass++;else{fail++;if(failures.length<25)failures.push(name);}}
function gap(a,b){return Math.hypot((a.lat-b.lat)*111320,(a.lon-b.lon)*111320*Math.cos((a.lat+b.lat)*Math.PI/360));}
for(const from of ids)for(const target of ids){
  if(from===target)continue;
  let id=from,m=tracks[id].length*.37;const steps=[],seen=new Set(),departM=m;
  if(!A.stageRouteExit(id,tracks[id],m,target)?.physical){unverified.push({from,target});continue;}
  for(let guard=0;id!==target&&guard<ids.length*2;guard++){
    const exit=A.stageRouteExit(id,tracks[id],m,target);
    check(from+'>'+target+' remains on calibrated links',!!exit?.physical);
    if(!exit?.physical)break;
    const entry=exit.fork[exit.side+'Entry'],j=A.VERIFIED_JUNCTIONS.find(j=>j.node===entry.junctionNode&&[j.a,j.b].includes(id)&&[j.a,j.b].includes(exit.target));
    const separation=gap(tracks[id].geographicAt(exit.metres),tracks[exit.target].geographicAt(entry.metres));
    check(from+'>'+target+' continuous '+id+'>'+exit.target,separation<(j?.maxGapM||12));
    const key=id+'>'+exit.target+'@'+exit.metres;
    check(from+'>'+target+' does not loop',!seen.has(key));
    if(seen.has(key))break;
    seen.add(key);steps.push({from:id,to:exit.target,driveMetres:Math.abs(exit.metres-m),gapM:separation});
    id=exit.target;m=entry.metres;
  }
  check(from+'>'+target+' arrives on requested road',id===target);
  journeys.push({from,target,departM,arriveM:m,steps});
}
const via=A.stageRouteExit('nooksack_sr9',tracks.nooksack_sr9,3000,'everson_north');
const receivingRoad=exit=>A.RAMP_CONNECTIONS.find(r=>r.id===exit?.target)?.to||exit?.target;
check('SR-9 south to north drives Baker concurrency, no direct teleport',via?.physical&&receivingRoad(via)==='baker_stjoe');
const reverse=A.stageRouteExit('everson_north',tracks.everson_north,3000,'nooksack_sr9');
check('north to south also drives Baker concurrency',reverse?.physical&&receivingRoad(reverse)==='baker_stjoe');
// These are installed ramps, not synthetic planner fixtures. The crossing is
// forward-only, and changing care or holding O cannot reverse on its pavement.
const G=A.state;
for(const r of A.RAMP_CONNECTIONS){
  const t=tracks[r.id];
  check(r.id+' has both exact endpoints',Math.abs(t.length-r.length)<.001);
  for(const dest of ['ST JOSEPH','HARBORVIEW','VANCOUVER GENERAL'])for(const away of [false,true]){
    G.careDest=dest;G.dir=-1;G.junction={careAway:away};
    const f=A.STAGES[r.from].forks.find(f=>f.left===r.id||f.right===r.id);
    const arrived=A.resolveStageEntry(r.from,r.id,t,{entry:f[f.left===r.id?'leftEntry':'rightEntry'],careAway:away});
    check(r.id+' always enters forward '+dest+' '+away,arrived.dir===1&&arrived.metres===0);
  }
  Object.assign(G,{stage:A.STAGES[r.id],track:t,dir:1,distance:0,phase:A.PHASE.PLAYING,turn:null,junction:null,needReverse:true});
  check(r.id+' no wrong-way manual/dispatcher reversal',!A.armTurnaround('REDISPATCH')&&!A.reverseOfferAhead(t,20,1));
  check(r.id+' must actually traverse ramp',!A.stepConnector());
  G.distance=t.length-20;
  check(r.id+' physical end continues to intended road',A.stepConnector()&&G.junction.target===r.to&&G.junction.atM===t.length);
}
const nearby={forks:[{metres:200,left:'far'},{metres:100,left:'near'},{metres:80,left:'opposite',fromDir:-1}]};
check('nearest legal junction owns overlapping signing windows',A.nextForkIndex(nearby,{length:1000},50,1,{},null,0)===1);
check('other heading gets its own physical ramp',A.nextForkIndex(nearby,{length:1000},110,-1,{},null,0)===1);
check('passed first choice exposes next one without array reordering',A.nextForkIndex(nearby,{length:1000},120,1,{},null,0)===0);
// A one-way ramp cannot become a shortcut when the planner searches backward
// from care. Keep an alternate circuit so a wrong reverse edge is observable.
const fixtureIds=['__direct_a','__direct_ramp','__direct_b','__direct_detour'];
const fixtureLength=A.VERIFIED_JUNCTIONS.length;
function fixtureFork(to,metres,targetM,node){return {metres,left:to,right:null,junctionNode:node,
  leftEntry:{metres:targetM,dir:1,junctionNode:node}};}
Object.assign(A.STAGES,{
  __direct_a:{id:'__direct_a',forks:[fixtureFork('__direct_ramp',100,0,99001)]},
  __direct_ramp:{id:'__direct_ramp',oneWay:1,forks:[fixtureFork('__direct_a',0,100,99001),fixtureFork('__direct_b',100,0,99002)]},
  __direct_b:{id:'__direct_b',forks:[fixtureFork('__direct_ramp',0,100,99002),fixtureFork('__direct_detour',100,0,99003)]},
  __direct_detour:{id:'__direct_detour',oneWay:1,forks:[fixtureFork('__direct_b',0,100,99003),fixtureFork('__direct_a',300,0,99004)]}
});
A.VERIFIED_JUNCTIONS.push(
  {a:'__direct_a',b:'__direct_ramp',aM:100,bM:0,node:99001},
  {a:'__direct_ramp',b:'__direct_b',aM:100,bM:0,node:99002},
  {a:'__direct_b',b:'__direct_detour',aM:100,bM:0,node:99003,bToA:false},
  {a:'__direct_detour',b:'__direct_a',aM:300,bM:0,node:99004,bToA:false}
);
const fake=(id,length=300)=>({id,length});
const backward=A.stageRouteExit('__direct_b',fake('__direct_b'),50,'__direct_a');
check('reverse goal search respects one-way ramp travel',backward?.physical&&backward.target==='__direct_detour');
const inRamp=A.stageRouteExit('__direct_ramp',fake('__direct_ramp',100),75,'__direct_a');
check('mid-ramp goal change drives onward to the next connection',inRamp?.physical&&inRamp.target==='__direct_b');
const inDetour=A.stageRouteExit('__direct_detour',fake('__direct_detour'),50,'__direct_b');
check('one-way cross-road edge cannot be traversed backward',inDetour?.physical&&inDetour.target==='__direct_a');
check('past the end of a one-way road cannot propose a backwards exit',
  A.stageRouteExit('__direct_ramp',fake('__direct_ramp',100),110,'__direct_a')===null);
A.VERIFIED_JUNCTIONS.length=fixtureLength;
for(const id of fixtureIds)delete A.STAGES[id];
fs.writeFileSync(path.join(root,'docs/diagnostics/physical_routes.json'),JSON.stringify({pass,fail,failures,journeys,unverified,note:'Command-level calibrated journeys. Other components remain unrepaired; these are not frame-level visual checks.'},null,2)+'\n');
console.log(`Calibrated journeys ${journeys.length}; disconnected/unverified pairs ${unverified.length}; PASS ${pass} FAIL ${fail}`);
for(const f of failures)console.log('FAIL '+f);
process.exitCode=fail?1:0;
