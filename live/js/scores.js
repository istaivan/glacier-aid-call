/* scores.js — fifty places, kept locally.
 *
 * AID CALL · Micro Jam 062 (SPEED) · (c) 2026 Douglas P. Stoothoff
 *
 * Pole Position kept a table and so does this: fifty rows, ranked by score,
 * each carrying the elapsed time to hundredths, the decade it was driven in,
 * and which run it was. Stored in localStorage; a fresh cabinet seeds itself
 * with a descending ladder so the table never looks broken on first boot.
 */
(function (global) {
  'use strict';

  var KEY = 'aidcall.scores.v1';
  var SIZE = 50;
  var rows = null;

  var SEED_NAMES = ['DPS', 'FD14', 'GLA', 'MTB', 'NKS', 'SR9', 'ICE', 'AID',
                    'RIG', 'EMT'];

  /* DES.
   *
   * Douglas's mother drove EMT on this road, and her Glacier-to-St-Joseph run
   * was twenty-eight minutes. When the harness was told the 92 km road "was
   * not an arcade course", that number is what corrected the record — and the
   * simulation now comes in at 28.9 minutes against it, which is how the
   * physics got validated at all.
   *
   * So she is in the table, near the top, several times, in the rigs she would
   * actually have been driving. 1,680,000 ms is twenty-eight minutes on the
   * nose. The others cluster around it the way a real logbook would: she did
   * this a lot, and most nights were close to the same.
   *
   * Not announced anywhere. Someone will notice the initials repeating and
   * wonder who DES was. */
  var DES_RUNS = [
    { rank: 1, ms: 1680000, era: '1970S', score: 41210 },  // the 28-minute run
    { rank: 2, ms: 1694500, era: '1970S', score: 40480 },
    { rank: 5, ms: 1712000, era: '1980S', score: 38150 },
    { rank: 9, ms: 1739500, era: '1980S', score: 35030 },
    { rank: 16, ms: 1768000, era: '1970S', score: 29540 },
    { rank: 24, ms: 1801500, era: '1980S', score: 23310 }
  ];

  function seed() {
    var out = [];
    for (var i = 0; i < SIZE; i++) {
      out.push({
        name: SEED_NAMES[i % SEED_NAMES.length],
        score: Math.max(500, 42000 - i * 780),
        /* Times have to be plausible for the run they claim. The first draft
         * seeded four-minute entries, which would have made DES's real
         * twenty-eight minutes look seven times slower than the field instead
         * of the benchmark it actually is. Thirty-three miles of mountain
         * two-lane is 27 minutes flat out and about an hour taking it easy. */
        ms: 1635000 + i * 44000,
        era: ['1950S', '1960S', '1970S', '1980S', '1990S', '2000S', '2010S',
              '2020S'][i % 8],
        stage: 'baker_stjoe'
      });
    }
    for (var d = 0; d < DES_RUNS.length; d++) {
      var r = DES_RUNS[d];
      if (r.rank >= SIZE) continue;
      out[r.rank] = {
        name: 'DES', score: r.score, ms: r.ms, era: r.era,
        stage: 'baker_stjoe'
      };
    }
    // keep the table honestly ordered by score
    out.sort(function (a, b) { return b.score - a.score; });
    return out;
  }

  function load() {
    if (rows) return rows;
    try {
      var raw = global.AidDesktop && global.AidDesktop.readScores
        ? global.AidDesktop.readScores() : null;
      if (!raw) raw = global.localStorage.getItem(KEY);
      rows = raw ? JSON.parse(raw) : seed();
      if (!Array.isArray(rows) || !rows.length) rows = seed();
    } catch (e) {
      rows = seed();
    }
    if (global.AidDesktop && global.AidDesktop.writeScores) save();
    return rows;
  }

  function save() {
    try { global.localStorage.setItem(KEY, JSON.stringify(rows)); }
    catch (e) { /* private browsing; the table just won't persist */ }
    if (global.AidDesktop && global.AidDesktop.writeScores) {
      global.AidDesktop.writeScores(JSON.stringify(rows));
    }
  }

  function table() { return load(); }

  function best() { var r = load(); return r.length ? r[0].score : 0; }

  /** Fastest elapsed time recorded on a stage, ms. 0 when never finished. */
  function bestTime(stageId) {
    var r = load(), b = 0;
    for (var i = 0; i < r.length; i++) {
      if (stageId && r[i].stage !== stageId) continue;
      if (!b || r[i].ms < b) b = r[i].ms;
    }
    return b;
  }

  /** Where a score would land, or -1 if it misses the table. */
  function placeFor(score) {
    var r = load();
    for (var i = 0; i < r.length; i++) if (score > r[i].score) return i;
    return r.length < SIZE ? r.length : -1;
  }

  /**
   * @param {number} place
   * @param {string} name
   * @param {number} score
   * @param {number} ms
   * @param {string} era
   * @param {string} stage
   * @param {object} [meta] optional — { horror: true } badge of honor for
   *   finishing a flood/storm path-block module. Omitted on ordinary wins.
   */
  function insert(place, name, score, ms, era, stage, meta) {
    var r = load();
    var row = {
      name: (name || 'AAA').slice(0, 3).toUpperCase(),
      score: score, ms: ms, era: era, stage: stage
    };
    if (meta && meta.horror) row.horror = true;
    r.splice(place, 0, row);
    if (r.length > SIZE) r.length = SIZE;
    save();
    return r;
  }

  /* THE ENTRY ALPHABET.
   *
   * Douglas asked for the whole character set and warned — correctly — about
   * the classic initials-entry bugs: the selector skipping characters, running
   * in a weird order, or one position going dead.
   *
   * Every one of those comes from the same root cause, and the old code here
   * had it: doing arithmetic on character codes,
   *
   *     String.fromCharCode(((c.charCodeAt(0) - 65 + 1) % 26) + 65)
   *
   * which silently assumes A-Z. Feed it a digit or a symbol and the modulo
   * lands outside the range, producing garbage that then cannot be cycled back
   * out — the position appears dead.
   *
   * The fix is to never touch character codes. The entry stores an INDEX into
   * this array, and cycling is `(i + step + N) % N`. That expression cannot
   * leave the range, cannot skip, and cannot wedge, whatever is in the array.
   * Order is deliberate: letters first because they are what people want,
   * then digits, then symbols, then space last so it is reachable but never
   * stumbled into.
   */
  var ALPHABET = ('ABCDEFGHIJKLMNOPQRSTUVWXYZ' +
                  '0123456789' +
                  '.-+*/=!?#&@$%:;,()<>[]' +
                  "'\"" +
                  ' ').split('');

  /** Cycle a position by `step`. Total safety is the point. */
  function cycle(index, step) {
    var n = ALPHABET.length;
    return ((index + step) % n + n) % n;
  }

  function charAt(index) { return ALPHABET[cycle(index, 0)]; }

  /** Back to the shipped table, DES and all. F8 in-game. */
  function reset() {
    rows = seed();
    save();
    return rows;
  }

  global.AidScores = {
    table: table, best: best, bestTime: bestTime,
    placeFor: placeFor, insert: insert, reset: reset, SIZE: SIZE,
    ALPHABET: ALPHABET, cycle: cycle, charAt: charAt,
    NAME_LEN: 3
  };
})(window);
