/* Macro command combinations: explicit STAY and objectives in old circle
 * alignments. No frame-perfect timing or copied implementation predicates. */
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
for(const explicitArm of [false,true])for(const dir of [-1,1]){
  const t=tracks.baker_stjoe;
  G.mission=A.MISSION.transport_stjoe;A.startRun(t,t.id,7,7,12345);
  const f=A.STAGES.baker_stjoe.forks.find(f=>f.left==='hannegan_rd'||f.right==='hannegan_rd');
  const m=A.forkMetres(t,f),goal=dir>0?t.length-100:100;
  Object.assign(G,{phase:A.PHASE.PLAYING,distance:m-dir*20,dir,goal,startDistance:m-dir*200,
    roaming:true,redispatched:true,turn:null,junction:null,needReverse:false,forkGraceM:0,forksTaken:{},forkPromptIdx:-1});
  AidKernel.api.ac_sim_reset(6);
  const mission=G.mission,careDest=G.careDest;
  check('choice setup',A.beginRoadChoice('harborview_i5',false));
  G.turn=null;G.needReverse=false;
  const arms=A.resolveForkSides(f,t.bearingAt(G.distance,dir));
  A.step(.01,explicitArm?{...idle,[!arms.left?'forkLeft':'forkRight']:true}:idle);
  const before=G.distance,patient=G.patient;
  A.step(.01,{...idle,confirmEdge:true});
  check('STAY clears selected itinerary '+dir+'/'+explicitArm,!G._choiceTransfer);
  check('STAY restores previous objective '+dir+'/'+explicitArm,G.goal===goal);
  check('STAY keeps position and patient mission '+dir+'/'+explicitArm,
    Math.abs(G.distance-before)<1&&G.track===t&&G.mission===mission&&G.careDest===careDest&&G.patient<=patient+.001);
  check('STAY does not load a road or end the call '+dir+'/'+explicitArm,!G.junction&&G.phase===A.PHASE.PLAYING);
  rows.push({kind:'stay',explicitArm,dir,goal:G.goal,choiceStillActive:!!G._choiceTransfer});
}
for(const r of A.RAMP_CONNECTIONS.filter(r=>r.automatic&&r.roundabout&&r.from===r.to)){
  const t=tracks[r.from],middle=(r.fromM+r.toM)/2;
  if(middle<3000||middle>t.length-3000)continue;
  const M={id:'circle-objective-'+r.id,stage:r.from,kind:'RESPONSE',dir:r.fromDir,
    fromFrac:(middle-r.fromDir*2500)/t.length,toFrac:middle/t.length,dest:'PEACEHEALTH ST JOSEPH'};
  G.mission=M;A.startRun(t,t.id,7,7,12345);
  const goal=G.goal;
  check('pickup lies beyond actual circulating pavement '+r.id,(goal-r.toM)*r.fromDir>=35);
  check('pickup stays in the local scene '+r.id,Math.abs(goal-middle)<250);
  Object.assign(G,{distance:r.fromM,dir:r.fromDir,phase:A.PHASE.PLAYING,roaming:false,redispatched:true,
    junction:null,turn:null,needReverse:false,forkArm:null,forksTaken:{},_choiceTransfer:null,_careTransfer:null,_pendingLeg:null,_legTransfer:null});
  A.stepRoundabout(idle);
  check('objective takes real through lane '+r.id,G.junction?.target===r.id);
  if(!G.junction)continue;
  const j=G.junction;
  A.requestStage(j.target,{fromStage:j.fromStage,entry:j.entry});await new Promise(resolve=>setTimeout(resolve,0));
  G.distance=G.track.length-10;G.junction=null;G.phase=A.PHASE.PLAYING;A.stepConnector();
  const out=G.junction;
  if(out){G.distance=out.atM;A.requestStage(out.target,{fromStage:out.fromStage,entry:out.entry});await new Promise(resolve=>setTimeout(resolve,0));}
  check('through lane retains reachable pickup '+r.id,G.stage.id===r.from&&G.goal===goal&&(G.goal-G.distance)*G.dir>=35&&!G.carrying);
  // Dispatch starts on a raw circle interval also belong on real pavement.
  G.mission={...M,id:'circle-start-'+r.id,kind:'TRANSPORT',fromFrac:middle/t.length,toFrac:(middle+r.fromDir*2500)/t.length};
  A.startRun(t,t.id,7,7,12345);
  check('spawn outside obsolete circle chord '+r.id,(G.distance-r.toM)*r.fromDir>=35);
  rows.push({kind:'circle',id:r.id,originalM:middle,goal,spawnM:G.distance});
}
for(const id of ['hannegan_high_sumas','flood_grid_stjoe']){
  const M=A.MISSION[id],t=tracks.baker_stjoe,L=M.legs[3],next=M.legs[4];
  G.mission=M;A.startRun(t,t.id,7,7,12345);
  const goal=L.toMP==null?t.length*L.toFrac:t.metresAtMilepost(L.toMP);
  const r=A.RAMP_CONNECTIONS.find(r=>r.automatic&&r.from===t.id&&r.fromDir===L.dir&&goal>=Math.min(r.fromM,r.toM)&&goal<=Math.max(r.fromM,r.toM));
  check(id+' uses an actual circular junction fixture',!!r);
  if(!r)continue;
  Object.assign(G,{legIndex:3,distance:r.fromM,startDistance:r.fromM-L.dir*2500,goal,dir:L.dir,
    phase:A.PHASE.PLAYING,turn:null,junction:null,needReverse:false,forkArm:null,forksTaken:{},
    _choiceTransfer:null,_careTransfer:null,_legTransfer:null,_pendingLeg:null});
  const before=G.distance;A.stepRoundabout(idle);
  const connection=A.RAMP_CONNECTIONS.find(r=>r.id===G.junction?.target);
  check(id+' takes next scripted exit without passing it first',G.legIndex===4&&G._pendingLeg===next&&connection?.to===next.stage);
  check(id+' advances at the same physical location',G.distance===before);
  rows.push({kind:'scripted-circle',id,next:G.junction?.target});
}
// Scene handoffs happen after visible driving: setup-time minimum-length
// rescues must never move the ambulance or inflate the distance already driven.
let transportSeed=0;
while(((AidKernel.api.ac_mix((transportSeed^0x5cef1e5d)>>>0)>>>7)%100)<10)transportSeed++;
for(const id of ['baker_stjoe','harborview_i5','point_roberts_vgh','smith_rd'])for(const dir of [-1,1])for(const offset of [-500,500,5000]){
  const t=tracks[id],m=t.length*.5+offset*dir;
  G.mission=A.MISSION.transport_stjoe;A.startRun(tracks.baker_stjoe,'baker_stjoe',7,7,transportSeed);
  const M={id:'handoff-position',stage:id,kind:'RESPONSE',dir,fromFrac:.5,dest:'THE SCENE'};
  Object.assign(G,{mission:M,track:t,stage:A.STAGES[id],distance:m,startDistance:m-dir*2500,
    dir,goal:m,carrying:false,careDest:'HARBORVIEW MEDICAL CENTER',seed:transportSeed,
    phase:A.PHASE.PLAYING,turn:null,junction:null,needReverse:false,roaming:false,
    legIndex:1,priorMetres:1000,_careTransfer:null,_choiceTransfer:null,_pendingLeg:null,_legTransfer:null});
  const name=id+'/'+dir+'/'+offset;
  AidKernel.api.ac_sim_reset(0);
  G._lastOdo=0;G.redispatched=true;
  A.step(.01,idle);
  check('handoff begins transport '+name,G.handedOff&&G.carrying);
  check('handoff never relocates ambulance '+name,G.distance===m&&G.track===t);
  check('handoff banks only physically driven distance '+name,Math.abs(G.priorMetres-3500)<.001);
  check('handoff retains dispatcher care order '+name,G.careDest==='HARBORVIEW MEDICAL CENTER');
  check('handoff retains call and patient '+name,G.mission===M&&G.carrying&&G.handedOff);
  if(t.divided)check('handoff waits for driven freeway turn '+name,G.dir===dir);
  rows.push({kind:'handoff',id,dir,offset,beforeM:m,afterM:G.distance,careDest:G.careDest});
}
const i=process.argv.indexOf('--report');
fs.writeFileSync(path.resolve(root,i<0?'docs/diagnostics/route_intent.json':process.argv[i+1]),JSON.stringify({pass,fail,failures,rows},null,2)+'\n');
for(const f of failures.slice(0,25))console.log('FAIL '+f);
console.log('Route intent combinations '+rows.length+'; PASS '+pass+' FAIL '+fail);
process.exitCode=fail?1:0;
