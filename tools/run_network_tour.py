#!/usr/bin/env python3
"""run_network_tour.py -- the network tour in short-lived chunks, resumed
from its checkpoint until complete (2026-09-18).

Why: the tour is ~300 real loads in one headless Chrome, 25+ minutes, and
twice now the host's low-memory guard killed it mid-way with nothing on disk
(8.07 at 172 arrivals, 8.16 at 133). Each relaunch here is a fresh process
that does at most --chunk arrivals, closes its Chrome, and exits; the probe's
--tour-checkpoint carries every arrival across runs. A kill costs one chunk.
The final run writes the ordinary report; partial runs write
<report>.partial.json. Nothing is retried blindly: a run that exits non-zero
without advancing the checkpoint counts as a strike, and three strikes stop.

    python tools/run_network_tour.py --era 7 --month 7 \\
        --report docs/diagnostics/browser-network-v8_16.json \\
        --checkpoint _out/tour-v8_16.checkpoint.json [--chunk 40] [--max-runs 20]

Afterwards: python tools/tour_forensics.py _out/tour-v8_16.checkpoint.json
"""
import argparse, json, os, subprocess, sys, time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--era', default='7'); ap.add_argument('--month', default='7')
    ap.add_argument('--soak', default='1'); ap.add_argument('--chunk', type=int, default=40)
    ap.add_argument('--max-runs', type=int, default=20)
    ap.add_argument('--report', required=True); ap.add_argument('--checkpoint', required=True)
    ap.add_argument('--extra', default='', help='extra probe args, quoted')
    a = ap.parse_args()
    ck = ROOT / a.checkpoint; report = ROOT / a.report
    log = ROOT / '_out' / (Path(a.checkpoint).stem + '.runs.log')
    strikes = 0
    for run in range(1, a.max_runs + 1):
        before = progress(ck)
        cmd = ['node', 'tools/probe_browser.mjs', '--network-smoke', '--era', a.era, '--month', a.month,
               '--soak', a.soak, '--quiet', '--report', str(report), '--tour-checkpoint', str(ck),
               '--tour-chunk', str(a.chunk)] + (a.extra.split() if a.extra else [])
        t0 = time.time()
        with log.open('a', encoding='utf-8') as f:
            f.write('\n=== run %d  %s\n' % (run, time.strftime('%Y-%m-%d %H:%M:%S')))
            f.flush()
            r = subprocess.run(cmd, cwd=ROOT, stdout=f, stderr=subprocess.STDOUT)
        after = progress(ck)
        print('run %d: exit %d, %d -> %d of %d done, %d failed, %.0f s' % (
            run, r.returncode, before[0], after[0], after[2], after[1], time.time() - t0), flush=True)
        if after[2] and after[0] + after[1] >= after[2]:
            ok = report.exists()
            print('TOUR COMPLETE: %d loads, %d failed; report %s' % (after[0], after[1], 'written' if ok else 'MISSING'))
            return 0 if (ok and after[1] == 0 and r.returncode == 0) else 1
        if after[0] <= before[0]:
            strikes += 1
            print('  no progress this run (strike %d of 3)' % strikes)
            if strikes >= 3:
                print('STOPPED: three runs without progress; read %s and the forensics' % log)
                return 2
        else:
            strikes = 0
        time.sleep(3)   # let the previous Chrome's memory come back
    print('STOPPED: max runs reached')
    return 3

def progress(ck):
    try:
        d = json.loads(Path(ck).read_text(encoding='utf-8'))
        return (len(d.get('done', {})), len(d.get('failures', [])), d.get('steps', 0))
    except Exception:
        return (0, 0, 0)

if __name__ == '__main__':
    sys.exit(main())
