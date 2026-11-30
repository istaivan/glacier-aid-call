/* Preserve seeded dispatcher comedy while forbidding relocation on assignment. */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
globalThis.window=globalThis;
globalThis.fetch=async url=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(path.join(root,'live',url),'utf8'))});
for(const name of ['kernel','track'])(0,eval)(fs.readFileSync(path.join(root,'live/js/'+name+'.js'),'utf8'));
const baseline={AidKernel};
new Function('window',fs.readFileSync(path.join(root,'docs/diagnostics/baseline-v7_07/game.js'),'utf8'))(baseline);
(0,eval)(fs.readFileSync(path.join(root,'live/js/game.js'),'utf8'));
let pass=0,fail=0;const lines=[],counts={};
function check(name,ok){if(ok)pass++;else{fail++;if(lines.length<30)lines.push('FAIL '+name);}}
const tracks={};for(const id of ['baker_stjoe','harborview_i5','peacearch_vgh'])tracks[id]=await AidTrack.load(id);
const cases=[['baker_stjoe','transport_stjoe'],['harborview_i5','harborview_south'],['peacearch_vgh','vip_peacearch']];
const oldWarn=console.warn;let warnings=0;console.warn=()=>warnings++;
try{
  for(const [stage,mission] of cases)for(let difficulty=0;difficulty<4;difficulty++)for(let seed=1;seed<=256;seed++){
    const results=[];
    for(const game of [baseline.AidGame,AidGame]){
      const G=game.state,t=tracks[stage],M=game.MISSION[mission];
      if(!M)throw new Error('Missing fixture mission '+mission);
      Object.assign(G,{track:t,stage:game.STAGES[stage],mission:M,phase:game.PHASE.PLAYING,
        difficulty:game.DIFFICULTY[difficulty],seed,carrying:true,careDest:M.dest,
        distance:t.length*0.55,startDistance:0,goal:t.length,legLength:t.length,
        dir:1,elapsed:90,time:600,redispatched:false,turn:null,era:{decade:2000,year:2006},
        lateral:1.2,speed:22,attract:false,needReverse:false,rerouteDx:null,rerouteFrom:null,
        redispatchVoice:null});
      const position={distance:G.distance,lateral:G.lateral,dir:G.dir,track:G.track,stage:G.stage};
      const changed=game.tryRedispatch();
      check('assignment preserves position '+stage+'/'+difficulty+'/'+seed,
        Object.entries(position).every(([key,value])=>G[key]===value));
      results.push({changed,dest:G.careDest,dx:G.rerouteDx,voice:G.redispatchVoice,turn:G.turn?.exitName,needReverse:G.needReverse});
    }
    check('seeded redispatch matches v7.07 '+stage+'/'+difficulty+'/'+seed,JSON.stringify(results[0])===JSON.stringify(results[1]));
    const key=stage+'/'+AidGame.DIFFICULTY[difficulty].id;
    counts[key]=(counts[key]||0)+(results[1].changed?1:0);
  }
}finally{console.warn=oldWarn;}
for(const [stage] of cases){
  check(stage+' rookie remains protected',counts[stage+'/rookie']===0);
  check(stage+' veteran retains active redispatch',counts[stage+'/veteran']>0);
  check(stage+' arcade remains more fickle',counts[stage+'/arcade']>counts[stage+'/veteran']);
}
// A scripted leg boundary must not undo a radio order or respawn the rig.
for(const reverse of [false,true]){
  const G=AidGame.state,t=tracks.baker_stjoe;
  const mission={id:'continuity-fixture',dest:'PEACEHEALTH ST JOSEPH',kind:'TRANSPORT',legs:[
    {stage:t.id,dir:1,fromFrac:0,toFrac:0.55},
    {stage:t.id,dir:reverse?-1:1,fromFrac:0.50,toFrac:reverse?0.2:0.85}]};
  Object.assign(G,{mission,track:t,stage:AidGame.STAGES[t.id],legIndex:0,dir:1,
    distance:t.length*0.55,startDistance:0,priorMetres:0,goal:t.length*0.55,legLength:t.length*0.55,
    careDest:'HARBORVIEW MEDICAL CENTER',carrying:true,redispatched:true,turn:null,
    phase:AidGame.PHASE.PLAYING,needReverse:false,difficulty:AidGame.DIFFICULTY[3]});
  const before=G.distance;
  check('same-road leg advances',AidGame.advanceMissionLeg());
  check('leg boundary preserves dispatch order',G.careDest==='HARBORVIEW MEDICAL CENTER');
  check('leg boundary preserves physical position',G.distance===before);
  check('leg boundary keeps stated objective',G.goal===t.length*(reverse?0.2:0.85));
  check('reversal is driven rather than instant',G.dir===1&&G.needReverse===reverse);
  check('distance accounting includes a leg starting at zero',G.priorMetres>=before);
}
// The physical entry chosen by the junction owns the arrival. Scripted leg
// origins are briefing metadata, not a second spawn after the road is loaded.
for(const [stage] of cases)for(const reverse of [false,true]){
  const G=AidGame.state,t=tracks[stage],arrival=t.length*0.4;
  const L={stage,dir:reverse?-1:1,fromFrac:0.7,toFrac:reverse?0.2:0.8};
  Object.assign(G,{track:t,stage:AidGame.STAGES[stage],mission:{dest:'HARBORVIEW MEDICAL CENTER',legs:[L]},
    legIndex:0,_pendingLeg:L,distance:arrival,dir:1,goal:0,turn:null,needReverse:false,
    careDest:'HARBORVIEW MEDICAL CENTER',difficulty:AidGame.DIFFICULTY[3]});
  check('loaded leg accepts its own road',AidGame.applyPendingLegAfterStageLoad(t));
  check('loaded leg preserves junction arrival',G.distance===arrival);
  check('loaded leg keeps explicit objective',G.goal===t.length*(reverse?0.2:0.8));
  check('loaded leg keeps care order',G.careDest==='HARBORVIEW MEDICAL CENTER');
  check('loaded leg drives necessary reversal',G.dir===1&&G.needReverse===reverse);
  check('loaded leg is consumed exactly once',!AidGame.applyPendingLegAfterStageLoad(t));
  const unrelated={stage:stage==='baker_stjoe'?'harborview_i5':'baker_stjoe',dir:1,toFrac:0.9};
  G._pendingLeg=unrelated;
  check('unrelated road cannot consume scripted leg',!AidGame.applyPendingLegAfterStageLoad(t)&&G._pendingLeg===unrelated&&G.distance===arrival);
  G._pendingLeg=null;
}
lines.push(JSON.stringify(counts,null,2),'Expected missing-campus routing warnings observed: '+warnings,`PASS ${pass} FAIL ${fail}`);
fs.writeFileSync(path.join(root,'docs/diagnostics/redispatch.txt'),lines.join('\n')+'\n');
console.log(lines.join('\n'));process.exitCode=fail?1:0;
