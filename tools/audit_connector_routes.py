"""Measure real, directed Sunset ramps against the existing shipped tracks.

Authoring evidence only. No game geometry is rebuilt or installed here.
"""
import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tools/geo'))
from directed_roads import Roads

CACHES = ['osm_i5', 'osm_sr542', 'osm_bham', 'osm_feat_i5']
PLANS = [
    ('sunset_i5_sb_exit', 37031632, 37031614, 'i5_north_peacearch', -1, 'baker_stjoe'),
    ('sunset_i5_nb_entry', 37021731, 37021719, 'baker_stjoe', None, 'i5_north_peacearch'),
    ('sunset_i5_nb_exit', 37021752, 37021731, 'harborview_i5', -1, 'baker_stjoe'),
    # The short western slip ends back on Sunset, NOT on I-5. Continue over
    # the street connection and around the actual southbound entrance loop.
    ('sunset_i5_sb_entry_west', 37031614, 37045770, 'baker_stjoe', None, 'harborview_i5'),
    ('sunset_i5_sb_entry_loop', 37045743, 37045770, 'baker_stjoe', None, 'harborview_i5'),
]


def nearest(track, point):
    # Diagnostic only: proximity never grants permission to cross to a road.
    cx = math.cos(math.radians(point[1])) * 111320
    best = {'gapM': math.inf}
    for i in range(len(track['lat']) - 1):
        ax = (track['lon'][i] / 1e5 - point[0]) * cx
        az = (track['lat'][i] / 1e5 - point[1]) * 111320
        dx = (track['lon'][i + 1] - track['lon'][i]) / 1e5 * cx
        dz = (track['lat'][i + 1] - track['lat'][i]) / 1e5 * 111320
        fraction = max(0, min(1, -(ax * dx + az * dz) / (dx * dx + dz * dz or 1)))
        gap = math.hypot(ax + fraction * dx, az + fraction * dz)
        if gap < best['gapM']:
            best = {'gapM': gap, 'metres': (i + fraction) * track['stepM']}
    return best


def main():
    ways, relations = [], []
    for name in CACHES:
        data = json.loads((ROOT / 'tools/geo/cache' / (name + '.json')).read_text())
        for entity in data.get('ways', data.get('elements', [])):
            if entity.get('type') == 'relation':
                relations.append(entity)
            elif entity.get('type') == 'way' and any(
                    48.765 < p['lat'] < 48.785 and -122.49 < p['lon'] < -122.44
                    for p in entity.get('geometry', [])):
                ways.append(entity)
    roads = Roads(ways, relations)
    tracks = {name: json.loads((ROOT / 'live/data' / ('track_' + name + '.json')).read_text())
              for name in {'baker_stjoe', 'i5_north_peacearch', 'harborview_i5'}}
    paths = []
    for name, start, end, source, direction, target in PLANS:
        path = roads.route(start, end, max_length=2500)
        ids = list(dict.fromkeys(path['wayIds']))
        path.update(id=name, fromRoad=source, fromDir=direction, toRoad=target,
                    sourcePin=nearest(tracks[source], path['coordinates'][0]),
                    destinationPin=nearest(tracks[target], path['coordinates'][-1]),
                    ways=[{'id': wid, 'tags': roads.ways[wid]['tags']} for wid in ids])
        paths.append(path)
        print(f"{name}: {path['lengthM']:.2f}m, source gap {path['sourcePin']['gapM']:.2f}m, "
              f"destination gap {path['destinationPin']['gapM']:.2f}m, ways {ids}")
    report = {'note': 'Unreleased connector authoring evidence. Strict shared-node directed pavement; '
              'no fabricated edges. Existing track projections are diagnostic, not permission to '
              'cross carriageways. No ramp has been installed in the game by this script. '
              'Turn restrictions absent from cached extracts are not certified.',
              'sources': CACHES, 'graphWays': len(roads.ways), 'graphNodes': len(roads.positions),
              'refused': roads.refused, 'reviewWays': sorted(roads.review_ways), 'paths': paths}
    out = ROOT / 'docs/diagnostics/sunset_connector_candidates.json'
    out.write_text(json.dumps(report, indent=2) + '\n')
    print('Saved ' + str(out.relative_to(ROOT)))


if __name__ == '__main__':
    main()
