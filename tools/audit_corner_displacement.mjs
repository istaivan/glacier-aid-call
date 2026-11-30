/* Compare gathered-corner runtime geometry against the same surveyed track
 * with gathering disabled. This diagnoses endpoint translation; it does not
 * claim the old smoothed centreline was survey-perfect or recommend reverting.
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const source=fs.readFileSync(path.join(root,'live/js/track.js'),'utf8');
const begin=source.indexOf('    /* STREET CORNERS ARE CORNERS');
const end=source.indexOf('    this.roadFloor = buildRoadFloor(this);',begin);
if(begin<0||end<begin)throw new Error('Corner comparison anchors missing');
function loadModule(code){
  const ctx={console,fetch:async url=>{const p=path.join(root,'live',url);return{
    ok:fs.existsSync(p),json:async()=>JSON.parse(fs.readFileSync(p,'utf8'))};}};
  ctx.window=ctx;vm.createContext(ctx);vm.runInContext(code,ctx);return ctx.AidTrack;
}
const current=loadModule(source),ungathered=loadModule(source.slice(0,begin)+'    this.corners = [];\n'+source.slice(end));
const rows=[];
for(const file of fs.readdirSync(path.join(root,'live/data')).filter(f=>/^track_.*\.json$/.test(f))){
  const id=file.slice(6,-5);
  const now=await current.load(id);
  if(!now.corners?.length)continue;
  const before=await ungathered.load(id),last=now.n-1;
  const movement=i=>Math.hypot(now.x[i]-before.x[i],now.y[i]-before.y[i]);
  rows.push({stage:id,corners:now.corners.length,endpointTranslationM:movement(last),
    finalHeadingDifferenceRad:now.head[last]-before.head[last],
    maxTranslationM:Math.max(...Array.from(now.x,(_,i)=>movement(i))),
    cornerRows:now.corners.map(c=>({metres:c.metres,from:c.from,to:c.to,radiusM:c.radiusM}))});
}
const report={note:'Same source data and runtime conditioning, only corner gathering disabled for the comparison. Preserving total heading does not in itself preserve downstream world position. No runtime source modified.',
  summary:{roads:rows.length,corners:rows.reduce((n,r)=>n+r.corners,0),maxEndpointTranslationM:Math.max(0,...rows.map(r=>r.endpointTranslationM))},rows};
const output=path.join(root,'docs/diagnostics/corner-displacement-v7_91.json');
fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report.summary));
for(const r of rows)console.log(r.stage,r.endpointTranslationM.toFixed(2)+'m endpoint',r.finalHeadingDifferenceRad+'rad heading');
