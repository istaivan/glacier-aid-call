#!/usr/bin/env python3
"""tour_forensics.py -- aggregate learnings from a network tour's checkpoint,
finished or not (2026-09-18).

Douglas: "be able to forensically draw aggregate learnings from failed tours".
A killed tour used to leave a scrollback and nothing else. The checkpoint now
carries every arrival (error, load time, JS heap, DOM nodes, run id) and every
run's end reason, so a tour that died still answers:

  * WHERE it died: the last arrival of each killed run, how many loads into
    that run, at what heap -- the kill map. Kills at the same place twice
    point at a road; kills at different places but similar heap point at
    growth.
  * WHETHER THE PAGE GROWS: heap and DOM-node slope per load within each run
    (MB per load, nodes per load) and the heap at each run's end. A positive
    slope that survives every run is a leak in the tour path; a flat slope
    with kills anyway is the host, not the game.
  * WHAT COSTS: load time per destination stage (median / max) and the
    slowest ten arrivals -- big tracks and connector chains show up here.
  * WHAT FAILED: failures grouped by message class and by stage, with the
    console errors that were current when each failed.
  * HOW TRUE THE JUNCTIONS ARE: arrival-error distribution and the worst
    ten pairs (any above 0.5 m is a calibration question).

    python tools/tour_forensics.py _out/tour-v8_16.checkpoint.json [more.json ...]
        [--out docs/diagnostics/tour-forensics-v8_16]

Writes <out>.json and <out>.md; prints the md.
"""
import argparse, json, re, statistics as st
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

def slope(xs, ys):
    n = len(xs)
    if n < 3: return None
    mx, my = sum(xs) / n, sum(ys) / n
    den = sum((x - mx) ** 2 for x in xs)
    return None if den == 0 else sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / den

def classify(msg):
    m = msg or ''
    if 'Network load failed' in m:
        try:
            d = json.loads(m.split('Network load failed: ', 1)[1])
            s = d.get('state') or {}
            if s.get('stage') != d.get('id'): return 'load: wrong stage arrived (%s wanted, %s loaded)' % (d.get('id'), s.get('stage'))
            if s.get('phase') != 'PLAYING': return 'load: not PLAYING (%s)' % s.get('phase')
            return 'load: arrived off the pin (>3 m)'
        except Exception: return 'load: failed'
    if 'fixture source mismatch' in m: return 'fixture: source stage mismatch'
    if 'fork missing' in m: return 'fixture: fork not calibrated'
    if 'Runtime.evaluate' in m or 'Target closed' in m or 'WebSocket' in m: return 'browser: connection lost'
    return re.sub(r'\d+(\.\d+)?', '#', m)[:80]

