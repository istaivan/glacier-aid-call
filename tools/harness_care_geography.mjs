/* Campus coordinates belong to their roads. A milepost is not a global
 * hospital address, and a through-ramp is never itself a care destination. */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
globalThis.window=globalThis;
globalThis.fetch=async url=>({ok:fs.existsSync(path.join(root,'live',url)),json:async()=>JSON.parse(fs.readFileSync(path.join(root,'live',url),'utf8'))});
for(const name of ['kernel','era','data_files','track','furniture','city','game'])(0,eval)(fs.readFileSync(path.join(root,'live/js/'+name+'.js'),'utf8'));
const A=AidGame,G=A.state,tracks={};
for(const id of AidTrack.available())tracks[id]=await AidTrack.load(id);
const hosts={
  'PEACEHEALTH ST JOSEPH':['baker_stjoe'],
  'HARBORVIEW MEDICAL CENTER':['harborview_i5'],
  'VANCOUVER GENERAL':['peacearch_vgh','fraser_vgh','lynden_vgh','point_roberts_vgh','whistler_vgh',
    'transcanada_vgh'],   // the true Trans-Canada (2026-09-18); hwy1_northshore is a feeder, not a host
  // Sea-to-Sky (2026-09-17): Squamish General and the village patrol handoff
  'SQUAMISH GENERAL':['whistler_vgh'], 'WHISTLER VILLAGE PATROL':['whistler_vgh'],
  // Kincaid Street (2026-09-18): the surveyed last mile from exit 226; the
  // MP 226 freeway finish on harborview_i5 is retained as the second host.
  'SKAGIT VALLEY HOSPITAL':['harborview_i5','kincaid_st'],
  'UNITED GENERAL':['skagit_sr20'], 'NAS WHIDBEY':['skagit_sr20'],
  'POINT ROBERTS L.Z.':['point_roberts_vgh'], 'POINT ROBERTS STATION':['point_roberts_vgh'],
  // Fraser retains its explicitly authored Abbotsford receiving pad/access.
  'ABBOTSFORD REGIONAL':['sumas_abbotsford','fraser_vgh']
};
let pass=0,fail=0;const failures=[];
function check(label,ok){if(ok)pass++;else{fail++;if(failures.length<30)failures.push(label);}}
for(const [dest,roads] of Object.entries(hosts))for(const [id,t] of Object.entries(tracks)){
  const campus=A.careCampusMetres(dest,t),exit=A.exitMetres(dest,t),present=roads.includes(id);
  check(dest+' campus belongs on '+id,present?Number.isFinite(campus)&&campus>=0&&campus<t.length:campus===null);
  check(dest+' approach belongs on '+id,present?Number.isFinite(exit)&&exit>=0&&exit<t.length:exit===null);
}
// Replay actual requestStage and two player commands with city.js loaded.
// Without campus ownership, the phantom St Joe bay consumes SPACE on I-5.
G.mission=A.MISSION.transport_stjoe;A.startRun(tracks.baker_stjoe,'baker_stjoe',3,7,20260806);A.setPhase(A.PHASE.PLAYING);
const source=fs.readFileSync(path.join(root,'live/js/main.js'),'utf8');
const begin=source.indexOf('  var stageRequestSerial = 0;'),end=source.indexOf('\n  // ---- boot',begin);
const install=new Function('global','G','loadStage','renderer','sel','PHASE','var track;\n'+source.slice(begin,end));
install(globalThis,G,async id=>{await AidFurniture.load(id);return tracks[id];},{},{era:3},A.PHASE);
const ramp=A.RAMP_CONNECTIONS.find(r=>r.id==='sunset_i5_sb_exit');
A.requestStage(ramp.from,{entry:{metres:ramp.fromM+20,dir:-1,lockDir:true,junctionNode:ramp.startNode}});
await new Promise(resolve=>setTimeout(resolve,0));
Object.assign(G,{distance:ramp.fromM+20,dir:-1,needReverse:false,turn:null,junction:null,
  approach:null,exiting:null,baying:null,onramp:null,forkGraceM:0,forksTaken:{},forkPromptIdx:-1,
  time:1800,redispatched:true,goal:0,roaming:true});
AidKernel.api.ac_sim_reset(12);G.speed=12;
A.step(.01,{throttle:1,brake:0,steer:0,forkRight:true});
check('foreign hospital cannot arm a bay while selecting a ramp',!G.approach&&!G.exiting&&!G.baying);
A.step(.01,{throttle:1,brake:0,steer:0,confirmEdge:true});
check('SPACE reaches the armed actual ramp instead of a phantom hospital',G.junction?.target===ramp.id&&G.phase===A.PHASE.JUNCTION);
fs.writeFileSync(path.join(root,'docs/diagnostics/care_geography.json'),JSON.stringify({pass,fail,failures,roads:Object.keys(tracks).length,hospitals:Object.keys(hosts).length},null,2)+'\n');
for(const f of failures)console.log('FAIL '+f);
console.log(`Hospital/road ownership PASS ${pass} FAIL ${fail}`);process.exitCode=fail?1:0;
