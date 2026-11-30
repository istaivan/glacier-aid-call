"""Connector authoring must never turn absent road data into new pavement."""
import sys
import unittest
import tempfile
from unittest.mock import patch
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent / 'geo'))
from directed_roads import Roads, NoRoute
import build_track


def way(wid, nodes, coords=None, **tags):
    coords = coords or [(n / 10000, 48) for n in nodes]
    return {'id': wid, 'nodes': nodes, 'geometry': [{'lon': x, 'lat': y} for x, y in coords],
            'tags': {'highway': 'secondary', **tags}}


def restriction(rule, start, via, end, **tags):
    return {'tags': {'type': 'restriction', 'restriction': rule, **tags}, 'members': [
        {'type': 'way', 'role': 'from', 'ref': start},
        {'type': 'node', 'role': 'via', 'ref': via},
        {'type': 'way', 'role': 'to', 'ref': end}]}


class ConnectorEvidence(unittest.TestCase):
    def test_explicit_oneway_and_reverse_direction(self):
        forward = Roads([way(10, [1, 2, 3], oneway='yes')])
        self.assertEqual(forward.route(1, 3)['nodes'], [1, 2, 3])
        with self.assertRaises(NoRoute): forward.route(3, 1)
        reverse = Roads([way(10, [1, 2, 3], oneway='-1')])
        self.assertEqual(reverse.route(3, 1)['nodes'], [3, 2, 1])
        with self.assertRaises(NoRoute): reverse.route(1, 3)

    def test_motorway_and_roundabout_defaults_allow_explicit_override(self):
        for tags in ({'highway': 'motorway'}, {'junction': 'roundabout'}):
            with self.subTest(tags=tags):
                roads = Roads([way(1, [1, 2], **tags)])
                with self.assertRaises(NoRoute): roads.route(2, 1)
                roads = Roads([way(1, [1, 2], **tags, oneway='no')])
                self.assertEqual(roads.route(2, 1)['nodes'], [2, 1])

    def test_nearby_disconnected_endpoints_stay_disconnected(self):
        roads = Roads([way(1, [1, 2]), way(2, [3, 4])])
        with self.assertRaises(NoRoute): roads.route(1, 4)

    def test_grade_separated_crossing_with_identical_xy_has_no_join(self):
        roads = Roads([way(1, [1, 2, 3], [(-.001, 48), (0, 48), (.001, 48)]),
                       way(2, [4, 5, 6], [(0, 47.999), (0, 48), (0, 48.001)], bridge='yes')])
        with self.assertRaises(NoRoute): roads.route(1, 6)

    def test_no_turn_and_only_turn_use_the_incoming_way(self):
        ways = [way(10, [1, 2], oneway='yes'), way(20, [2, 3], oneway='yes'),
                way(30, [2, 4, 5, 3], oneway='yes')]
        for rule in [restriction('no_right_turn', 10, 2, 20),
                     restriction('only_left_turn', 10, 2, 30)]:
            roads = Roads(ways, [rule])
            self.assertEqual(roads.route(1, 3)['nodes'], [1, 2, 4, 5, 3])
            self.assertEqual(roads.route(2, 3)['nodes'], [2, 3])

    def test_no_uturn_does_not_prohibit_continuing_on_same_way(self):
        roads = Roads([way(10, [1, 2, 3])], [restriction('no_u_turn', 10, 2, 10)])
        self.assertEqual(roads.route(1, 3)['nodes'], [1, 2, 3])

    def test_unknown_or_conditional_directions_are_not_guessed(self):
        for tags in ({'oneway': 'reversible'}, {'oneway:conditional': 'yes @ (Mo-Fr)'}):
            roads = Roads([way(10, [1, 2], **tags)])
            self.assertTrue(roads.refused)
            with self.assertRaises(NoRoute): roads.route(1, 2)

    def test_unsupported_conditional_restriction_requires_review(self):
        roads = Roads([way(10, [1, 2]), way(20, [2, 3])],
                      [restriction('no_left_turn', 10, 2, 20, **{'restriction:conditional': 'no_left_turn @ (Mo-Fr)'})])
        self.assertEqual(roads.review_ways, {10, 20})
        with self.assertRaises(NoRoute): roads.route(1, 3)

    def test_private_and_nonvehicle_paths_cannot_make_a_shortcut(self):
        roads = Roads([way(10, [1, 2]), way(20, [2, 3], access='private'),
                       way(30, [2, 3], highway='footway'), way(40, [3, 4])])
        with self.assertRaises(NoRoute): roads.route(1, 4)

    def test_exact_nodes_and_length_limit(self):
        roads = Roads([way(10, [1, 2, 3])])
        path = roads.route(1, 3)
        self.assertEqual(path['fabricatedEdges'], 0)
        with self.assertRaises(NoRoute): roads.route(1, 99)
        with self.assertRaises(NoRoute): roads.route(1, 3, max_length=path['lengthM'] - 1)

    def test_conflicting_cached_node_geometry_fails_loudly(self):
        with self.assertRaises(ValueError):
            Roads([way(10, [1, 2]), way(20, [2, 3], [(1, 48), (2, 48)])])

    def test_duplicate_way_cannot_silently_change_direction(self):
        with self.assertRaises(ValueError):
            Roads([way(10, [1, 2], oneway='yes'), way(10, [1, 2], oneway='no')])


class ConnectorSampling(unittest.TestCase):
    def test_exact_end_does_not_truncate_a_short_connector(self):
        points, _, length = build_track.resample([(0, 0), (53, 0)], lambda x, y: (x, y), 20, True)
        self.assertEqual(points[-1], (53, 0))
        self.assertEqual(len(points), 4)
        self.assertEqual(length, 53)
        legacy, _, _ = build_track.resample([(0, 0), (53, 0)], lambda x, y: (x, y), 20)
        self.assertEqual(legacy[-1], (40, 0))

    def test_authored_build_preserves_both_pins_and_refuses_absent_elevation(self):
        w = way(10, [1, 2], [(0, 48), (.0008, 48)], oneway='yes')
        authored = Roads([w]).route(1, 2)
        authored['ways'] = [w]
        stage = '__connector_fixture'
        build_track.STAGES[stage] = ([], (0, 48), (.0008, 48), 'Test connector')
        try:
            with tempfile.TemporaryDirectory(prefix='gac_connector_') as directory:
                with patch.object(build_track, 'sample_points', side_effect=lambda points, label: [100.0] * len(points)):
                    data = build_track.build(stage, authored_route=authored, output_dir=directory)
                self.assertEqual(data['lon'][0], 0)
                self.assertEqual(data['lon'][-1], 80)
                self.assertAlmostEqual(data['stepM'] * (data['count'] - 1), data['lengthM'], delta=.051)
                self.assertEqual(data['source']['connector']['fabricatedEdges'], 0)
                self.assertEqual(data['roadZ'], [400] * data['count'])
            with tempfile.TemporaryDirectory(prefix='gac_connector_missing_') as directory:
                with patch.object(build_track, 'sample_points', side_effect=lambda points, label: [None] * len(points)):
                    with self.assertRaisesRegex(ValueError, 'elevation is incomplete'):
                        build_track.build(stage, authored_route=authored, output_dir=directory)
                self.assertFalse(list(Path(directory).iterdir()))
        finally:
            del build_track.STAGES[stage]


if __name__ == '__main__':
    unittest.main()
