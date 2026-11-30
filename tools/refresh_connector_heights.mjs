/* Retie short, already reviewed connectors after host profile engineering.
 * Preserve all plan coordinates, endpoint stations and absolute DEM heights. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
globalThis.window=globalThis;
globalThis.fetch=async url=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(path.join(root,'live',url),'utf8'))});
for(const name of ['track','game'])(0,eval)(fs.readFileSync(path.join(root,'live/js/'+name+'.js'),'utf8'));
const args=process.argv.slice(2),opt=(name,fallback)=>args.includes('--'+name)?args[args.indexOf('--'+name)+1]:fallback;
const output=path.resolve(root,opt('output','_out/connector-height-refresh'));
if(fs.existsSync(output))throw Error('Retain previous preparation: choose a new output directory');
const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const at=(t,m)=>{const q=Math.max(0,Math.min(t.n-1,m/t.step)),i=Math.min(t.n-2,Math.floor(q));return t.roadZ[i]+(t.roadZ[i+1]-t.roadZ[i])*(q-i);};
const rows=[],prepared=[];
for(const r of AidGame.RAMP_CONNECTIONS){
  const [from,to,t]=await Promise.all([AidTrack.load(r.from),AidTrack.load(r.to),AidTrack.load(r.id)]);
  const file=path.join(root,'live/data/track_'+r.id+'.json'),bytes=fs.readFileSync(file);
  const data=JSON.parse(bytes),deltas=[at(from,r.fromM)-t.roadZ[0],at(to,r.toM)-t.roadZ[t.n-1]];
  if(deltas.every(d=>Math.abs(d)<.001))continue;
  if(deltas.some(d=>Math.abs(d)>2))throw Error('Unreviewed vertical change '+r.id+' '+deltas);
  const blend=Math.min(120,t.length*.4),before=data.roadZ.slice();
  for(let i=0;i<t.n;i++){
    const m=i*t.step;
    const delta=deltas.reduce((sum,d,end)=>{const u=Math.max(0,1-(end?t.length-m:m)/blend);return sum+d*u*u*(3-2*u);},0);
    data.roadZ[i]+=delta*4;
    for(const lane of data.corridor)lane[i]-=delta*4;
  }
  let maxGrade=0;
  for(let i=0;i<t.n;i++){
    const a=Math.max(0,i-1),b=Math.min(t.n-1,i+1);
    data.grade[i]=Math.round((data.roadZ[b]-data.roadZ[a])/4/((b-a)*t.step)*10000);
    if(i)maxGrade=Math.max(maxGrade,Math.abs(data.roadZ[i]-data.roadZ[i-1])/4/t.step);
  }
  if(maxGrade>.09)throw Error('Connector grade exceeds 9% '+r.id);
  const updated=new AidTrack.Track(data,null);
  if(Math.abs(updated.roadZ[0]-at(from,r.fromM))>.001||Math.abs(updated.roadZ[t.n-1]-at(to,r.toM))>.001)throw Error('Unclosed vertical seam '+r.id);
  const originalSHA256=sha(bytes);
  data.source.connector.heightRevision={originalSHA256,reason:'Locally anchored host highway elevation replaces accumulated grade drift; plan geometry and absolute terrain elevations retained.',blendM:blend,deltasM:deltas};
  rows.push({id:r.id,originalSHA256,deltasM:deltas,maxGrade,count:t.n,lengthM:t.length});
  prepared.push({file,name:path.basename(file),bytes,body:JSON.stringify(data)+'\n'});
}
fs.mkdirSync(output,{recursive:true});
for(const p of prepared){fs.writeFileSync(path.join(output,p.name),p.body);fs.writeFileSync(path.join(output,p.name+'.before'),p.bytes);}
const install=args.includes('--install');
if(install){
  for(const p of prepared)if(sha(fs.readFileSync(p.file))!==sha(p.bytes))throw Error('Source changed during preparation '+p.name);
  for(const p of prepared)fs.writeFileSync(p.file,p.body);
}
fs.writeFileSync(path.resolve(root,opt('report','docs/diagnostics/connector_height_refresh.json')),JSON.stringify({installed:install,rows},null,2)+'\n');
console.log(JSON.stringify({installed:install,rows},null,2));
