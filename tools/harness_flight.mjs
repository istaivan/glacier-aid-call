/* Execute flight and mixed-mode handoffs against the real game and kernel. */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
globalThis.window=globalThis;
globalThis.fetch=async url=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(path.join(root,'live',url),'utf8'))});
for(const name of ['kernel','track','game'])(0,eval)(fs.readFileSync(path.join(root,'live/js/'+name+'.js'),'utf8'));
let pass=0,fail=0;const lines=[];
function check(name,ok){if(ok)pass++;else{fail++;lines.push('FAIL '+name);}}
const t=await AidTrack.load('baker_stjoe'),G=AidGame.state,k=AidKernel.api;
for(const care of ['HARBORVIEW MEDICAL CENTER','SKAGIT VALLEY HOSPITAL']){
  Object.assign(G,{track:t,stage:AidGame.STAGES[t.id],mission:AidGame.MISSION.air_glacier_harborview,
    legIndex:0,careDest:care,carrying:true,airEnabled:true,dir:1,distance:t.metresAtMilepost(33.28),
    startDistance:t.metresAtMilepost(44),difficulty:AidGame.DIFFICULTY[1],
    era:{year:2006,decade:2000},seed:7,time:1000,elapsed:100,patient:0.8,attract:false,
    phase:AidGame.PHASE.PLAYING,turn:null,_pendingLeg:null,_legTransfer:null});
  let requests=0,target=null;
  AidGame.requestStage=id=>{requests++;target=id;};
  check('mixed mission starts real flight',AidGame.startFlight(G.distance,G.mission.dest));
  const F=G.flight,st=Math.max(0,Math.min(t.n-1,Math.round(F.to/t.step)));
  k.ac_heli_reset(0,F.to,t.roadZ[st]+3,0,F.dir);
  AidGame.step(1/60,{cyclic:0,collective:0,yaw:0});
  check('intermediate landing keeps current care order '+care,G.careDest===care);
  check('landing advances exactly one ground leg',G.legIndex===1&&AidGame.activeKind()==='TRANSPORT');
  check('landing keeps the rig on its actual road until the connecting junction',
    requests===0&&G.track===t&&G._legTransfer?.target==='harborview_i5');
  check('landing clears flight and queues road handoff',G.flight===null&&G._pendingLeg&&G.phase==='PLAYING');
}
lines.push(`PASS ${pass} FAIL ${fail}`);
fs.writeFileSync(path.join(root,'docs/diagnostics/flight.txt'),lines.join('\n')+'\n');
console.log(lines.join('\n'));process.exitCode=fail?1:0;
