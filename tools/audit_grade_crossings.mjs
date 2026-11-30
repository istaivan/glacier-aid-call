/* At-grade crossing audit (2026-09-18, after the SR-11 / I-5 find). Two
 * shipped tracks whose centrelines cross in plan with NEITHER on a
 * structure and their road heights within a few metres of each other are
 * one road driving through the other -- the chuckanut_sr11 south stub
 * crossed the I-5 mainline at km 1.025 that way from v6.31 to v7.91 and no
 * harness said so, because every harness looks at one track at a time.
 *
 * For every pair of built tracks (bounding-box prefiltered), every segment
 * intersection is classified:
 *   OK-STRUCTURE   one side carries a bridge/deck flag within 60 m
 *   OK-SEPARATED   |dz| >= 4.5 m (grade separation present in the heights)
 *   SHARED         the two tracks run the same pavement here (a junction
 *                  node, an alias seam, a ramp end): a registered junction
 *                  or ramp pin within 120 m, or headings within 25 degrees
 *   AT-GRADE       none of the above -- REVIEW
 * Diagnostic only; touches no runtime file. Exit 0 always; the report says.
 * Usage: node tools/audit_grade_crossings.mjs [--report p] [--only id,id] */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const args=process.argv.slice(2);
const option=(name,fallback)=>{const i=args.indexOf(name);return i<0?fallback:args[i+1];};
const report=path.resolve(root,option('--report','docs/diagnostics/grade-crossings.json'));
const only=option('--only',null);
globalThis.window=globalThis;
globalThis.fetch=async url=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(path.join(root,'live',url),'utf8'))});
for(const name of ['kernel','era','data_files','track','furniture','city','game'])(0,eval)(fs.readFileSync(path.join(root,'live/js/'+name+'.js'),'utf8'));
const A=AidGame;
const ids=(only?only.split(','):AidTrack.available()).filter(id=>!(A.STAGES[id]&&A.STAGES[id].connector&&/circle|_i5_|_hwy99_|handoff/.test(id))||true);
const tracks={};
for(const id of AidTrack.available()){try{tracks[id]=await AidTrack.load(id);}catch(e){}}
const lat0=48.8,kx=111320*Math.cos(lat0*Math.PI/180),ky=111320;
const geo={};
for(const [id,t] of Object.entries(tracks)){
  const pts=[];for(let i=0;i<t.n;i++){const g=t.geographicAt(i*t.step);pts.push([g.lon*kx,g.lat*ky]);}
  let minx=Infinity,miny=Infinity,maxx=-Infinity,maxy=-Infinity;
  for(const p of pts){if(p[0]<minx)minx=p[0];if(p[0]>maxx)maxx=p[0];if(p[1]<miny)miny=p[1];if(p[1]>maxy)maxy=p[1];}
  geo[id]={pts,box:[minx,miny,maxx,maxy],t};
}
// registered shared points: junction rows and ramp pins
const shared=[];
// VERIFIED_JUNCTIONS is not exported by game.js; read the rows from source.
const gameSrc=fs.readFileSync(path.join(root,'live/js/game.js'),'utf8');
for(const m of gameSrc.matchAll(/\{\s*a:\s*'([a-z0-9_]+)',\s*b:\s*'([a-z0-9_]+)',(?:[^}]*?)aM:\s*([0-9.]+),\s*bM:\s*([0-9.]+)/g))shared.push({a:m[1],aM:+m[3],b:m[2],bM:+m[4]});
for(const m of gameSrc.matchAll(/\{a:'([a-z0-9_]+)',\s*b:'([a-z0-9_]+)',\s*aM:([0-9.]+),\s*bM:([0-9.]+)/g))shared.push({a:m[1],aM:+m[3],b:m[2],bM:+m[4]});
for(const j of (A.VERIFIED_JUNCTIONS||[]))shared.push({a:j.a,aM:j.aM,b:j.b,bM:j.bM});
for(const r of (A.RAMP_CONNECTIONS||[])){shared.push({a:r.from,aM:r.fromM,b:r.id,bM:0});shared.push({a:r.id,aM:r.length,b:r.to,bM:r.toM});}
function seg(p1,p2,p3,p4){
  const d=(p2[0]-p1[0])*(p4[1]-p3[1])-(p2[1]-p1[1])*(p4[0]-p3[0]);
  if(Math.abs(d)<1e-9)return null;
  const u=((p3[0]-p1[0])*(p4[1]-p3[1])-(p3[1]-p1[1])*(p4[0]-p3[0]))/d;
  const v=((p3[0]-p1[0])*(p2[1]-p1[1])-(p3[1]-p1[1])*(p2[0]-p1[0]))/d;
  return (u>=0&&u<=1&&v>=0&&v<=1)?[u,v]:null;
}
const grid=(g,cell)=>{const m=new Map();for(let i=0;i<g.pts.length-1;i++){const a=g.pts[i],b=g.pts[i+1];
  for(let x=Math.floor(Math.min(a[0],b[0])/cell);x<=Math.floor(Math.max(a[0],b[0])/cell);x++)
    for(let y=Math.floor(Math.min(a[1],b[1])/cell);y<=Math.floor(Math.max(a[1],b[1])/cell);y++){const k=x+','+y;if(!m.has(k))m.set(k,[]);m.get(k).push(i);}}return m;};
const CELL=200;
const findings=[];const counts={structure:0,separated:0,shared:0,atGrade:0,pairs:0};
const list=Object.keys(geo).filter(id=>!only||ids.includes(id));
for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){
  const A_=geo[list[i]],B_=geo[list[j]];
  // two stage ids on ONE track file (everson_north / sumas_north on sr9_north)
  // are the same road; comparing it with itself reports its own corners
  if(A_.t.n===B_.t.n&&A_.pts.every((p,k)=>p[0]===B_.pts[k][0]&&p[1]===B_.pts[k][1]))continue;
  if(A_.box[0]>B_.box[2]||B_.box[0]>A_.box[2]||A_.box[1]>B_.box[3]||B_.box[1]>A_.box[3])continue;
  counts.pairs++;
  const gb=grid(B_,CELL);
  for(let s=0;s<A_.pts.length-1;s++){
    const a=A_.pts[s],b=A_.pts[s+1];const seen=new Set();
    for(let x=Math.floor(Math.min(a[0],b[0])/CELL);x<=Math.floor(Math.max(a[0],b[0])/CELL);x++)
      for(let y=Math.floor(Math.min(a[1],b[1])/CELL);y<=Math.floor(Math.max(a[1],b[1])/CELL);y++){
        for(const k of (gb.get(x+','+y)||[])){
          if(seen.has(k))continue;seen.add(k);
          const r=seg(a,b,B_.pts[k],B_.pts[k+1]);if(!r)continue;
          const ta=A_.t,tb=B_.t,mA=(s+r[0])*ta.step,mB=(k+r[1])*tb.step;
          const zA=ta.roadZ[s]+(ta.roadZ[Math.min(s+1,ta.n-1)]-ta.roadZ[s])*r[0];
          const zB=tb.roadZ[k]+(tb.roadZ[Math.min(k+1,tb.n-1)]-tb.roadZ[k])*r[1];
          const dz=zA-zB;
          const near=(t,i0)=>{const w=Math.round(60/t.step);for(let q=Math.max(0,i0-w);q<=Math.min(t.n-1,i0+w);q++)if(t.bridge&&t.bridge[q])return true;return false;};
          const hdg=(p,q)=>Math.atan2(q[1]-p[1],q[0]-p[0]);
          let ang=Math.abs(hdg(a,b)-hdg(B_.pts[k],B_.pts[k+1]))*180/Math.PI;ang=ang%180;if(ang>90)ang=180-ang;
          // registered directly to each other, or BOTH registered to some third
          // road at this spot (fraser_vgh and lynden_vgh both hand off to
          // pacific_hwy15 on the 176 Street node without a row between them)
          const pinned=(id,m)=>shared.some(sp=>(sp.a===id&&Math.abs(sp.aM-m)<120)||(sp.b===id&&Math.abs(sp.bM-m)<120));
          const reg=shared.some(sp=>(sp.a===ta.id&&sp.b===tb.id&&Math.abs(sp.aM-mA)<120&&Math.abs(sp.bM-mB)<120)||(sp.a===tb.id&&sp.b===ta.id&&Math.abs(sp.aM-mB)<120&&Math.abs(sp.bM-mA)<120))
            ||(pinned(ta.id,mA)&&pinned(tb.id,mB));
          let cls;
          if(near(ta,s)||near(tb,k))cls='structure';
          else if(Math.abs(dz)>=4.5)cls='separated';
          else if(reg||ang<25)cls='shared';
          else cls='atGrade';
          counts[cls]++;
          if(cls==='atGrade'||cls==='shared'&&!reg&&ang>=10)findings.push({a:ta.id,aM:Math.round(mA),b:tb.id,bM:Math.round(mB),dzM:Math.round(dz*10)/10,angleDeg:Math.round(ang),class:cls,registered:reg,
            lon:Math.round((a[0]+(b[0]-a[0])*r[0])/kx*1e5)/1e5,lat:Math.round((a[1]+(b[1]-a[1])*r[0])/ky*1e5)/1e5});
        }
      }
  }
}
findings.sort((p,q)=>(p.class==='atGrade'?0:1)-(q.class==='atGrade'?0:1)||Math.abs(p.dzM)-Math.abs(q.dzM));
const out={note:'Diagnostic. AT-GRADE = two shipped centrelines cross in plan with no structure flag within 60 m, |dz| < 4.5 m, no registered junction/ramp pin within 120 m and headings > 25 degrees apart. SHARED entries listed here are unregistered near-parallel overlaps (10-25 degrees) worth a look.',counts,findings};
fs.mkdirSync(path.dirname(report),{recursive:true});
fs.writeFileSync(report,JSON.stringify(out,null,2)+'\n');
console.log('pairs',counts.pairs,'crossings: structure',counts.structure,'separated',counts.separated,'shared',counts.shared,'AT-GRADE',counts.atGrade);
for(const f of findings.filter(f=>f.class==='atGrade'))console.log(`AT-GRADE ${f.a}@${f.aM} x ${f.b}@${f.bM} dz ${f.dzM} m angle ${f.angleDeg} at ${f.lat},${f.lon}`);
console.log('wrote',report);
