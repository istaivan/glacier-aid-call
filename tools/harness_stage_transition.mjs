/* Exercise real requestStage completion and direction-dependent fork choices. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
globalThis.window=globalThis;
(0,eval)(fs.readFileSync(path.join(root,'live/js/game.js'),'utf8'));
const report=[];let pass=0,fail=0;
function check(name,ok){if(ok)pass++;else{fail++;report.push('FAIL '+name);}}
const fork={left:'branch',right:null,leftLabel:'BRANCH',rightLabel:'STAY',turn:'N',leftEntry:{metres:123,dir:-1}};
// Table authors used both slots for single branches. Compass handedness
// must be independent of that storage choice and carry the whole arm.
for (const turn of ['N','E','S','W']) for (const stored of ['left','right']) {
  const entry={metres:321,dir:1}, other=stored==='left'?'right':'left';
  const single={turn,[stored]:'branch',[other]:null,[stored+'Label']:'BRANCH',
    [other+'Label']:'STAY',[stored+'Entry']:entry};
  for(const [heading,left,right] of [['N','W','E'],['E','N','S'],['S','E','W'],['W','S','N']]) {
    if(turn!==left&&turn!==right)continue;
    const resolved=AidGame.resolveForkSides(single,heading), side=turn===left?'left':'right';
    check(`${stored}-stored ${turn} branch while heading ${heading} has correct key and entry`,
      resolved[side]==='branch'&&resolved[side+'Entry']===entry&&resolved[side+'Label']==='BRANCH');
  }
}
if(!AidGame.resolveForkSides)check('direction-dependent fork resolver is testable',false);
else {
  const east=AidGame.resolveForkSides(fork,'E'),west=AidGame.resolveForkSides(fork,'W');
  check('eastbound north turn retains left entry',east.left==='branch'&&east.leftEntry===fork.leftEntry);
  check('westbound north turn moves destination AND entry to right',west.right==='branch'&&west.rightEntry===fork.leftEntry&&west.leftEntry==null);
  check('fork declarations remain unchanged',fork.left==='branch'&&fork.right===null);
}
const source=fs.readFileSync(path.join(root,'live/js/main.js'),'utf8');
for(const [name,incoming,departure,side] of [
  ['southbound off-ramp',143.241,159.873,'right'],
  ['northbound off-ramp',347.266,8.793,'right'],
  ['southbound loop',240.008,269.494,'right'],
  ['western entrance',61.748,10.659,'left'],
  ['NB entrance from east',248.471,323.842,'right'],
  ['NB entrance from west',68.471,323.842,'left']]){
  const entry={metres:0,dir:1};
  const arm=AidGame.resolveForkSides({left:'ramp',right:null,leftEntry:entry,departureBearing:departure},incoming);
  check(name+' key follows actual shallow departure angle',arm[side]==='ramp'&&arm[side+'Entry']===entry);
}
const sumas=AidGame.STAGES.everson_north.forks.find(f=>f.right==='sumas_north');
check('split Sumas arm keeps north instead of inheriting Pole Road west',sumas.turn==='N'&&
  AidGame.resolveForkSides(sumas,'E').left==='sumas_north');
check('unknown heading retains declaration instead of inventing a right turn',
  AidGame.resolveForkSides({left:'branch',right:null},null).left==='branch');
const begin=source.indexOf('  var stageRequestSerial = 0;');
const end=source.indexOf('\n  // ---- boot',begin);
const install=new Function('global','G','loadStage','renderer','sel','PHASE',
  'var track;\n'+source.slice(begin,end)+'\nreturn global.AidGame.requestStage;');
async function scenario(pending,mode){
  const G={stage:{id:'origin'},dir:1,mission:{id:'chain',stage:'origin'},careDest:'CARE',carrying:true,
    time:100,difficulty:{id:'normal'},seed:7};
  const track={id:'target',length:10000};
  const api={STAGES:{target:{id:'target'},newer:{id:'newer'},origin:{id:'origin'}},resolveStageEntry:()=>({metres:100,dir:1,clear:160}),
    applyPendingLegAfterStageLoad:()=>{if(!pending)return false;G.goal=1200;G.distance=100;G.legLength=1100;return true;},
    stageServesMission:()=>true,retargetCareGoal:()=>{G.goal=9000;return {ok:true};},
    secondsFor:()=>100,armCheckpoints(){},say(){},setPhase(p){G.phase=p;}};
  const env={AidGame:api,AidKernel:{api:{ac_set_roadway(){},ac_traffic_reset(){}}}};
  const deferred={};
  const request=install(env,G,mode?id=>new Promise((resolve,reject)=>{deferred[id]={resolve,reject};}):()=>Promise.resolve(track),{}, {era:5},{PLAYING:'PLAYING'});
  request('target');
  if(mode){
    if(mode==='cancel')request('origin');
    else if(mode==='restart')G.mission={id:'new mission'};
    else {
      request('newer');deferred.newer.resolve({id:'newer',length:10000});
      await new Promise(resolve=>setTimeout(resolve,0));
      G.phase='PAUSED';
    }
    if(mode==='reject')deferred.target.reject(new Error('stale failure'));
    else deferred.target.resolve(track);
  }
  await new Promise(resolve=>setTimeout(resolve,0));
  return G;
}
const scripted=await scenario(true),voluntary=await scenario(false);
check('loaded scripted leg retains its intermediate goal',scripted.goal===1200&&scripted.legLength===1100);
check('voluntary fork still retargets care',voluntary.goal===9000);
check('both transitions resume play',scripted.phase==='PLAYING'&&voluntary.phase==='PLAYING');
const raced=await scenario(false,'race'),rejected=await scenario(false,'reject');
check('slow old load cannot replace latest stage',raced.stage.id==='newer'&&raced.phase==='PAUSED');
check('stale failure cannot unpause new stage',rejected.stage.id==='newer'&&rejected.phase==='PAUSED');
check('same-stage cancellation invalidates pending load',(await scenario(false,'cancel')).stage.id==='origin');
check('changed mission invalidates pending load',(await scenario(false,'restart')).stage.id==='origin');
for(const bad of [{metres:NaN,dir:1},{metres:-1,dir:1},{metres:10001,dir:1},{metres:100,dir:0}]){
  const origin={id:'origin',length:5000},target={id:'target',length:10000};
  const G={track:origin,stage:{id:'origin'},distance:1234,dir:1,mission:{id:'run'},careDest:'CARE'};
  const renderer={track:origin};let failures=0;
  const api={STAGES:{target:{id:'target'}},resolveStageEntry:()=>bad,setPhase:p=>{G.phase=p;}};
  const request=install({AidGame:api},G,()=>Promise.resolve(target),renderer,{}, {PLAYING:'PLAYING'});
  const oldError=console.error;console.error=()=>{failures++;};
  try{request('target');await new Promise(resolve=>setTimeout(resolve,0));}finally{console.error=oldError;}
  check('invalid arrival preserves source world '+JSON.stringify(bad),
    failures===1&&G.track===origin&&renderer.track===origin&&G.stage.id==='origin'&&G.distance===1234&&G.dir===1&&G.phase==='PLAYING');
}
report.push(`PASS ${pass} FAIL ${fail}`);
fs.writeFileSync(path.join(root,'docs/diagnostics/stage_transition.txt'),report.join('\n')+'\n');
console.log(report.join('\n'));process.exitCode=fail?1:0;
