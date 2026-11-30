/* Actual Three.js mesh and road-overlap audit, not a mocked geometry test. */
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const args=process.argv.slice(2),option=(key,fallback)=>{const i=args.indexOf('--'+key);return i<0?fallback:args[i+1];};
const year=Number(option('year','2025'));
globalThis.window=globalThis;
globalThis.THREE=createRequire(import.meta.url)(path.join(root,'live/vendor/three.min.js'));
globalThis.fetch=async url=>({ok:fs.existsSync(path.join(root,'live',url)),json:async()=>JSON.parse(fs.readFileSync(path.join(root,'live',url),'utf8'))});
for(const f of ['data_files','track','worldsurface','furniture','render3d'])(0,eval)(fs.readFileSync(path.join(root,'live/js/'+f+'.js'),'utf8'));
const rows=[],failures=[];
for(const file of fs.readdirSync(path.join(root,'live/data')).filter(f=>f.startsWith('junctions_'))){
  const data=JSON.parse(fs.readFileSync(path.join(root,'live/data',file),'utf8'));
  const trFile=file.replace('junctions_','track_');
  const track=new AidTrack.Track(JSON.parse(fs.readFileSync(path.join(root,'live/data',trFile),'utf8')));
  const renderer=Object.assign(Object.create(AidRender.Renderer.prototype),{track});
  for(const j of data.roundabouts){
    if(!j.ring){failures.push(file+' unmapped '+j.name);continue;}
    const mesh=AidFurniture.junctionMesh(THREE,j,year,track),old=AidFurniture.junctionMesh(THREE,j,1950,track);
    const pos=renderer.posAtMetres(j.s,0,{});mesh.position.set(pos.x,pos.y,pos.z);mesh.rotation.y=pos.head;mesh.updateMatrixWorld(true);
    let count=0,bad=0,island,oldIsland=false;
    mesh.traverse(o=>{if(o.name==='planted-island')island=o;if(o.geometry){count++;for(const v of o.geometry.attributes.position.array)if(!Number.isFinite(v))bad++;}});
    old.traverse(o=>{if(o.name==='planted-island')oldIsland=true;});
    if(bad||!!island!==(year>=(j.eraSince||j.since))||oldIsland)failures.push(file+' invalid geometry/era '+j.name);
    const box=new THREE.Box3().setFromObject(mesh),cut=[];
    if(island)for(let s=Math.max(0,j.s-j.radius*3);s<=Math.min(track.length,j.s+j.radius*3);s+=2){
      const p=renderer.posAtMetres(s,0,{}),ray=new THREE.Raycaster(new THREE.Vector3(p.x,p.y+20,p.z),new THREE.Vector3(0,-1,0));
      if(ray.intersectObject(island,false).some(h=>h.point.y>=p.y-.1))cut.push(Math.round(s*100)/100);
    }
    rows.push({track:track.id,id:j.id,name:j.name,s:j.s,meshes:count,bad,extent:box.getSize(new THREE.Vector3()).toArray(),
      centrelineIslandOverlap:cut.length,overlapStations:cut,modern:mesh.userData.aidRoundabout.modern});
  }
}
const result={year,note:'Mesh validity plus current rendered centreline/island intersections. Overlaps must be bypassed by directed circulating paths before driving certification.',failures,rows};
fs.writeFileSync(path.resolve(root,option('report','docs/diagnostics/roundabout_meshes.json')),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({models:rows.length,failures,overlapping:rows.filter(r=>r.centrelineIslandOverlap).map(r=>({road:r.track,name:r.name,count:r.centrelineIslandOverlap}))},null,2));
if(failures.length)process.exitCode=1;
