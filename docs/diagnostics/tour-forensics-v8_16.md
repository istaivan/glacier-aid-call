# Network tour forensics

- 333 of 333 steps done, 0 failed, 0 remaining, across 9 run(s); 0 run(s) killed.
- Growth: page grows every run (median +1.33 MB/load): a leak on the tour path.
- Costliest destination: point_roberts_bc99_north (median 68054 ms over 1 loads).
- Arrival truth: max 0.00 m over 333 arrivals.

## Runs

| run | end | loads | seconds | heap first -> last (MB) | MB/load | nodes/load | died after |
|---|---|---|---|---|---|---|---|
| 1 | chunk | 40 | 396 | 48.5 -> 134.8 | 1.425 | 8.0 |  |
| 2 | chunk | 40 | 486 | 68.6 -> 129.1 | 0.911 | 9.3 |  |
| 3 | chunk | 40 | 525 | 53.3 -> 130.8 | 1.412 | 7.9 |  |
| 4 | chunk | 40 | 311 | 52 -> 120.8 | 1.326 | 8.7 |  |
| 5 | chunk | 40 | 320 | 47.9 -> 102 | 0.879 | 6.6 |  |
| 6 | chunk | 40 | 439 | 64.7 -> 82.4 | 0.789 | 5.8 |  |
| 7 | chunk | 40 | 674 | 58.9 -> 121.3 | 1.063 | 5.1 |  |
| 8 | chunk | 40 | 829 | 49.2 -> 124.3 | 1.662 | 4.4 |  |
| 9 | complete | 13 | 376 | 66.1 -> 95.8 | 5.688 | 22.8 |  |

## Cost by destination (top)

| stage | loads | median ms | max ms |
|---|---|---|---|
| point_roberts_bc99_north | 1 | 68054 | 68054 |
| lynden_west_circle_275087764_forward | 1 | 62858 | 62858 |
| guide_sr539_circle_121297328_forward | 1 | 59649 | 59649 |
| pole_guide_nb_to_544 | 1 | 58511 | 58511 |
| exit2a_hwy99_sb_exit_east | 1 | 58082 | 58082 |
| chuckanut231_i5_nb_entry_from_south | 1 | 56995 | 56995 |
| everson_north_circle_685999132_forward | 1 | 50304 | 50304 |
| sunset_i5_sb_exit | 1 | 40884 | 40884 |
| exit2a_hwy99_nb_exit_east | 1 | 39704 | 39704 |
| baker_stjoe_circle_755687139_reverse | 1 | 38956 | 38956 |
| lynden_west_circle_275087764_reverse | 1 | 38279 | 38279 |
| nugent_542_west_to_everson_north | 1 | 37898 | 37898 |
| pole_guide_nb_through | 1 | 37873 | 37873 |
| lynden_west_circle_275087763_reverse | 1 | 37339 | 37339 |
| baker_stjoe_circle_865165246_reverse | 1 | 34728 | 34728 |
