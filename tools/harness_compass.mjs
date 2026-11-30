/* Geographic compass regression: survey coordinates, never renderer-local north. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
globalThis.window = globalThis;
globalThis.fetch = async url => {
  const p = path.join(root, 'live', url);
  return { ok: fs.existsSync(p), json: async () => JSON.parse(fs.readFileSync(p, 'utf8')) };
};
(0, eval)(fs.readFileSync(path.join(root, 'live/js/track.js'), 'utf8'));
const report = []; let passed = 0, failed = 0;
function check(name, ok) { if (ok) passed++; else { failed++; report.push('FAIL ' + name); } }
function delta(a, b) { return Math.abs(((a - b + 540) % 360) - 180); }
const proto = AidTrack.Track.prototype;
if (typeof proto.bearingAt !== 'function') {
  check('Track.bearingAt exists: the current HUD uses an arbitrary local heading', false);
} else {
  // Deliberately contradict local rendering orientation and geographic north.
  for (const [name, lat, lon, expected] of [
    ['north', [4800000,4800010,4800020], [-12200000,-12200000,-12200000], 0],
    ['east', [4800000,4800000,4800000], [-12200000,-12199990,-12199980], 90],
    ['south', [4800020,4800010,4800000], [-12200000,-12200000,-12200000], 180],
    ['west', [4800000,4800000,4800000], [-12199980,-12199990,-12200000], 270]
  ]) {
    const t = Object.assign(Object.create(proto), { raw:{lat,lon}, step:20, n:3, length:40 });
    for (const s of [0, 10, 20, 39, 40]) for (const dir of [-1, 1]) {
      check(name + ' at ' + s + ' dir ' + dir,
        delta(t.bearingAt(s,dir), (expected + (dir < 0 ? 180 : 0)) % 360) < .01);
    }
  }
  for (const id of AidTrack.available()) {
    const t = await AidTrack.load(id);
    let samples = 0;
    for (let s = 0; s <= t.length; s += Math.max(20,t.length/100)) {
      const a=t.bearingAt(s,1), b=t.bearingAt(s,-1);
      check(id+' finite compass '+s, Number.isFinite(a) && a>=0 && a<360);
      check(id+' reverse once '+s, delta(a,b)>179.999);
      samples++;
    }
    report.push(id+': '+samples+' positions checked in both directions');
  }
  const south = await AidTrack.load('harborview_i5');
  check('I-5 toward Seattle is southerly at MP 240',
    delta(south.bearingAt(south.metresAtMilepost(240),1),180)<70);
}
report.push(`PASS ${passed} FAIL ${failed}`);
const output=path.join(root,'docs/diagnostics/compass.txt');
fs.mkdirSync(path.dirname(output),{recursive:true});
fs.writeFileSync(output,report.join('\n')+'\n');
console.log(report.join('\n')); process.exitCode=failed?1:0;
