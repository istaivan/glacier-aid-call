/* Restore only the final discarded sampling interval at cached, shared OSM
 * junctions. Candidate files stay separate until reviewed and installed. */
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
globalThis.window=globalThis;
globalThis.fetch=async url=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(path.join(root,'live',url),'utf8'))});
(0,eval)(fs.readFileSync(path.join(root,'live/js/track.js'),'utf8'));
const tracks={};
for(const id of ['dewey_rd','vanwyck_rd','polerd_west','everson_north','kendall_sr547','sumas_north'])tracks[id]=await AidTrack.load(id);
const topology=JSON.parse(fs.readFileSync(path.join(root,'docs/diagnostics/junction_topology.json')));
const candidate=(from,to,node)=>{
  const p=topology.pairs.find(p=>p.from===from&&p.to===to)?.candidates.find(c=>c.node===node);
  if(!p)throw Error('Missing cached shared-node evidence '+from+'>'+to);
  return p;
};
const out=path.join(root,'_out/terminal-ready');fs.mkdirSync(out,{recursive:true});
const rows=[];
const height=(t,m)=>{const q=m/t.step,i=Math.min(t.count-2,Math.max(0,Math.floor(q))),u=Math.min(1,Math.max(0,q-i));return t.roadZ[i]+(t.roadZ[i+1]-t.roadZ[i])*u;};
function prepare(id,file,p,z,node,host,hostM){
  const source=fs.readFileSync(path.join(root,'live/data',file)),d=JSON.parse(source),n=d.count;
  if(d.source.terminalSuture)throw Error('Already sutured '+id);
  const gap=Math.hypot((p.lat-d.lat.at(-1)/1e5)*111320,(p.lon-d.lon.at(-1)/1e5)*111320*Math.cos(p.lat*Math.PI/180));
  const rise=(z-d.roadZ.at(-1)/4)/d.stepM;
  if(gap<1||gap>24||Math.abs(rise)>.08)throw Error('Requires further geometry review '+id+' gap='+gap+' grade='+rise);
  d.lat.push(p.lat*1e5);d.lon.push(p.lon*1e5);d.roadZ.push(z*4);
  d.curv.push(d.curv.at(-1));d.bank.push(d.bank.at(-1));d.grade.push(Math.round(rise*1e4));
  for(const key of ['limitNow','wayName','bridge'])d[key].push(d[key].at(-1));
  for(const lane of d.corridor)lane.push(lane.at(-1));
  const previousLength=d.lengthM;d.count++;d.lengthM=(d.count-1)*d.stepM;
  d.source.terminalSuture={node,host,hostMetres:hostM,sourceSHA256:createHash('sha256').update(source).digest('hex'),
    previousLengthM:previousLength,surveyedResidualM:gap,gameIntervalM:d.stepM,
    note:'One documented 20m game interval restores the discarded terminal pavement. Previous samples unchanged; projected existing junction height, not a new elevation survey.'};
  const old=JSON.parse(source);
  for(const key of ['lat','lon','roadZ','curv','bank','grade','limitNow','wayName','bridge'])
    if(!old[key].every((v,i)=>d[key][i]===v))throw Error('Original sample changed '+id+' '+key);
  fs.writeFileSync(path.join(out,file),JSON.stringify(d)+'\n');
  rows.push({id,file,node,host,hostM,endM:d.lengthM,gapM:gap,grade:rise,endingHeightM:z,unchangedSamples:n});
}
const dw=candidate('dewey_rd','vanwyck_rd',37084867),vw=tracks.vanwyck_rd;
prepare('dewey_rd','track_dewey_rd.json',vw.geographicAt(dw.b.metres),height(vw,dw.b.metres),dw.node,'vanwyck_rd',dw.b.metres);
const pole=candidate('everson_north','polerd_west',37072364),ev=tracks.everson_north;
prepare('polerd_west','track_polerd_sr544.json',ev.geographicAt(pole.a.metres),height(ev,pole.a.metres),pole.node,'everson_north',pole.a.metres);
// Both old endpoints terminate short of the same Front/Cherry street node.
const ks=candidate('kendall_sr547','sumas_north',11457640733);
const kz=tracks.kendall_sr547.roadZ.at(-1),sz=tracks.sumas_north.roadZ.at(-1),z=(kz+sz)/2;
prepare('kendall_sr547','track_kendall_sr547.json',ks,z,ks.node,'sumas_north',tracks.sumas_north.step*tracks.sumas_north.count);
prepare('sumas_north','track_sr9_north.json',ks,z,ks.node,'kendall_sr547',tracks.kendall_sr547.step*tracks.kendall_sr547.count);
fs.writeFileSync(path.join(root,'docs/diagnostics/terminal_connections_ready.json'),JSON.stringify({note:'Prepared only, not installed; source hashes gate installation. The shared SR9-north asset also serves everson_north.',rows},null,2)+'\n');
console.log(JSON.stringify(rows,null,2));
