#!/usr/bin/env python3
"""tour_log_to_checkpoint.py -- recover a checkpoint from an OLD tour's
scrollback (2026-09-18), so tours that died before the checkpoint existed
still feed tour_forensics.py.

Reads `Network junction OK: a > b error 0.00m` lines (plus any FAILED /
'probe crashed' / EXIT lines) and writes a checkpoint with one run whose end
reason is 'complete' (EXIT=0 seen), 'crash' (an error line) or 'killed' (the
log just stops). No heap or timing -- those did not exist -- so the kill map
and arrival truth work, the growth analysis says 'no heap samples'.

    python tools/tour_log_to_checkpoint.py _out/browser-network-v8_07-interrupted-172.txt _out/tour-v8_07-interrupted.checkpoint.json
"""
import json, re, sys
from pathlib import Path

def convert(log, out, steps=None, links=None):
    text = Path(log).read_text(encoding='utf-8', errors='replace')
    done, order = {}, 0
    for m in re.finditer(r'Network junction OK: (\S+) > (\S+) error ([\d.]+)m', text):
        order += 1
        key = '%s>%s@?%d' % (m.group(1), m.group(2), order)
        done[key] = {'from': m.group(1), 'to': m.group(2), 'node': None, 'error': float(m.group(3)), 'ms': None, 'run': 1,
                     'at': '', 'heapMB': None, 'nodes': None, 'consoleErrors': 0}
    fails = [{'key': m.group(1) + '>' + m.group(2), 'from': m.group(1), 'to': m.group(2), 'message': m.group(3).strip(), 'run': 1}
             for m in re.finditer(r'Network junction FAILED: (\S+) > (\S+) -- (.*)', text)]
    if re.search(r'EXIT=0', text): reason = 'complete'
    elif re.search(r'probe crashed|Error:|PROBE FAILED', text): reason = 'crash'
    else: reason = 'killed'
    m2 = re.search(r'Network smoke: (\d+) real loads across (\d+) calibrated pairs', text)
    last = list(done)[-1] if done else None
    ck = {'version': 1, 'links': links or (int(m2.group(2)) if m2 else None), 'steps': steps or (len(done) if reason == 'complete' else None),
          'done': done, 'failures': fails, 'errors': [],
          'runs': [{'id': 1, 'started': '', 'loads': len(done), 'lastKey': last, 'lastHeapMB': None,
                    'ended': '' if reason != 'killed' else None, 'endReason': reason, 'source': str(log)}]}
    Path(out).write_text(json.dumps(ck), encoding='utf-8')
    print('%s: %d arrivals, %d failed, end reason %s -> %s' % (log, len(done), len(fails), reason, out))

if __name__ == '__main__':
    convert(sys.argv[1], sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else None)
