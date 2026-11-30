/* Directed entry/exit commands through the actual asynchronous stage loader. */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
globalThis.window=globalThis;
globalThis.fetch=async url=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(path.join(root,'live',url),'utf8'))});
for(const name of ['kernel','era','track','furniture','city','game'])(0,eval)(fs.readFileSync(path.join(root,'live/js/'+name+'.js'),'utf8'));
const A=AidGame,G=A.state,tracks={};
for(const id of AidTrack.available())tracks[id]=await AidTrack.load(id);
const main=fs.readFileSync(path.join(root,'live/js/main.js'),'utf8'),start=main.indexOf('  var stageRequestSerial = 0;'),end=main.indexOf('\n  // ---- boot',start);
new Function('global','G','loadStage','renderer','sel','PHASE','var track;\n'+main.slice(start,end))(globalThis,G,async id=>tracks[id],{},{era:7},A.PHASE);
let pass=0,fail=0;const failures=[],rows=[];
const check=(name,ok)=>{if(ok)pass++;else{fail++;failures.push(name);}};
const idle={throttle:0,brake:0,steer:0};
for(const r of A.RAMP_CONNECTIONS.filter(r=>r.roundabout))for(const era of [0,7])for(const away of [false,true])for(const carrying of [false,true]){
  G.mission=A.MISSION.transport_stjoe;A.startRun(tracks.baker_stjoe,'baker_stjoe',era,7,444);
  const source=tracks[r.from],goal=r.fromDir>0?source.length-40:40;
  Object.assign(G,{track:source,stage:A.STAGES[r.from],distance:r.fromM-r.fromDir*20,
    startDistance:r.fromM-r.fromDir*100,goal,legLength:Math.abs(goal-r.fromM)+100,
    dir:r.fromDir,phase:A.PHASE.PLAYING,roaming:true,redispatched:true,time:45,carrying,
    junction:null,turn:null,needReverse:false,approach:null,exiting:null,baying:null,
    forksTaken:{},forkGraceM:0,forkPromptIdx:-1,_choiceTransfer:null,_careTransfer:null,_legTransfer:null,_pendingLeg:null});
  const prefix=r.id+' era='+era+' away='+away+' carrying='+carrying;
  const mission=G.mission,oldStart=G.startDistance,careDest=G.careDest;
  if(r.automatic){
    check(prefix+' waits until entry',!A.stepRoundabout(idle));
    G.distance=r.fromM;A.stepRoundabout(idle);
  } else {
    const f=G.stage.forks.find(f=>f.left===r.id||f.right===r.id);
    const arms=A.resolveForkSides(f,source.bearingAt(G.distance,G.dir));
    A.step(.01,{...idle,[arms.left===r.id?'forkLeft':'forkRight']:true});
    A.step(.01,{...idle,confirmEdge:true,careAway:away});
  }
  const J=G.junction;
  check(prefix+' chooses the actual connector',J?.target===r.id&&J.atM===r.fromM);
  if(!J)continue;
  G.distance=J.atM;A.requestStage(J.target,{fromStage:J.fromStage,entry:J.entry,careAway:J.careAway});
  await new Promise(resolve=>setTimeout(resolve,0));
  check(prefix+' loads short surveyed pavement at its origin',G.stage.id===r.id&&G.distance===0&&G.dir===1);
  check(prefix+' has high-resolution real ring geometry',G.track.worldFromGeography&&G.track.step<=5.01);
  // Command: drive the connector to its physical end. Browser smoke supplies
  // the uninterrupted full-length vehicle/renderer exercise separately.
  G.distance=G.track.length;G.phase=A.PHASE.PLAYING;G.junction=null;
  check(prefix+' automatic exit commits',A.stepConnector());
  const exit=G.junction;
  A.requestStage(exit.target,{fromStage:exit.fromStage,entry:exit.entry,careAway:exit.careAway});
  await new Promise(resolve=>setTimeout(resolve,0));
  check(prefix+' exact receiving station and legal merge',G.stage.id===r.to&&Math.abs(G.distance-r.toM)<.001&&G.dir===r.joinDir);
  check(prefix+' mission and patient load survive',G.mission===mission&&G.carrying===carrying);
  if(r.automatic && r.from===r.to){
    check(prefix+' same objective survives through circle',G.goal===goal&&G.startDistance===oldStart&&G.roaming);
    check(prefix+' circle grants no extra time',G.time<=45);
    check(prefix+' resume state consumed',!G._circleResume);
    check(prefix+' does not enter opposite flow after merge',!A.stepRoundabout(idle));
  } else if(r.automatic) {
    check(prefix+' default road-end continuation keeps patient destination',G.careDest===careDest);
    check(prefix+' default continuation consumes resume record',!G._circleResume&&G.phase===A.PHASE.PLAYING);
  }
  rows.push({id:r.id,era,away,carrying,goal:G.goal,time:G.time});
}
fs.writeFileSync(path.join(root,'docs/diagnostics/roundabout_journeys.json'),JSON.stringify({pass,fail,failures,rows},null,2)+'\n');
for(const f of failures.slice(0,25))console.log('FAIL '+f);
console.log('Roundabout command journeys '+rows.length+'; PASS '+pass+' FAIL '+fail);
process.exitCode=fail?1:0;
