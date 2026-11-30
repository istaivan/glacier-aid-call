### 2026-08-05 — v6.28 — STAGE_ENTRY coordinate close-up (Sedro / Cook / 542×I-5)

Douglas freeze recovery continued the handoff work list: **measured lat/lon
gaps** on fork landings after the Whidbey SR-20 extension and Chuckanut land.

| Join | Was | Now |
|---|---|---|
| Sedro SR-9 × SR-20 | **~35 km** (both pins at frac 0.14) | **~110 m** (nooksack 0.998 ↔ skagit 0.001) |
| Cook / Burlington I-5 × 20 | **~4–5 km** | **~20 m** (skagit 0.185 ↔ I-5 0.278) |
| 542 × I-5 Bellingham | **~4 km** (baker MP 2.5) | **~60 m** (baker frac 0.988 ↔ I-5 0.003) |
| Nugent’s × SR-9 N | ~370 m | **~25 m** (everson frac 0.001) |
| Chuckanut × Lakeway Exit 253 | ~450 m | **~20 m** (chuck 0.943 ↔ I-5 0.023) |
| Chuckanut × Woburn/542 | ~3.7 km | still ~**2.7–3.8 km** — honest hop up Woburn (no city extract yet) |

Fork prompt stations + `leftEntry`/`rightEntry` updated to match. Kernel
**AC_VERSION 628** (version triad only).

'''
path='ROADMAP.md'
text=open(path,encoding='utf-8',errors='replace').read()
if 'v6.28' not in text[:2500]:
    marker='### 2026-08-05 — v6.27'
    if marker in text:
        text=text.replace(marker, open('CON').read() if False else '''### 2026-08-05 — v6.28 — STAGE_ENTRY coordinate close-up (Sedro / Cook / 542×I-5)

Douglas freeze recovery continued the handoff work list: **measured lat/lon
gaps** on fork landings after the Whidbey SR-20 extension and Chuckanut land.

| Join | Was | Now |
|---|---|---|
| Sedro SR-9 × SR-20 | **~35 km** (both pins at frac 0.14) | **~110 m** (nooksack 0.998 ↔ skagit 0.001) |
| Cook / Burlington I-5 × 20 | **~4–5 km** | **~20 m** (skagit 0.185 ↔ I-5 0.278) |
| 542 × I-5 Bellingham | **~4 km** (baker MP 2.5) | **~60 m** (baker frac 0.988 ↔ I-5 0.003) |
| Nugent’s × SR-9 N | ~370 m | **~25 m** (everson frac 0.001) |
| Chuckanut × Lakeway Exit 253 | ~450 m | **~20 m** (chuck 0.943 ↔ I-5 0.023) |
| Chuckanut × Woburn/542 | ~3.7 km | still ~**2.7–3.8 km** — honest hop up Woburn (no city extract yet) |

Fork prompt stations + `leftEntry`/`rightEntry` updated to match. Kernel
**AC_VERSION 628** (version triad only).

'''+marker, 1)
        open(path,'w',encoding='utf-8',newline='\n').write(text)
        print('roadmap 6.28 ok')
    else:
        print('no marker')
else:
    print('already')
