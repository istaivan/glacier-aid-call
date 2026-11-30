/* Corner gathering vs the SURVEY (2026-09-17, Claude, closing Astra's
 * audit_corner_displacement question). That audit measured the gathered
 * track against the ungathered runtime track and found 15-69 m endpoint
 * translation. Neither runtime track is the survey: both integrate a
 * smoothed curvature from (0,0) heading 0. This audit projects the
 * surveyed lat/lon into that same frame (start at origin, initial bearing
 * along +y) and asks which runtime variant lies closer to the survey --
 * per sample RMS / max and at the endpoint. Diagnostic only; touches no
 * runtime file. Usage: node tools/audit_corner_survey_fit.mjs [--report p] */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const args=process.argv.slice(2);
function option(name,fallback){const i=args.indexOf(name);return i<0?fallback:args[i+1];}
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
/* survey polyline in the integration frame: origin at sample 0, rotated so
 * the first ~5 samples' bearing (the runtime's head[0]=0 direction) is +y */
function surveyFrame(json){
  const n=json.count, lat0=json.lat[0]/100000, lon0=json.lon[0]/100000;
  const sx=111320*Math.cos(lat0*Math.PI/180);
  const ex=new Float64Array(n), ey=new Float64Array(n);
  for(let i=0;i<n;i++){ex[i]=(json.lon[i]/100000-lon0)*sx; ey[i]=(json.lat[i]/100000-lat0)*111320;}
  const k=Math.min(5,n-1), b=Math.atan2(ex[k],ey[k]);
  const c=Math.cos(b), s=Math.sin(b), x=new Float64Array(n), y=new Float64Array(n);
  /* the runtime's positive curvature is a right turn while its x grows; in
   * compass terms the road's x is mirrored, so mirror the survey's x here */
  for(let i=0;i<n;i++){x[i]=-(ex[i]*c-ey[i]*s); y[i]=ex[i]*s+ey[i]*c;}
  return {x,y};
}
function fit(tr,sv){
  let sum=0,max=0,maxAt=0;const n=tr.n;
  for(let i=0;i<n;i++){const d=Math.hypot(tr.x[i]-sv.x[i],tr.y[i]-sv.y[i]);sum+=d*d;if(d>max){max=d;maxAt=i;}}
  return {rmsM:Math.sqrt(sum/n),maxM:max,maxAtKm:maxAt*tr.step/1000,endpointM:Math.hypot(tr.x[n-1]-sv.x[n-1],tr.y[n-1]-sv.y[n-1])};
}
/* local fit around each corner: re-anchor both curves 200 m before the
 * corner (position + bearing) and measure 400 m after it, which isolates the
 * corner's own shape from the long-integration drift */
function localFit(tr,sv,i0,i1,before,after){
  const a=Math.max(1,i0-before), b=Math.min(tr.n-1,i1+after);
  const anchor=(X,Y)=>{const bx=X[a]-X[a-1],by=Y[a]-Y[a-1],ang=Math.atan2(bx,by),c=Math.cos(ang),s=Math.sin(ang);
    return i=>{const dx=X[i]-X[a],dy=Y[i]-Y[a];return [dx*c-dy*s,dx*s+dy*c];};};
  const T=anchor(tr.x,tr.y), S=anchor(sv.x,sv.y); let max=0,sum=0,cnt=0;
  for(let i=a;i<=b;i++){const p=T(i),q=S(i);const d=Math.hypot(p[0]-q[0],p[1]-q[1]);sum+=d*d;cnt++;if(d>max)max=d;}
  const pe=T(b),qe=S(b);
  return {rmsM:Math.sqrt(sum/cnt),maxM:max,exitOffsetM:Math.hypot(pe[0]-qe[0],pe[1]-qe[1])};
}
const rows=[];
for(const file of fs.readdirSync(path.join(root,'live/data')).filter(f=>/^track_.*\.json$/.test(f))){
  const id=file.slice(6,-5);
  const now=await current.load(id);
  if(!now.corners?.length)continue;
  const json=JSON.parse(fs.readFileSync(path.join(root,'live/data',file),'utf8'));
  if(!json.lat||json.count!==now.n)continue;
  const before=await ungathered.load(id), sv=surveyFrame(json);
  const corners=now.corners.map(c=>{const i=Math.round(c.metres/now.step);
    return {metres:c.metres,from:c.from,to:c.to,radiusM:+c.radiusM.toFixed(1),
      gathered:localFit(now,sv,i-1,i,10,20),ungathered:localFit(before,sv,i-1,i,10,20)};});
  rows.push({stage:id,lengthKm:+(now.n*now.step/1000).toFixed(2),corners:corners.length,
    whole:{gathered:fit(now,sv),ungathered:fit(before,sv)},cornerRows:corners});
}
const closer=rows.map(r=>({stage:r.stage,
  wholeEndpointGatheredM:+r.whole.gathered.endpointM.toFixed(1),wholeEndpointUngatheredM:+r.whole.ungathered.endpointM.toFixed(1),
  wholeRmsGatheredM:+r.whole.gathered.rmsM.toFixed(1),wholeRmsUngatheredM:+r.whole.ungathered.rmsM.toFixed(1),
  cornersWhereGatheredCloser:r.cornerRows.filter(c=>c.gathered.rmsM<c.ungathered.rmsM).length,
  cornerLocalRmsGatheredM:+Math.max(...r.cornerRows.map(c=>c.gathered.rmsM)).toFixed(2),
  cornerLocalRmsUngatheredM:+Math.max(...r.cornerRows.map(c=>c.ungathered.rmsM)).toFixed(2)}));
const report={note:'Survey lat/lon projected into the runtime integration frame (origin at sample 0, initial bearing +y). Whole-track numbers include the long integration drift both variants share; the corner-local numbers re-anchor 200 m before each corner and measure 400 m after it. No runtime source modified.',
  summary:{roads:rows.length,corners:rows.reduce((n,r)=>n+r.corners,0),
    cornersWhereGatheredCloser:closer.reduce((n,r)=>n+r.cornersWhereGatheredCloser,0)},perRoad:closer,rows};
const output=option('--report',path.join(root,'docs/diagnostics/corner-survey-fit-v7_91.json'));
fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report.summary,null,1));
for(const r of rows)for(const c of r.cornerRows)console.log(r.stage.padEnd(26),(c.metres/1000).toFixed(2)+'km',(c.from+' > '+c.to).padEnd(50),'R'+c.radiusM,
  'local rms gathered',c.gathered.rmsM.toFixed(2),'ungathered',c.ungathered.rmsM.toFixed(2),'| exit off gathered',c.gathered.exitOffsetM.toFixed(2),'ungathered',c.ungathered.exitOffsetM.toFixed(2));
