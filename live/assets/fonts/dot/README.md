# DOT / PHMSA hazmat placard numerals

Highway signs use FHWA Series (Roadgeek 2014) under `../fhwa/`.
Hazmat placards are a **different** federal face, from the HMR:

## 49 CFR § 172.332 — Identification number markings

| Display | Required face | Size |
|---|---|---|
| **On a placard** | black **Alpine Gothic** or **Alternate Gothic No. 3** | 88 mm (3.5 in) on a white band 100 mm high × ~215 mm wide |
| **On an orange panel** | black **Helvetica Medium** | 100 mm (3.9 in) on 160 × 400 mm orange field |

Class / division numerals (§ 172.519) must be ≥ 41 mm; the HMR does not
name a face for the tip number — industry uses the same gothic family.

## Free digitisation shipped here

Alpine Gothic / Alternate Gothic No. 3 are commercial metal faces (Morris
Fuller Benton / ATF lineage). We ship:

- **League Gothic Condensed** → maps to Alternate Gothic No. 3 width
- **League Gothic Regular** → broader Alternate Gothic (fallback)

Source: [The League of Moveable Type — League Gothic](https://github.com/theleagueof/league-gothic)
License: SIL Open Font License 1.1 (`OFL.md`)

Helvetica Medium is proprietary (Linotype). Orange-panel numerals fall back
to the system Helvetica / Arial stack at draw time — not redistributed.

## Parallel to Roadgeek

Same discipline as road signs: real federal lettering, free digitisation,
loaded via `FontFace` before any placard canvas is baked
(`AidHazmat.loadFonts()` from `main.js`, next to `AidSigns.loadFonts()`).

## Pictograms (not fonts)

The class symbols (flame, skull, cylinder, bomb, flame-over-circle,
corrosive tubes/hand, class-9 bars) are **drawn in code** in
`live/js/hazmat.js` (`drawPlacardFace`) to PHMSA Chart proportions —
same approach as MUTCD sign faces in `signs.js`. They are not typefaces.
