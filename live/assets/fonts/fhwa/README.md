# FHWA Series / Highway Gothic (Roadgeek 2014)

These are the digital Standard Alphabets for Highway Signs — the lettering
used by FHWA, WSDOT, and (historically and still in many roles) Canadian TAC
practice.

Source: Roadgeek 2014 by Sammi De Guzman (MIT License)
  https://github.com/sammdot/roadgeek-fonts

## United States (WSDOT / MUTCD)
WSDOT does not publish a proprietary face. Federal Series *is* the answer.

  B / C   constrained plates, exit plaques
  D       street blades, milepost stack, compact plates
  E       regulatory words (SPEED LIMIT), shield numerals
  EM      freeway guide / overhead destinations
  EEM     modern positive-contrast guide (post-button spacing)
  F       largest shield numerals when space allows

## Canada (TAC MUTCDC) / British Columbia
- **Pre-2006 BC and TAC historical:** same FHWA Series family (Highway Gothic).
- **BC T15-06 (2006+):** province adopted Clearview Type Font System for road
  signs. **ClearviewHwy® is proprietary** (Terminal Design) and is *not*
  redistributable in this zip. Until licensed Clearview files can be dropped
  into `assets/fonts/clearview/`, the game maps modern BC positive-contrast
  guide legend to **Series EEM** with slightly open letter-spacing — the
  closest free Series match. Regulatory / numerals stay Series E.

To install real Clearview later: place licensed TTFs under
`live/assets/fonts/clearview/` named `ClearviewHwy-*.ttf` and extend
`loadFonts()` in `signs.js` to register them as `Clearview Hwy 5W` etc.

Press Start 2P remains for HUD/UI chrome only — never on road signs.

**Not for hazmat placards.** Identification numbers on DOT diamonds / orange
panels are Alpine Gothic, Alternate Gothic No. 3, or Helvetica Medium per
49 CFR § 172.332 — see `../dot/README.md` and `AidHazmat.loadFonts()`.
