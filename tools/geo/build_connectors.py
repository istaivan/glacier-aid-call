"""Drape only the short, audited connector candidates; do not install them."""
import argparse
import json
from pathlib import Path

import build_track

ROOT = Path(__file__).resolve().parents[2]
REPORT = ROOT / 'docs/diagnostics/sunset_connector_candidates.json'
OUTPUT = ROOT / '_out/connector-candidates'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('connectors', nargs='*', help='IDs from the connector audit; default all')
    parser.add_argument('--report', type=Path, default=REPORT, help='Audited connector recipes')
    parser.add_argument('--output', type=Path, default=OUTPUT, help='Separate candidate directory')
    args = parser.parse_args()
    report = json.loads(args.report.read_text())
    candidates = {p['id']: p for p in report['paths']}
    selected = args.connectors or list(candidates)
    if set(selected) - set(candidates):
        parser.error('Unknown connector ID')
    for name in selected:
        if (args.output / ('track_' + name + '.json')).exists():
            raise SystemExit('Existing candidate retained: ' + name)
    for name in selected:
        route = candidates[name]
        build_track.STAGES[name] = ([], route['coordinates'][0], route['coordinates'][-1],
                                   name.replace('_', ' ').upper())
        data = build_track.build(name, authored_route=route, output_dir=str(args.output))
        assert data['source']['connector']['fabricatedEdges'] == 0
        print('CANDIDATE ONLY: ' + name + '; gameplay registration and seam checks still required')


if __name__ == '__main__':
    main()
