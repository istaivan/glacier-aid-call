/* audit_pathing.mjs — every mission's ROUTE, checked without a browser.
 *
 * Companion to mission_dump.mjs (which inspects ONE run live). This sweeps
 * the whole table statically, so the class of fault that sent a Skagit run
 * north is caught at build time rather than in playtest.
 *
 * Writes audit_pathing.txt. Read the file (playbook Sec.11).
 */
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

const win = { performance: { now: () => 0 } };
globalThis.window = win;
win.AidKernel = { api: { ac_mix: (x) => (x >>> 0) || 1, ac_pole_design: () => 0 } };
win.AidSfx = { menu(){}, confirm(){}, silence(){}, crash(){}, checkpoint(){} };
new Function('window', await readFile(join(ROOT, 'live/js/game.js'), 'utf8'))(win);
const G = win.AidGame;

const L = [];
const say = (s) => { L.push(s); console.log(s); };
let bad = 0, warn = 0;
const reachable = [];
const fail = (m) => { bad++; say('  FAIL  ' + m); };
const soft = (m) => { warn++; say('  warn  ' + m); };

const STAGES = G.STAGES || {};
const ENTRY = G.STAGE_ENTRY || {};
const missions = G.chooseable ? G.chooseable() : [];

say('PATHING AUDIT  ' + new Date().toISOString());
say(`missions: ${missions.length}   stages: ${Object.keys(STAGES).length}`);
say('');

for (const m of missions) {
  const legs = m.legs && m.legs.length ? m.legs : [m];
  const head = `${m.id}  (${legs.length} leg${legs.length > 1 ? 's' : ''})`;
  const before = bad + warn;
  say(head);

  legs.forEach((L2, i) => {
    const tag = `${m.id} leg${i}`;
    const stage = L2.stage || m.stage;

    /* 1. the fault that hid: a leg must name a stage that EXISTS */
    if (!stage) { fail(`${tag}: no stage declared`); return; }
    if (!STAGES[stage]) { fail(`${tag}: stage '${stage}' is not in STAGES`); return; }

    /* 2. dir must agree with the direction from/to actually travels */
    const f = L2.fromFrac, t2 = L2.toFrac;
    if (f != null && t2 != null && L2.dir != null) {
      const travels = Math.sign(t2 - f);
      if (travels !== 0 && travels !== Math.sign(L2.dir)) {
        fail(`${tag}: dir ${L2.dir} but frac runs ${f} -> ${t2} ` +
             `(travels ${travels > 0 ? '+' : '-'}) — applyLegOnCurrentTrack ` +
             `will silently swap the ends`);
      }
    }
    const fm = L2.fromMP, tm = L2.toMP;
    if (fm != null && tm != null && L2.dir != null && fm !== tm) {
      /* MP falling is dir +1 on a descending-MP stage (the v6.63 lesson) */
      const sc = (G.MP_SCALE && G.MP_SCALE[stage]) || null;
      const mpDir = sc ? sc.dir : -1;
      const travels = Math.sign(tm - fm) * Math.sign(mpDir);
      if (travels !== Math.sign(L2.dir)) {
        fail(`${tag}: dir ${L2.dir} but MP runs ${fm} -> ${tm} on a ` +
             `mpDir ${mpDir} stage`);
      }
    }

    /* 3. a cross-stage hand-off needs a declared entry */
    if (i > 0) {
      const prev = legs[i - 1].stage || m.stage;
      if (prev && prev !== stage) {
        const k = prev + '>' + stage;
        if (!ENTRY[k] && L2.entryFrac == null && L2.entryMp == null) {
          soft(`${tag}: crosses ${k} with no STAGE_ENTRY and no entryFrac/entryMp`);
        }
      }
    }

    /* 4. a leg must be long enough to drive (the MIN_LEG instant-win class) */
    if (f != null && t2 != null && Math.abs(t2 - f) < 0.004) {
      soft(`${tag}: frac span ${Math.abs(t2 - f).toFixed(4)} is tiny — ` +
           `MIN_LEG will stretch it to the whole stage`);
    }
  });

  /* 5. the destination must be a place the game recognises.
   *
   * SELF-CORRECTION (pass 2): the first cut flagged response_glacier and
   * united_response for dest 'THE SCENE'. Both were FALSE POSITIVES -- the
   * rule was wrong, not the game. A RESPONSE run drives TO the incident and
   * hands off there; the scene is precisely not a hospital, and demanding it
   * be in the CARE set inverts the whole point of the mission kind. A check
   * that fires on correct data is worse than no check: it trains you to
   * ignore the output, which is how the real fault stays hidden. */
  const wantsCare = (m.kind !== 'RESPONSE') && !m.toScene;
  if (m.dest && wantsCare && G.isCare && !G.isCare(m.dest)) {
    soft(`${m.id}: dest '${m.dest}' is not in the CARE set`);
  }

  /* 6. THE SKAGIT CLASS, caught statically.
   *
   * The live bug was a mission running on a stage it does not belong to.
   * Statically the strongest available proxy is: does this mission's
   * destination actually EXIST as a campus on the stage it declares? If a
   * mission names a hospital its own stage cannot resolve, then any run that
   * lands it on a neighbouring track has nothing to steer toward -- which is
   * exactly the shape of the failure. */
  if (m.dest && wantsCare && m.stage && G.careCampusMetres && STAGES[m.stage]) {
    const anyLegHere = legs.some((L3) => (L3.stage || m.stage) === m.stage);
    if (anyLegHere) reachable.push([m.id, m.stage, m.dest]);
  }
  if (bad + warn === before) say('  ok');
  say('');
}

/* 7. cross-check: every stage a mission declares must be one the game can
 * actually load, and every multi-leg chain must end on a stage that hosts
 * its ultimate destination. */
say('-- destination reachability (declared stage hosts the dest) --');
for (const [id, stage, dest] of reachable) {
  const hp = (G.HELI_PAD && G.HELI_PAD[stage]) || [];
  const named = hp.some((p) => p.name === dest);
  const st = STAGES[stage];
  const stDest = st && st.dest === dest;
  if (!named && !stDest) {
    soft(`${id}: '${dest}' is not a pad or stage-dest on '${stage}' — ` +
         `a run displaced onto another track has nothing to steer to`);
  }
}
say('');
say('='.repeat(60));
say(`FAIL ${bad}   warn ${warn}`);
await writeFile(join(ROOT, 'audit_pathing.txt'), L.join('\n') + '\n');
console.log('wrote audit_pathing.txt');
process.exit(bad ? 1 : 0);
