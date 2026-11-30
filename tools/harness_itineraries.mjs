/* Command-level journeys: finish a leg, drive its connecting forks, load each
 * actual road, keep radio orders, and apply the next goal exactly once. */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
globalThis.window=globalThis;
globalThis.fetch=async url=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(path.join(root,'live',url),'utf8'))});
for(const name of ['kernel','era','track','furniture','game'])(0,eval)(fs.readFileSync(path.join(root,'live/js/'+name+'.js'),'utf8'));
const A=AidGame,G=A.state,tracks={};
for(const id of AidTrack.available()) tracks[id]=await AidTrack.load(id);
let pass=0,fail=0,requests=0;const report=[],journeys=[];
const check=(name,ok)=>{if(ok)pass++;else{fail++;if(report.length<40)report.push('FAIL '+name);}};
A.requestStage=()=>{requests++;};
function end(L,t) {
  let m=L.toMP==null?NaN:t.metresAtMilepost(L.toMP);
  if(!Number.isFinite(m))m=t.length*(L.toFrac??(L.dir>0?.97:.03));
  return Math.max(0,Math.min(t.length-40,m));
}
for(const M of Object.values(A.MISSION))for(let index=0;index<(M.legs?.length||0)-1;index++){
  const prev=M.legs[index],next=M.legs[index+1],t=tracks[prev.stage||M.stage||'baker_stjoe'];
  const start=end(prev,t),care='HARBORVIEW MEDICAL CENTER';
  const name=M.id+'/'+index;
  Object.assign(G,{track:t,stage:A.STAGES[t.id],mission:M,legIndex:index,distance:start,
    startDistance:0,dir:prev.dir||1,goal:start,careDest:care,carrying:true,priorMetres:0,
    phase:A.PHASE.PLAYING,difficulty:A.DIFFICULTY[2],time:1200,seed:7,era:{year:1986,decade:1980},
    turn:null,junction:null,approach:null,baying:null,exiting:null,onramp:null,
    _pendingLeg:null,_legTransfer:null,needReverse:false,forksTaken:{}});
  const beforeRequests=requests;
  check(name+' advances',A.advanceMissionLeg());
  check(name+' cannot load or move at assignment',requests===beforeRequests&&G.track===t&&G.distance===start);
  check(name+' preserves radio care',G.careDest===care);
  const assignedIndex=G.legIndex,route=[];
  if(next.stage&&next.stage!==t.id){
    check(name+' duplicate completion cannot consume another leg',A.advanceMissionLeg()&&G.legIndex===assignedIndex);
  }
  for(let step=0;G._pendingLeg&&step<32;step++){
    const exit=G._legTransfer?.exit;
    check(name+' has a playable connector '+G.stage.id,!!exit);
    if(!exit)break;
    // Drive command arrives at the source station. Animation is verified in
    // the existing control suite; no per-frame combinatorial multiplication.
    G.distance=exit.metres;G.dir=exit.approachDir||1;G.needReverse=false;G.turn=null;
    G.forksTaken={};G.forkArm=null;G.junction=null;G.phase=A.PHASE.PLAYING;
    if(exit.approachDir){
      G.dir=-exit.approachDir;
      check(name+' wrong carriageway requires a driven reverse, not the ramp',!A.stepMissionTransfer({})&&!G.junction&&G.needReverse);
      G.dir=exit.approachDir;G.needReverse=false;G.turn=null;
    }
    check(name+' commits the actual fork '+G.stage.id,A.stepMissionTransfer({}));
    const J=G.junction;
    if(!J)break;
    check(name+' source junction and target agree',J.atM===exit.metres&&J.target===exit.target);
    const target=tracks[J.target];
    const entry=A.resolveStageEntry(G.stage.id,J.target,target,{entry:J.entry,missionTransfer:true});
    check(name+' destination entry is finite and bounded',Number.isFinite(entry.metres)&&entry.metres>=0&&entry.metres<=target.length&&Math.abs(entry.dir)===1);
    route.push({from:G.stage.id,to:J.target,at:J.atM,entry:entry.metres,physical:!!exit.physical});
    Object.assign(G,{track:target,stage:A.STAGES[J.target],distance:entry.metres,
      dir:entry.dir,startDistance:entry.metres,phase:A.PHASE.PLAYING,junction:null,turn:null});
    const landing=G.distance;
    check(name+' new road accepts itinerary',A.applyPendingLegAfterStageLoad(target));
    check(name+' applying leg never respawns',G.distance===landing&&G.legIndex===assignedIndex&&G.careDest===care);
  }
  check(name+' reaches its declared road without skipping a leg',!G._pendingLeg&&G.stage.id===(next.stage||t.id)&&G.legIndex===index+1);
  check(name+' retains stated endpoint',Math.abs(G.goal-end(next,G.track))<.001);
  journeys.push({mission:M.id,fromLeg:index,toLeg:index+1,route});
}
// One command crosses the direction-change boundary. The rest of that game
// step must not score/advance using the heading from before the manoeuvre.
for(const id of ['hannegan_rd','church_mtn_rd','smith_rd']) {
  const t=tracks[id];
  const M={id:'return-boundary',stage:id,kind:'TRANSPORT',dest:'PEACEHEALTH ST JOSEPH',legs:[
    {stage:id,dir:1,fromFrac:.1,toFrac:.9},
    {stage:id,dir:-1,fromFrac:.9,toFrac:.1},
    {stage:'baker_stjoe',dir:1,toFrac:.95}]};
  Object.assign(G,{mission:M,track:t,stage:A.STAGES[id],legIndex:1,dir:1,
    distance:t.length-20,startDistance:t.length*.9,goal:t.length*.1,legLength:t.length*.8,
    phase:A.PHASE.PLAYING,needReverse:true,carrying:true,careDest:M.dest,
    _pendingLeg:null,_legTransfer:null,junction:null,forksTaken:{},time:1000,patient:1,
    approach:null,baying:null,exiting:null,onramp:null,sideRoad:null,event:null,roaming:false,
    turn:{leg:1,t:10,atM:t.length-20,why:'NEXT LEG',divided:false,legs:{exit:2,cross:2,ramp:3}}});
  AidKernel.api.ac_sim_reset(8);
  A.step(.1,{throttle:0,brake:0,steer:0});
  check(id+' crosses onto the return direction',G.dir===-1&&!G.needReverse);
  check(id+' cannot falsely finish a return before driving it',G.legIndex===1&&!G._pendingLeg&&G.goal===t.length*.1);
}
// An intermediate rendezvous is not a delivery to the final hospital.
// A changed care order must not cause the campus guard to swallow this leg.
{
  const t=tracks.harborview_i5;
  const M={id:'intermediate-care-order',stage:t.id,kind:'TRANSPORT',dest:'SKAGIT VALLEY HOSPITAL',legs:[
    {stage:t.id,dir:1,fromFrac:.05,toFrac:.15},
    {stage:'skagit_sr20',dir:1,toFrac:.4}]};
  G.mission=M;A.startRun(t,t.id,3,7,19);
  Object.assign(G,{phase:A.PHASE.PLAYING,legIndex:0,carrying:true,careDest:M.dest,
    startDistance:t.length*.05,distance:t.length*.15,goal:t.length*.15,
    dir:1,needReverse:false,time:1800,redispatched:true,turn:null,approach:null,
    baying:null,exiting:null,onramp:null,sideRoad:null,roaming:false});
  AidKernel.api.ac_sim_reset(0);
  A.step(.01,{throttle:0,brake:1,steer:0});
  check('intermediate rendezvous survives a different final care campus',G.legIndex===1&&!!G._pendingLeg);
  check('intermediate rendezvous retains the dispatcher care order',G.careDest===M.dest);
}
// A committed junction is still travelling, even inside the arrival window
// of the old road. It cannot finish that road or emit a zero-distance fault.
{
  const t=tracks.baker_stjoe,M=A.MISSION.transport_stjoe;
  G.mission=M;A.startRun(t,t.id,3,7,19);
  const pin=A.VERIFIED_JUNCTIONS.find(j=>j.b==='smith_rd').aM;
  Object.assign(G,{phase:A.PHASE.JUNCTION,distance:pin-5,startDistance:pin-5,goal:pin,
    dir:1,time:1800,redispatched:true,roaming:false,needReverse:false,
    approach:null,exiting:null,baying:null,onramp:null,turn:null,
    junction:{t:0,dur:2.2,atM:pin,target:'smith_rd',dir:1}});
  AidKernel.api.ac_sim_reset(5);
  const errors=[],old=console.error;console.error=(...args)=>errors.push(args.join(' '));
  try{A.step(.01,{throttle:1,brake:0,steer:0});}finally{console.error=old;}
  check('committed junction cannot complete the old road or report a false zero-distance mission',
    G.phase===A.PHASE.JUNCTION&&!!G.junction&&errors.length===0);
}
report.push(`Journeys: ${journeys.length}`,`PASS ${pass} FAIL ${fail}`);
fs.writeFileSync(path.join(root,'docs/diagnostics/itineraries.json'),JSON.stringify({pass,fail,journeys},null,2)+'\n');
console.log(report.join('\n'));process.exitCode=fail?1:0;
