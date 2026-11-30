'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {assetPath, scoreStore, validScores} = require('../desktop/storage.cjs');
const root = path.resolve(__dirname, '..', 'live');
assert.equal(assetPath(root, 'gac://game/'), path.join(root, 'index.html'));
assert.equal(assetPath(root, 'gac://game/data/track_baker_stjoe.json?x=1'), path.join(root, 'data', 'track_baker_stjoe.json'));
for (const url of ['file:///C:/Users/x', 'gac://other/index.html',
  'gac://game/%2e%2e%2fprivate.txt', 'gac://game/%5cprivate.txt',
  'gac://user:pass@game/index.html', 'gac://game/C:%5cprivate.txt']) assert.equal(assetPath(root, url), null, url);
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'gac-save-test-'));
const raw = JSON.stringify([{name:'DES',score:41210,ms:1680000,era:'1970S',stage:'baker_stjoe'}]);
const next = JSON.stringify([{name:'DPS',score:42000,ms:1670000,era:'1980S',stage:'baker_stjoe'}]);
assert.equal(validScores(raw), true);
for (const invalid of ['null','[]','{}','not json',JSON.stringify([{name:'X',score:1}])]) assert.equal(validScores(invalid), false);
assert.equal(scoreStore(directory).read(), null);
assert.equal(scoreStore(directory).write(raw), true);
assert.equal(scoreStore(directory).read(), raw);
assert.equal(scoreStore(directory).write(next), true);
assert.equal(scoreStore(directory).read(), next);
assert.equal(scoreStore(directory).write('invalid'), false);
assert.equal(scoreStore(directory).read(), next);
fs.writeFileSync(path.join(directory, 'scores.json'), 'interrupted write');
assert.equal(scoreStore(directory).read(), raw, 'recover the previous valid table');
console.log('PASS desktop asset boundary, validation, persistence, atomic replacement, backup recovery');
