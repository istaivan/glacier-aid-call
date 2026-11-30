/* Measure every declared fork arm in its source and destination coordinate frames. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
globalThis.window=globalThis;
globalThis.fetch=async url=>{const p=path.join(root,'live',url);return {ok:fs.existsSync(p),json:async()=>JSON.parse(fs.readFileSync(p,'utf8'))};};
for(const name of ['track','game']) (0,eval)(fs.readFileSync(path.join(root,'live/js/'+name+'.js'),'utf8'));
const tracks={};for(const id of AidTrack.available())tracks[id]=await AidTrack.load(id);
function pin(t,e){if(!e)return NaN;return e.metres??(e.mp!=null?t.metresAtMilepost(e.mp):e.frac!=null?t.length*e.frac:NaN);}
function separation(a,b){return Math.hypot((a.lat-b.lat)*111320,(a.lon-b.lon)*111320*Math.cos((a.lat+b.lat)*Math.PI/360));}
function nearest(t,p){
  let best={gapM:Infinity}; const cos=Math.cos(p.lat*Math.PI/180);
  for(let i=0;i<t.n-1;i++){
    const a=t.geographicAt(i*t.step),b=t.geographicAt((i+1)*t.step);
    const ax=(a.lon-p.lon)*cos,ay=a.lat-p.lat,dx=(b.lon-a.lon)*cos,dy=b.lat-a.lat;
    const u=Math.max(0,Math.min(1,-(ax*dx+ay*dy)/(dx*dx+dy*dy||1)));
    const gapM=Math.hypot(ax+u*dx,ay+u*dy)*111320;
    if(gapM<best.gapM)best={gapM,metres:(i+u)*t.step};
  }
  return best;
}
const rows=[];
for(const [from,stage] of Object.entries(AidGame.STAGES)){
  const t=tracks[from];if(!t)continue;
  for(const [index,fork] of (stage.forks||(stage.fork?[stage.fork]:[])).entries()){
    const sourceM=AidGame.forkMetres(t,fork),source=t.geographicAt(sourceM);
    for(const side of ['left','right']){
      const to=fork[side];if(!to||to===from)continue;
      const target=tracks[to];if(!target){rows.push({from,index,side,to,error:'missing track'});continue;}
      const entry=fork[side+'Entry']||fork['entry'+side[0].toUpperCase()+side.slice(1)]||AidGame.STAGE_ENTRY[from+'>'+to];
      const destinationM=pin(target,entry),destination=target.geographicAt(destinationM);
      rows.push({from,index,side,to,prompt:fork.prompt,sourceM,sourceInBounds:sourceM>=0&&sourceM<=t.length,
        destinationM,gapM:destination?separation(source,destination):null,
        nearest:nearest(target,source),source,destination});
    }
  }
}
rows.sort((a,b)=>(b.gapM||0)-(a.gapM||0));
const output=path.join(root,'docs/diagnostics/fork_geography_current.json');
fs.writeFileSync(output,JSON.stringify({note:'Nearest geometry is a diagnostic candidate, not proof of a legal junction. Grade-separated crossings and missing connectors require source verification.',rows},null,2)+'\n');
console.log('Wrote '+rows.length+' fork arms.');