def analyse(paths):
    cks = [json.loads(Path(p).read_text(encoding='utf-8')) for p in paths]
    out = {'files': [str(p) for p in paths], 'trees': [{'links': c.get('links'), 'steps': c.get('steps')} for c in cks]}
    done, fails, runs = {}, [], []
    for i, c in enumerate(cks):
        for k, v in c.get('done', {}).items(): done[k] = dict(v, file=i)
        fails += [dict(f, file=i) for f in c.get('failures', [])]
        runs += [dict(r, file=i) for r in c.get('runs', [])]
    steps = max((c.get('steps') or 0) for c in cks)
    out['totals'] = {'steps': steps, 'done': len(done), 'failed': len(fails), 'remaining': max(0, steps - len(done) - len(fails)), 'runs': len(runs)}
    # --- kill map
    by_run = defaultdict(list)
    for k, v in done.items(): by_run[(v.get('file'), v.get('run'))].append(v)
    for lst in by_run.values(): lst.sort(key=lambda v: v.get('at', ''))
    kills = []
    for r in runs:
        lst = by_run.get((r['file'], r['id']), [])
        row = {'run': r['id'], 'file': r['file'], 'endReason': r.get('endReason'), 'loads': r.get('loads', len(lst)),
               'lastKey': r.get('lastKey'), 'lastHeapMB': r.get('lastHeapMB'),
               'firstHeapMB': lst[0].get('heapMB') if lst else None,
               'secondsAlive': None}
        if lst and lst[0].get('at') and lst[-1].get('at'):
            from datetime import datetime
            f = datetime.fromisoformat(lst[0]['at'].replace('Z', '+00:00')); l = datetime.fromisoformat(lst[-1]['at'].replace('Z', '+00:00'))
            row['secondsAlive'] = round((l - f).total_seconds())
        xs = list(range(len(lst))); hs = [v.get('heapMB') for v in lst]; ns = [v.get('nodes') for v in lst]
        if all(h is not None for h in hs): row['heapMBPerLoad'] = round(slope(xs, hs) or 0, 3) if len(lst) >= 3 else None
        if all(n is not None for n in ns): row['nodesPerLoad'] = round(slope(xs, ns) or 0, 1) if len(lst) >= 3 else None
        kills.append(row)
    out['runs'] = kills
    killed = [r for r in kills if r['endReason'] == 'killed']
    out['killMap'] = {'killedRuns': len(killed),
                      'diedAfter': [{'run': r['run'], 'lastKey': r['lastKey'], 'loadsIntoRun': r['loads'], 'heapMB': r['lastHeapMB']} for r in killed],
                      'samePlaceTwice': [k for k, n in defaultdict(int, {r['lastKey']: sum(1 for q in killed if q['lastKey'] == r['lastKey']) for r in killed}).items() if n >= 2]}
    # --- growth
    slopes = [r['heapMBPerLoad'] for r in kills if r.get('heapMBPerLoad') is not None]
    out['growth'] = {'heapMBPerLoadByRun': slopes, 'medianHeapMBPerLoad': round(st.median(slopes), 3) if slopes else None,
                     'heapAtRunEnds': [r['lastHeapMB'] for r in kills],
                     'verdict': ('page grows every run (median %+.2f MB/load): a leak on the tour path' % st.median(slopes)) if slopes and st.median(slopes) > 0.5
                                else ('page is flat (median %+.2f MB/load): memory pressure is the host, not the game' % st.median(slopes)) if slopes else 'no heap samples'}
    # --- cost by destination
    cost = defaultdict(list)
    for v in done.values():
        if v.get('ms') is not None: cost[v['to']].append(v['ms'])
    out['costByStage'] = sorted([{'stage': k, 'loads': len(v), 'medianMs': int(st.median(v)), 'maxMs': max(v)} for k, v in cost.items()], key=lambda r: -r['medianMs'])[:15]
    out['slowest'] = sorted([{'key': k, 'ms': v['ms'], 'heapMB': v.get('heapMB')} for k, v in done.items() if v.get('ms') is not None], key=lambda r: -r['ms'])[:10]
    # --- arrival truth
    errs = [v.get('error', 0) for v in done.values()]
    out['arrival'] = {'count': len(errs), 'maxM': max(errs) if errs else None, 'meanM': round(st.mean(errs), 4) if errs else None,
                      'above0_5m': sorted([{'key': k, 'error': v['error']} for k, v in done.items() if v.get('error', 0) > 0.5], key=lambda r: -r['error'])[:10]}
    # --- failures
    cls = defaultdict(list); byStage = defaultdict(int)
    for f in fails: cls[classify(f.get('message'))].append(f['key']); byStage[f['to']] += 1
    out['failures'] = {'byClass': {k: {'count': len(v), 'examples': v[:5]} for k, v in cls.items()},
                       'byDestination': dict(sorted(byStage.items(), key=lambda kv: -kv[1])),
                       'consoleErrorsSeen': sorted({e for f in fails for e in (f.get('consoleErrorsAt') or [])})[:10]}
    # --- learnings, in words
    L = []
    t = out['totals']
    L.append('%d of %d steps done, %d failed, %d remaining, across %d run(s); %d run(s) killed.' % (t['done'], t['steps'], t['failed'], t['remaining'], t['runs'], len(killed)))
    if killed:
        L.append('Kill map: ' + '; '.join('run %d died after %s (%d loads in, heap %s MB)' % (r['run'], r['lastKey'], r['loads'], r['lastHeapMB']) for r in killed) + '.')
        if out['killMap']['samePlaceTwice']: L.append('Same place twice: %s -- look at that road, not the host.' % ', '.join(out['killMap']['samePlaceTwice']))
        else: L.append('No two kills at the same place: consistent with host memory pressure rather than a road.')
    L.append('Growth: ' + out['growth']['verdict'] + '.')
    if out['costByStage']: c0 = out['costByStage'][0]; L.append('Costliest destination: %s (median %d ms over %d loads).' % (c0['stage'], c0['medianMs'], c0['loads']))
    if out['arrival']['count']: L.append('Arrival truth: max %.2f m over %d arrivals%s.' % (out['arrival']['maxM'], out['arrival']['count'], '' if not out['arrival']['above0_5m'] else '; %d above 0.5 m' % len(out['arrival']['above0_5m'])))
    if fails: L.append('Failures by class: ' + '; '.join('%s x%d' % (k, v['count']) for k, v in out['failures']['byClass'].items()) + '.')
    out['learnings'] = L
    return out

def md(out):
    lines = ['# Network tour forensics', '', *('- ' + l for l in out['learnings']), '', '## Runs', '',
             '| run | end | loads | seconds | heap first -> last (MB) | MB/load | nodes/load | died after |', '|---|---|---|---|---|---|---|---|']
    for r in out['runs']:
        lines.append('| %s | %s | %s | %s | %s -> %s | %s | %s | %s |' % (r['run'], r['endReason'], r['loads'], r['secondsAlive'], r['firstHeapMB'], r['lastHeapMB'], r.get('heapMBPerLoad'), r.get('nodesPerLoad'), r['lastKey'] if r['endReason'] == 'killed' else ''))
    lines += ['', '## Cost by destination (top)', '', '| stage | loads | median ms | max ms |', '|---|---|---|---|']
    for c in out['costByStage']: lines.append('| %s | %d | %d | %d |' % (c['stage'], c['loads'], c['medianMs'], c['maxMs']))
    if out['failures']['byClass']:
        lines += ['', '## Failures', '']
        for k, v in out['failures']['byClass'].items(): lines.append('- **%s** x%d: %s' % (k, v['count'], ', '.join(v['examples'])))
    if out['arrival']['above0_5m']:
        lines += ['', '## Arrivals above 0.5 m', ''] + ['- %s: %.2f m' % (a['key'], a['error']) for a in out['arrival']['above0_5m']]
    return '\n'.join(lines) + '\n'

if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('checkpoints', nargs='+'); ap.add_argument('--out')
    a = ap.parse_args()
    out = analyse(a.checkpoints)
    text = md(out); print(text)
    if a.out:
        Path(a.out + '.json').write_text(json.dumps(out, indent=1), encoding='utf-8')
        Path(a.out + '.md').write_text(text, encoding='utf-8')
        print('wrote', a.out + '.json', a.out + '.md')
