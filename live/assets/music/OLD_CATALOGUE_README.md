# Older instrumental catalogue (OctoDeka & earlier)

Source: `C:\Users\exede\OneDrive\Desktop\SoundCloud tracks`
(Alpha Remasters trims + root short masters + early numbered Doug catalogue)

Rule: **instrumental only** — lyrical/vocalZap masters excluded by filter.

Album tag in game: **OctoDeka & Earlier**  
Files: `old01.mp3` … `old43.mp3` (short names for itch paths)  
Manifest: `old_catalogue.json`

## hearthis.at store links

Older tracks often live on [hearthis.at/doug-stoothoff](https://hearthis.at/doug-stoothoff/) more completely than on SoundCloud.

- Scrape script: `tools/scrape_hearthis_old.py` (API: `api-v2.hearthis.at/doug-stoothoff/?type=tracks`)
- Permalink map: `old_hearthis_map.json`
- `MusicManager.js` `urls.hearthis` per `oldNN`
- HUD button: **hearthis.at**

Unmatched titles fall back to the artist profile URL.

Douglas P. Stoothoff

## Catalogue release numbers (Roman)

Old-pool tracks use Douglas's personal catalogue numbers (not sequential old01…).
Sources: hearthis.at track **descriptions** (`N : Title released…`, `Release XXXI (31)`,
`is Track IX`, `sixth (VI)`, etc.), cross-checked with user anchors:

- Just Warmin' Up → **IX** (9)
- Readmittance To Polite Society → **XLIII** (43)
- Marvelous Drug, Testosterone → **XLV** (45)

HUD displays `[IX]` via `MusicManager.toRoman(release)`.
Unresolved titles show `—` until a descriptor is found.
See `old_release_map.json` for the full scrape map.

### Verified so far (old id → catalogue Roman)

| id | # | Roman | Title |
|----|---|-------|-------|
| old01 / old12 | 9 | IX | Just Warmin' Up |
| old17 | 5 | V | Odd Little Ways, Parte The First |
| old15 | 6 | VI | Dissatisfaction Expands To The Available Space |
| old20 | 20 | XX | You're A Real Piece O'Luck |
| old11 | 27 | XXVII | Maybe I'll Bribe Her With Some Fruit |
| old04 | 31 | XXXI | Excuse Me, Do You Know The Lay Of The Land |
| old06 | 43 | XLIII | Readmittance To Polite Society |
| old03 | 45 | XLV | Marvelous Drug, Testosterone |
| old30 | 107 | CVII | Haze Sheathes The Yellow Face |
| old26 | 144 | CXLIV | Theory Versus Application III |
| old29 | 145 | CXLV | I Weird You Out For Your Own Good |
| old09 | 191 | CXCI | I Had The Thought, But You Were Not There |
| old43 | 277 | CCLXXVII | OctoDream / Dream Of The Octopi |
| old08 | 305 | CCCV | Great Face For Philosophy |
| old13 | 345 | CCCXLV | Pali Sandbox / Palisandbox |

Re-run: `python tools/finalize_old_releases.py` (needs `tools/hearthis_tracks_full.json` from API scrape).
