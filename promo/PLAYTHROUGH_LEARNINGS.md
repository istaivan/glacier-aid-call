# PLAYTHROUGH LEARNINGS — Glacier Aid Call

Governed by `PLAYTHROUGH_VIDEO_HARNESS_PLAYBOOK.md` (v1.2) and powered by `D:\DPS Playthrough Utility` (`v0.15`).

## Making-Of & Recon Summary
- **Version:** `8.17` · **Genre:** `driving_3d` · **Engine:** Three.js + 2D Canvas Pole-Position/EMS HUD + C/WASM `AidKernel`
- **Primary Source:** `ROADMAP.md` (SR-542 OpenStreetMap + USGS 3DEP / NRCan CDEM terrain, 8 decades of ambulances & MDT/CAD evolution, Hannegan Pass FR-32 final-boss hazards + Hannegan Run 40-bandit combat, manual rotary-wing flight, hospital arrival + handoff cutscenes).
- **Secondary Authoritative Source (In-Game Splash Explanations):** `live/js/ui.js` (`HOWTO_PAGES`, `CREDIT_PAGES`, `COMMAND REFERENCE 1–4`, `ROAD TEST DATA`, `ROTARY WING DATA`, `WHEN THE MAP LIES`, `DEDICATION`).
- **Music System:** `live/js/MusicManager.js` (`window.PXMusic`, 65+ Douglas P. Stoothoff tracks, `#music-mini` + `#mini-nowplaying` always visible while driving with bobbing 8th notes & track title/release/album).

## Winning Human-Grade Pilot Tactics (`lib/pilots/driving_3d.mjs`)
1. **Curvature-Lookahead Patient Protection:** Scan `track.curv` 30–180 m ahead along `dir` and compute `vSafe = sqrt(0.30 * 9.81 * grip / maxCurv)` when carrying a patient (`0.62 g` when responding empty), holding 91–100% patient stability at up to 109–117 km/h.
2. **Vehicle-Local Lateral Steering:** `G.lateral` is already vehicle-local — never flip steering sign on uphill `dir = -1` response missions!
3. **Hannegan Run Combat:** Steer purposefully toward ahead road pickups (`ds in [4..95]`), dodge road debris (`ds in [0..55]`), fire forward pickups (`Z`/`fireEdge`) at bandits ahead, drop rear hazards (`C`/`dropEdge`) at tailing bandits, and sound siren shove (`H`/`horn`) when a rammer closes laterally.
4. **Vortex-Ring-Safe Flight:** Keep forward speed up while descending gently (`vz > -1.4 m/s`) toward the landing zone.
5. **Music HUD Visibility:** Call `window.PXMusic.play(trackId)` at every waypoint switch matching the offline multi-track mix, and keep `#music-mini` unhidden during `FLIGHT` too so viewers always see the active Douglas P. Stoothoff track name.

## What Was Wrong Before It (Fossil Log)
- **Uphill `dir = -1` steering inversion (caught in `DRY=1` #1):** Multiplying steer by `dir >= 0 ? 1 : -1` steered the 1980s rain uphill `response_glacier` rig into the shoulder (`174 m`, `pt=0.36`). Removing the sign flip immediately raised the run to `750 m`, `117 km/h`, and `pt=1.00`, and the fix was folded directly back into `D:\DPS Playthrough Utility\lib\pilots\driving_3d.mjs`.
- **Global CDP `const` redeclaration (caught in `DRY=1` #1):** Running `const m = ...` inside repeated `Runtime.evaluate` calls threw `Identifier 'm' has already been declared`. Wrapping all inline CDP expressions in an IIFE `(() => { ... })()` eliminated it.
- **Wrong mirror method name (caught in `DRY=1` #2):** Calling `renderer.setMirror(true)` threw `TypeError` — Glacier's real renderer method (from `main.js` line 643) is `renderer.toggleMirror()`.
- **Genre mis-scoring in `lib/analyze.mjs` (caught in utility `self_test.mjs`):** Repeated `"Mount Baker"` strings matched `topdown_rpg`'s bare `mount` regex; scoped `topdown_rpg` to `exotic mount|cavalier` and boosted `driving_3d` with `mount baker|sr-542|roadway|dispatch`.
