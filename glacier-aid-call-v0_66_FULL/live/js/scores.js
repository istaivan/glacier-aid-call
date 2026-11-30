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

  function seed() {
    var out = [];
    for (var i = 0; i < SIZE; i++) {
      out.push({
        name: SEED_NAMES[i % SEED_NAMES.length],
        score: Math.max(500, 42000 - i * 780),
        ms: 240000 + i * 5200,
        era: ['1950S', '1960S', '1970S', '1980S', '1990S', '2000S', '2010S',
              '2020S'][i % 8],
        stage: 'baker_stjoe'
      });
    }
    return out;
  }

  function load() {
    if (rows) return rows;
    try {
      var raw = global.localStorage.getItem(KEY);
      rows = raw ? JSON.parse(raw) : seed();
      if (!Array.isArray(rows) || !rows.length) rows = seed();
    } catch (e) {
      rows = seed();
    }
    return rows;
  }

  function save() {
    try { global.localStorage.setItem(KEY, JSON.stringify(rows)); }
    catch (e) { /* private browsing; the table just won't persist */ }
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

  function insert(place, name, score, ms, era, stage) {
    var r = load();
    r.splice(place, 0, {
      name: (name || 'AAA').slice(0, 3).toUpperCase(),
      score: score, ms: ms, era: era, stage: stage
    });
    if (r.length > SIZE) r.length = SIZE;
    save();
    return r;
  }

  global.AidScores = {
    table: table, best: best, bestTime: bestTime,
    placeFor: placeFor, insert: insert, SIZE: SIZE
  };
})(window);
