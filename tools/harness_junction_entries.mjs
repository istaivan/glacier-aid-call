/* Exercise actual arrival resolution on surveyed links, including dispatcher
 * destinations, both travel directions and the player's away-from-care choice.
 * This does not certify the remaining unverified links or turn animation. */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
globalThis.window=globalThis;
globalThis.fetch=async url=>{const p=path.join(root,'live',url);return {ok:fs.existsSync(p),json:async()=>JSON.parse(fs.readFileSync(p,'utf8'))};};
for(const name of ['track','game'])(0,eval)(fs.readFileSync(path.join(root,'live/js/'+name+'.js'),'utf8'));
const tracks={};for(const id of AidTrack.available())tracks[id]=await AidTrack.load(id);
const G=AidGame.state,report=[],details=[];let pass=0,fail=0;
function check(name,ok){if(ok)pass++;else{fail++;if(report.length<30)report.push('FAIL '+name);}}
function gap(a,b){return Math.hypot((a.lat-b.lat)*111320,(a.lon-b.lon)*111320*Math.cos((a.lat+b.lat)*Math.PI/360));}
const missions=Object.values(AidGame.MISSION);
const arms=Object.values(AidGame.STAGES).flatMap(s=>(s.forks||(s.fork?[s.fork]:[])).flatMap(f=>['left','right'].filter(side=>f[side]&&f[side]!==s.id).map(side=>({from:s.id,to:f[side+'Destination']||f[side],label:f[side+'Label'],legacyLabel:f[side+'LegacyLabel']}))));
const original=JSON.parse(fs.readFileSync(path.join(root,'docs/diagnostics/road_choices_v7_32.json')));
// Retain destination identity while explicitly recording corrected geographic
// wording (the old Guide->Pole label wrongly said WEST / CUSTER).
check('all 97 original named road choices remain available',original.length===97&&original.every(old=>arms.some(arm=>arm.from===old.from&&arm.to===old.to&&(arm.label===old.label||arm.legacyLabel===old.label))));
for(const j of AidGame.VERIFIED_JUNCTIONS){
  for(const [from,to,sourceM,targetM,allowed] of [[j.a,j.b,j.aM,j.bM,j.aToB],[j.b,j.a,j.bM,j.aM,j.bToA]]){
    if(allowed===false)continue;
    const source=tracks[from],target=tracks[to],fork=(AidGame.STAGES[from].forks||[AidGame.STAGES[from].fork]).find(f=>f.left===to||f.right===to);
    for (const side of ['left','right'].filter(side=>fork[side]===to)) {
    const entry=fork[side+'Entry'];
    let maxGap=0,outward=0;
    for(const mission of missions)for(const difficulty of Object.values(AidGame.DIFFICULTY||{rookie:{id:'rookie'},normal:{id:'normal'},veteran:{id:'veteran'},arcade:{id:'arcade'}}))for(const dir of [-1,1])for(const careAway of [false,true]){
      Object.assign(G,{track:source,stage:AidGame.STAGES[from],distance:sourceM,dir,mission,difficulty,careDest:mission.dest,carrying:true,junction:{careAway}});
      const arrived=AidGame.resolveStageEntry(from,to,target,{entry,careAway});
      const separation=gap(source.geographicAt(sourceM),target.geographicAt(arrived.metres));
      maxGap=Math.max(maxGap,separation);
      const label=`${from}>${to} ${side} ${mission.id} dir=${dir} away=${careAway}`;
      check(label+' keeps surveyed station',Math.abs(arrived.metres-targetM)<0.001);
      check(label+' stays within the documented junction apron',separation<(j.maxGapM||12));
      const ahead=arrived.metres+arrived.dir*20;
      if(ahead<0||ahead>target.length)outward++;
      check(label+' faces usable road at an endpoint',ahead>=0&&ahead<=target.length);
      if(entry.forceDir && targetM>=40 && targetM<=target.length-40) {
        check(label+' preserves explicit arm / merge direction',arrived.dir===entry.dir*(careAway&&!entry.lockDir?-1:1));
      }
    }
    details.push({from,to,side,maxArrivalGapM:maxGap,outwardArrivals:outward});
    }
  }
}
report.push(...details.map(d=>JSON.stringify(d)),`PASS ${pass} FAIL ${fail}`);
fs.writeFileSync(path.join(root,'docs/diagnostics/junction_entries.txt'),report.join('\n')+'\n');
console.log(report.join('\n'));process.exitCode=fail?1:0;
