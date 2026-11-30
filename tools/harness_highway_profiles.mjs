/* Local elevation engineering must not accumulate vertical teleportation.
 * Exercise the actual constructor, all divided routes and physical seams. */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
globalThis.window=globalThis;
globalThis.fetch=async url=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(path.join(root,'live',url),'utf8'))});
for(const name of ['track','game'])(0,eval)(fs.readFileSync(path.join(root,'live/js/'+name+'.js'),'utf8'));
let pass=0,fail=0;const failures=[],rows=[],seams=[];
function check(name,ok){if(ok)pass++;else{fail++;failures.push(name);}}
const at=(t,m)=>{const q=Math.max(0,Math.min(t.n-1,m/t.step)),i=Math.min(t.n-2,Math.floor(q));return t.roadZ[i]+(t.roadZ[i+1]-t.roadZ[i])*(q-i);};
const tracks={};for(const id of AidTrack.available())tracks[id]=await AidTrack.load(id);
let old;
const oldFile=path.join(root,'_out/release-v7_50-full/live/js/track.js');
if(fs.existsSync(oldFile)){
  const ctx={window:{}};vm.runInNewContext(fs.readFileSync(oldFile,'utf8'),ctx);old=ctx.window.AidTrack;
}
for(const id of AidTrack.DIVIDED){
  const t=tracks[id],raw=t.raw,previous=old?new old.Track(raw,null):null;
  let maxGrade=0,maxOldDrift=0,maxLocalAdjustment=0,maxGroundChange=0,maxPhysicsError=0;
  for(let i=0;i<t.n;i++){
    check(id+' finite sample '+i,Number.isFinite(t.roadZ[i])&&Number.isFinite(t.grade[i]));
    if(i)maxGrade=Math.max(maxGrade,Math.abs(t.roadZ[i]-t.roadZ[i-1])/t.step);
    const a=Math.max(0,i-1),b=Math.min(t.n-1,i+1);
    maxPhysicsError=Math.max(maxPhysicsError,Math.abs(t.grade[i]-(t.roadZ[b]-t.roadZ[a])/((b-a)*t.step)));
    maxLocalAdjustment=Math.max(maxLocalAdjustment,Math.abs(t.roadZ[i]-raw.roadZ[i]/4));
    if(previous)maxOldDrift=Math.max(maxOldDrift,Math.abs(previous.roadZ[i]-raw.roadZ[i]/4));
    for(let k=0;k<t.corridor.length;k++)maxGroundChange=Math.max(maxGroundChange,
      Math.abs(t.roadZ[i]+t.corridor[k][i]-(raw.roadZ[i]+raw.corridor[k][i])/4));
  }
  check(id+' no road segment exceeds 5% grade',maxGrade<=.05001);
  check(id+' physics follows displayed elevation',maxPhysicsError<.000001);
  check(id+' surrounding DEM retains absolute elevation',maxGroundChange<.001);
  rows.push({id,maxGrade,maxOldDrift,maxLocalAdjustment,maxGroundChange,maxPhysicsError,
    finalAdjustmentM:t.roadZ[t.n-1]-raw.roadZ[t.n-1]/4});
}
// Long road with biased derivative metadata: neither a distant spike nor a
// grade rounding bias may lift the subsequent lowlands. Preserve a broad hill
// and bridge crest rather than solving drift by flattening the whole route.
const n=3001,step=20,z=Array(n).fill(12),bridge=Array(n).fill(0);
for(let i=300;i<=800;i++)z[i]+=Math.max(0,100-Math.abs(i-550)*.4);
for(let i=1400;i<=1600;i++){z[i]+=Math.max(0,30-Math.abs(i-1500)*.3);bridge[i]=1;}
z[2000]+=90;
const fixture={id:'harborview_i5',title:'profile fixture',count:n,stepM:step,lengthM:(n-1)*step,
  roadZ:z.map(v=>v*4),curv:Array(n).fill(0),grade:Array(n).fill(100),bank:Array(n).fill(0),
  bridge,offsets:[-100,0,100],corridor:[Array(n).fill(8),Array(n).fill(0),Array(n).fill(-8)]};
const engineered=new AidTrack.Track(fixture,null);
check('biased grades do not lift lowland 60km later',Math.abs(engineered.roadZ[n-1]-12)<.001);
check('isolated survey spike does not become a hill',Math.abs(engineered.roadZ[2000]-12)<.001);
check('broad 100m hill retained',engineered.roadZ[550]>111);
check('broad bridge crest retained',engineered.roadZ[1500]>41);
check('bridge flags retained',engineered.bridge.every((v,i)=>v===bridge[i]));
const undivided=new AidTrack.Track({...fixture,id:'baker_stjoe'},null);
check('two-lane mountain elevation untouched',undivided.roadZ.every((v,i)=>Math.abs(v-z[i])<.0001));
for(const j of AidGame.VERIFIED_JUNCTIONS){
  const a=tracks[j.a],b=tracks[j.b];if(!a||!b)continue;
  const gap=Math.abs(at(a,j.aM)-at(b,j.bM));
  const exact=!!(a.source?.connector||b.source?.connector);
  seams.push({a:j.a,b:j.b,aM:j.aM,bM:j.bM,heightM:gap,exact});
  check(j.a+' / '+j.b+' vertical seam',gap<(exact?.001:2));
}
const report={pass,fail,failures,rows,seams};
const reportIndex=process.argv.indexOf('--report');
fs.writeFileSync(path.resolve(root,reportIndex<0?'docs/diagnostics/highway_profiles.json':process.argv[reportIndex+1]),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(rows,null,2));
for(const s of seams.filter(s=>s.heightM>=(s.exact?.001:2)))console.log('SEAM '+JSON.stringify(s));
for(const f of failures.slice(0,25))console.log('FAIL '+f);
console.log('Highway elevations PASS '+pass+' FAIL '+fail);
process.exitCode=fail?1:0;
