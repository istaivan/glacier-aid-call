/* Real road datasets, asynchronous ownership, and renderer road changes. */
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
globalThis.window=globalThis;
globalThis.THREE=createRequire(import.meta.url)(path.join(root,'live/vendor/three.min.js'));
const requests=[],missing=[];
const diskFetch=async url=>{
  requests.push(url);
  const p=path.join(root,'live',url);
  if(!fs.existsSync(p)){missing.push(url);return {ok:false,json:async()=>null};}
  return {ok:true,json:async()=>JSON.parse(fs.readFileSync(p,'utf8'))};
};
globalThis.fetch=diskFetch;
function module(name){(0,eval)(fs.readFileSync(path.join(root,'live/js/'+name+'.js'),'utf8'));}
for(const name of ['data_files','track','furniture','city','render3d'])module(name);
let pass=0,fail=0;const failures=[];
function check(name,ok){if(ok)pass++;else{fail++;failures.push(name);}}
const actual=fs.readdirSync(path.join(root,'live/data')).filter(n=>n.endsWith('.json')).map(n=>'data/'+n).sort();
check('data inventory describes the actual shipped files',JSON.stringify(actual)===JSON.stringify(Object.keys(AidDataFiles).sort()));
const tracks={};
for(const id of AidTrack.available()){
  const t=tracks[id]=await AidTrack.load(id),f=await AidFurniture.load(id);
  await AidCity.loadCrossings(id);
  check(id+' has its own or explicitly named roadside dataset',!!f&&f.id===(AidTrack.TRACK_ALIAS[id]||id));
  check(id+' roadside set is active atomically',AidFurniture.data===f);
  check(id+' track is finite',t.n>1&&Number.isFinite(t.length));
}
check('all road loads avoid missing-file requests',missing.length===0);
check('every requested path matches exact packaged spelling',requests.every(url=>AidDataFiles[url]));
// Finish an old request AFTER the new one: its data must not replace the
// current road, but remain usable if the player deliberately returns later.
module('furniture');
const delayed={};
globalThis.fetch=url=>new Promise(resolve=>{delayed[url]=()=>diskFetch(url).then(resolve);});
const old=AidFurniture.load('nooksack_sr9'),latest=AidFurniture.load('skagit_sr20');
for(const url of Object.keys(delayed).filter(url=>url.endsWith('_skagit_sr20.json')))await delayed[url]();
await latest;
for(const url of Object.keys(delayed).filter(url=>url.endsWith('_nooksack_sr9.json')))await delayed[url]();
await old;
check('late furniture cannot overwrite the new road',AidFurniture.data.id==='skagit_sr20');
await AidFurniture.load('nooksack_sr9');
check('cached data still returns on a deliberate revisit',AidFurniture.data.id==='nooksack_sr9');
globalThis.fetch=diskFetch;
const r=Object.assign(Object.create(AidRender.Renderer.prototype),{
  track:tracks.baker_stjoe,_worldTrack:tracks.baker_stjoe,scene:new THREE.Scene(),
  forest:{track:tracks.baker_stjoe},propBase:10,_cityBase:10,_phGroup:{visible:true},
  era:{snow:0xffffff,rock:0x777777,meadow:0x447744,forest:0x224422}
});
r.track=tracks.guide_sr539;r.syncTrackWorld();
await new Promise(resolve=>setTimeout(resolve,0));
check('forest reads the current road terrain',r.forest.track===r.track);
check('roadside and city windows invalidate on road changes',r.propBase===undefined&&r._cityBase===undefined);
check('Baker powerhouse does not follow onto other roads',!r._phGroup.visible);
r.propBase=25;r.syncTrackWorld();
check('unchanged road retains its scenery cache',r.propBase===25);
// A delayed river response is also tied to its original road and group.
let releaseRiver;
globalThis.fetch=()=>new Promise(resolve=>{releaseRiver=resolve;});
r.track=tracks.baker_stjoe;r.syncTrackWorld();const oldRiver=r.riverGroup;
r.track=tracks.guide_sr539;r.syncTrackWorld();const newRiver=r.riverGroup;
releaseRiver({ok:true,json:async()=>({rivers:[{widthM:10,pts:[[100,40],[120,40]]}]})});
await new Promise(resolve=>setTimeout(resolve,0));
check('late river cannot reappear on the next road',newRiver.children.length===0&&r.riverGroup===newRiver&&!r.scene.children.includes(oldRiver));
globalThis.fetch=diskFetch;
// Use the real terrain builder and its actual draw interval in both headings.
r.forest=null;r.rebuildRoad=()=>{};r.rebuildProps=()=>{};r.buildCorridor();
for(const id of ['baker_stjoe','guide_sr539'])for(const dir of [-1,1]){
  r.track=tracks[id];r.dirNow=dir;r.rebuild(300);
  const ahead=300+dir*60,behind=300-dir*5;
  check(id+' dir '+dir+' has 1.2 km of visible road ahead',ahead>=r.rowStart&&ahead<r.rowStart+r.rows);
  check(id+' dir '+dir+' retains the road behind the camera',behind>=r.rowStart&&behind<r.rowStart+r.rows);
  check(id+' dir '+dir+' terrain vertices remain finite',r.terrPos.every(Number.isFinite));
}
fs.writeFileSync(path.join(root,'docs/diagnostics/assets.json'),JSON.stringify({pass,fail,failures,missing,requested:requests.length,roads:Object.keys(tracks).length},null,2)+'\n');
for(const f of failures)console.log('FAIL '+f);
console.log(`Roads ${Object.keys(tracks).length}; missing requests ${missing.length}; PASS ${pass} FAIL ${fail}`);
process.exitCode=fail?1:0;
