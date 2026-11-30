/* Restore short terminal pavement dropped by the legacy 20m sampler.
 * Keep every existing station unchanged. Append one ordinary game interval
 * for the remaining surveyed 8-17m, with the scale difference recorded. */
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
globalThis.window=globalThis;
globalThis.fetch=async url=>({ok:fs.existsSync(path.join(root,'live',url)),json:async()=>JSON.parse(fs.readFileSync(path.join(root,'live',url),'utf8'))});
(0,eval)(fs.readFileSync(path.join(root,'live/js/track.js'),'utf8'));
const guide=await AidTrack.load('guide_sr539');
const report=JSON.parse(fs.readFileSync(path.join(root,'docs/diagnostics/guide_county_candidates.json')));
const out=path.join(root,'_out/county-ready');fs.mkdirSync(out,{recursive:true});
const sample=(values,q)=>{const i=Math.min(values.length-2,Math.max(0,Math.floor(q))),u=Math.max(0,Math.min(1,q-i));return values[i]+(values[i+1]-values[i])*u;};
const rows=[];
for(const row of report.rows){
  const source=fs.readFileSync(path.join(root,'live/data/track_'+row.id+'.json'));
  const d=JSON.parse(source),n=d.count,p=guide.geographicAt(row.guide.metres);
  if(d.source.terminalSuture)throw Error('Existing endpoint retained: '+row.id);
  const gap=Math.hypot((p.lat-d.lat.at(-1)/1e5)*111320,(p.lon-d.lon.at(-1)/1e5)*111320*Math.cos(p.lat*Math.PI/180));
  if(gap>20||gap<1||Math.abs(row.county.metres-(n-1)*d.stepM)>.001)throw Error('Not a short discarded endpoint '+row.id);
  const z=sample(guide.roadZ,row.guide.metres/guide.step),rise=(z-d.roadZ.at(-1)/4)/d.stepM;
  if(Math.abs(rise)>.08)throw Error('Endpoint elevation needs separate review '+row.id);
  d.lat.push(p.lat*1e5);d.lon.push(p.lon*1e5);d.roadZ.push(z*4);
  d.curv.push(d.curv.at(-1));d.bank.push(d.bank.at(-1));d.grade.push(Math.round(rise*1e4));
  for(const key of ['limitNow','wayName','bridge'])d[key].push(d[key].at(-1));
  for(const lane of d.corridor)lane.push(lane.at(-1));
  d.count++;const previousLength=d.lengthM;d.lengthM=(d.count-1)*d.stepM;
  d.source.terminalSuture={node:row.node,host:'guide_sr539',hostMetres:row.guide.metres,
    sourceSHA256:createHash('sha256').update(source).digest('hex'),previousLengthM:previousLength,
    surveyedResidualM:gap,gameIntervalM:d.stepM,
    note:'Restored discarded terminal pavement as one 20m game interval. All previous station arrays unchanged; last interval is a documented distance approximation, not a new DEM survey.'};
  for(const key of ['lat','lon','roadZ','curv','bank','grade','limitNow','wayName','bridge']){
    const old=JSON.parse(source)[key];if(!old.every((v,i)=>d[key][i]===v))throw Error('Existing station changed '+key);
  }
  fs.writeFileSync(path.join(out,'track_'+row.id+'.json'),JSON.stringify(d)+'\n');
  rows.push({id:row.id,node:row.node,guideM:row.guide.metres,countyM:d.lengthM,
    appendedSurveyedM:gap,appendedGameM:d.stepM,previousStationsUnchanged:n,endingHeightM:z});
}
fs.writeFileSync(path.join(root,'docs/diagnostics/guide_county_ready.json'),JSON.stringify({note:'Prepared terminal repairs, not installed. Existing station indices and every previous sample preserved.',rows},null,2)+'\n');
console.log(JSON.stringify(rows,null,2));
