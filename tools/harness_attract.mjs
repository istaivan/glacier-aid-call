/* Exercise the real title-demo controller with controlled asynchronous loads. */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const source=fs.readFileSync(path.join(root,'live/js/main.js'),'utf8');
const begin=source.indexOf('  var attract = (function () {');
const end=source.indexOf('\n  })();',begin)+'\n  })();'.length;
if(begin<0||end<=begin)throw new Error('Attract controller not found');
const install=new Function('global','G','sel','PHASE','PINNED','pinnedOr','loadStage','applyEra','renderer','track',source.slice(begin,end)+'\nreturn attract;');
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
let pass=0,fail=0;const failures=[];
function check(name,ok){if(ok)pass++;else{fail++;failures.push(name);}}
function fixture(){
  const G={phase:'SPLASH',mission:{id:'old'},distance:0},sel={month:7,era:3,seed:7,units:'mph'},calls=[],loads=[],frames=[];
  const game={DIFFICULTY:[{},{}],chooseable:()=>[{id:'demo',stage:'unloaded_road'}],
    rollCall:()=>({}),setPhase:p=>{G.phase=p;},
    startRun:(...args)=>{calls.push(args);G.track=args[0];G.phase='PLAYING';},
    step:()=>{if(G.phase==='PLAYING')G.distance+=10;}};
  const renderer={snapCamera(){},update:()=>frames.push(G.phase)};
  const a=install({AidGame:game},G,sel,{SPLASH:'SPLASH',PLAYING:'PLAYING'}, {},(_,v)=>v,
    id=>new Promise(resolve=>loads.push({id,resolve})),()=>{},renderer,{id:'old'});
  return {a,G,calls,loads,frames};
}
{
  const f=fixture();f.a.step(.1);
  check('cold demo loads its declared road',f.loads.length===1&&f.loads[0].id==='unloaded_road');
  check('loading does not start against an unrelated track',f.calls.length===0);
  const t={id:'unloaded_road'};f.loads[0].resolve(t);await tick();
  check('startRun receives the actual track and all five parameters',f.calls.length===1&&f.calls[0][0]===t&&f.calls[0][1]===t.id&&f.calls[0].length===5);
  check('starting a demo retains the splash screen',f.G.phase==='SPLASH'&&f.G.attract);
  f.a.step(.1);
  check('title demo actually drives through the game step',f.G.distance===10);
  check('drawing still belongs to the title',f.frames[0]==='SPLASH');
  f.a.stop();f.G.phase='SELECT';f.a.step(.1);
  check('same-frame menu confirmation cannot restart attract',!f.a.active()&&f.loads.length===1);
}
{
  const f=fixture();f.a.step(.1);f.a.stop();f.G.phase='SELECT';f.G.mission={id:'player'};
  f.loads[0].resolve({id:'old_demo'});await tick();
  check('late demo cannot replace player selection',f.calls.length===0&&f.G.phase==='SELECT'&&f.G.mission.id==='player');
}
{
  const f=fixture();f.a.step(.1);f.a.stop();f.a.step(.1);
  const newest={id:'newest'};f.loads[1].resolve(newest);await tick();
  f.loads[0].resolve({id:'obsolete'});await tick();
  check('older demo completion cannot overwrite the newest',f.calls.length===1&&f.G.track===newest);
}
fs.writeFileSync(path.join(root,'docs/diagnostics/attract.json'),JSON.stringify({pass,fail,failures},null,2)+'\n');
for(const f of failures)console.log('FAIL '+f);
console.log(`PASS ${pass} FAIL ${fail}`);process.exitCode=fail?1:0;
