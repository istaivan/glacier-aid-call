# Network tour forensics

- 296 of 299 steps done, 0 failed, 3 remaining, across 2 run(s); 2 run(s) killed.
- Kill map: run 1 died after kincaid_i5_sb_entry_from_west>harborview_i5@?172 (172 loads in, heap None MB); run 1 died after lynden_vgh>meridian_i5_nb_entry@?133 (133 loads in, heap None MB).
- No two kills at the same place: consistent with host memory pressure rather than a road.
- Growth: no heap samples.
- Arrival truth: max 0.00 m over 296 arrivals.

## Runs

| run | end | loads | seconds | heap first -> last (MB) | MB/load | nodes/load | died after |
|---|---|---|---|---|---|---|---|
| 1 | killed | 172 | None | None -> None | None | None | kincaid_i5_sb_entry_from_west>harborview_i5@?172 |
| 1 | killed | 133 | None | None -> None | None | None | lynden_vgh>meridian_i5_nb_entry@?133 |

## Cost by destination (top)

| stage | loads | median ms | max ms |
|---|---|---|---|
