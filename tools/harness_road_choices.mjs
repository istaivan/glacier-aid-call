/* Preserve distant menu destinations by driving the calibrated connecting
 * roads. Exercise the actual loader; command steps replace long highway miles. */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
globalThis.window=globalThis;
globalThis.fetch=async url=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(path.join(root,'live',url),'utf8'))});
for(const name of ['kernel','era','track','furniture','city','game'])(0,eval)(fs.readFileSync(path.join(root,'live/js/'+name+'.js'),'utf8'));
const A=AidGame,G=A.state,tracks={};
for(const id of AidTrack.available())tracks[id]=await AidTrack.load(id);
const main=fs.readFileSync(path.join(root,'live/js/main.js'),'utf8');
const start=main.indexOf('  var stageRequestSerial = 0;'),end=main.indexOf('\n  // ---- boot',start);
new Function('global','G','loadStage','renderer','sel','PHASE','var track;\n'+main.slice(start,end))(
  globalThis,G,async id=>tracks[id],{},{era:3},A.PHASE);
const original=JSON.parse(fs.readFileSync(path.join(root,'docs/diagnostics/road_choices_v7_32.json')));
let pass=0,fail=0;const failures=[],journeys=[],unverified=[];
function check(name,ok){if(ok)pass++;else{fail++;if(failures.length<30)failures.push(name);}}
const gap=(a,b)=>Math.hypot((a.lat-b.lat)*111320,(a.lon-b.lon)*111320*Math.cos((a.lat+b.lat)*Math.PI/360));
const idle={throttle:0,brake:0,steer:0};
for(const old of original){
  const t=tracks[old.from],target=old.to;
  if(!A.stageRouteExit(old.from,t,t.length*.5,target)?.physical){unverified.push(old);continue;}
  for(const away of [false,true]){
    const M={id:'road-choice-'+old.from,stage:old.from,kind:'TRANSPORT',dir:1,
      fromFrac:.01,toFrac:.99,dest:'PEACEHEALTH ST JOSEPH'};
    // Fixture: a player already driving this road after leaving the mission corridor.
    G.mission=A.MISSION.transport_stjoe;A.startRun(tracks.baker_stjoe,'baker_stjoe',3,7,12345);
    Object.assign(G,{mission:M,track:t,stage:A.STAGES[t.id],distance:t.length*.1,
      startDistance:t.length*.1,goal:t.length*.9,dir:1});
    Object.assign(G,{phase:A.PHASE.PLAYING,roaming:true,redispatched:true,time:1800,
      junction:null,turn:null,needReverse:false,approach:null,exiting:null,baying:null});
    const menu=(A.STAGES[old.from].forks||[]).find(f=>['left','right'].some(s=>f[s]===target&&f[s+'Label']===old.label));
    const arm=menu&&(menu.left===target&&menu.leftLabel===old.label?'left':'right');
    const selectedEntry=menu&&menu[arm+'Entry']?{...menu[arm+'Entry'],
      forceDir:menu.left===menu.right||menu[arm+'Entry'].forceDir}:null;
    const before=G.distance;
    check('selecting '+old.from+'>'+target+' retains position',A.beginRoadChoice(target,away,selectedEntry)&&G.track===t&&G.distance===before&&!G.junction);
    const route=[];
    for(let guard=0;G._choiceTransfer&&guard<70;guard++){
      const exit=G._choiceTransfer.exit;
      check('every planned choice hop has surveyed pavement',!!exit?.physical);
      if(!exit?.physical)break;
      const source=G.track;
      const dir=exit.approachDir||(exit.metres>G.distance?1:-1);
      // Command: drive to the junction from its permitted approach direction.
      Object.assign(G,{distance:Math.max(0,Math.min(source.length,exit.metres-dir*20)),dir,
        needReverse:false,turn:null,junction:null,forkArm:null,forksTaken:{},phase:A.PHASE.PLAYING});
      A.stepChoiceTransfer(idle);
      const J=G.junction;
      check('choice commits only at its next real junction',J?.target===exit.target&&J.atM===exit.metres&&J.choiceTransfer);
      if(!J)break;
      G.distance=J.atM;
      A.requestStage(J.target,{fromStage:J.fromStage,entry:J.entry,careAway:J.careAway,choiceTransfer:true});
      await new Promise(resolve=>setTimeout(resolve,0));
      const separation=gap(source.geographicAt(exit.metres),G.track.geographicAt(G.distance));
      const junction=A.VERIFIED_JUNCTIONS.find(j=>j.node===J.entry?.junctionNode&&[j.a,j.b].includes(source.id)&&[j.a,j.b].includes(G.stage.id));
      check('actual loader stays at the physical connection',G.stage.id===J.target&&separation<(junction?.maxGapM||12));
      check('road choices retain patient mission and care order',G.mission===M&&G.careDest===M.dest&&G.carrying&&G.phase===A.PHASE.PLAYING);
      route.push({from:source.id,to:G.stage.id,gapM:separation});
    }
    check('logical choice reaches requested destination '+old.from+'>'+target,!G._choiceTransfer&&G.stage.id===target);
    if(old.from==='whatcom_lakes'&&target==='baker_stjoe')
      check('Britton retains distinct EAST/WEST intent after driving the missing street',G.dir===selectedEntry.dir*(away?-1:1));
    journeys.push({from:old.from,to:target,away,route});
  }
}
// The actual two-key menu interaction must plan first, not load remote I-5.
{
  const t=tracks.kelly_rd,M={id:'kelly-choice',stage:t.id,kind:'TRANSPORT',dir:1,fromFrac:.1,toFrac:.99,dest:'PEACEHEALTH ST JOSEPH'};
  G.mission=M;A.startRun(t,t.id,3,7,12345);
  const f=A.STAGES[t.id].forks.find(f=>f.left==='i5_north_peacearch');
  Object.assign(G,{phase:A.PHASE.PLAYING,distance:A.forkMetres(t,f)-20,dir:1,goal:t.length,
    roaming:true,redispatched:true,turn:null,needReverse:false,forkGraceM:0,forksTaken:{},forkPromptIdx:-1});
  AidKernel.api.ac_sim_reset(6);
  const arms=A.resolveForkSides(f,t.bearingAt(G.distance,1));
  A.step(.01,{...idle,[arms.left==='i5_north_peacearch'?'forkLeft':'forkRight']:true});
  A.step(.01,{...idle,confirmEdge:true});
  check('A/D then SPACE on distant freeway choice starts a driven itinerary',
    G.stage.id==='kelly_rd'&&G._choiceTransfer?.target==='i5_north_peacearch'&&!G.junction);
}
fs.writeFileSync(path.join(root,'docs/diagnostics/road_choice_journeys.json'),JSON.stringify({pass,fail,failures,journeys,unverified,
  note:'Command journeys through actual asynchronous loader, not frame-by-frame or unverified component certification.'},null,2)+'\n');
for(const failure of failures)console.log('FAIL '+failure);
console.log(`Road-choice journeys ${journeys.length}; unverified choices ${unverified.length}; PASS ${pass} FAIL ${fail}`);
process.exitCode=fail?1:0;
