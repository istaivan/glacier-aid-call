'use strict';
const fs = require('node:fs');
const path = require('node:path');

function validScores(raw) {
  if (typeof raw !== 'string' || raw.length > 65536) return false;
  try {
    const rows = JSON.parse(raw);
    return Array.isArray(rows) && rows.length > 0 && rows.length <= 50 &&
      rows.every(r => r && typeof r.name === 'string' && r.name.length <= 16 &&
        Number.isFinite(r.score) && r.score >= 0 && Number.isFinite(r.ms) && r.ms >= 0 &&
        typeof r.era === 'string' && r.era.length <= 32 &&
        typeof r.stage === 'string' && r.stage.length <= 96);
  } catch { return false; }
}

function scoreStore(directory) {
  const file = path.join(directory, 'scores.json');
  return {
    read() {
      for (const name of [file, file + '.bak']) {
        try { const raw = fs.readFileSync(name, 'utf8'); if (validScores(raw)) return raw; }
        catch { /* First boot or interrupted previous save: try the backup. */ }
      }
      return null;
    },
    write(raw) {
      if (!validScores(raw)) return false;
      const temporary = file + '.tmp';
      try {
        fs.mkdirSync(directory, {recursive: true});
        if (fs.existsSync(file) && validScores(fs.readFileSync(file, 'utf8'))) {
          fs.copyFileSync(file, file + '.bak');
        }
        const fd = fs.openSync(temporary, 'w');
        try { fs.writeFileSync(fd, raw, 'utf8'); fs.fsyncSync(fd); }
        finally { fs.closeSync(fd); }
        fs.renameSync(temporary, file);
        return true;
      } catch { return false; }
    }
  };
}

function assetPath(root, address) {
  const url = new URL(address);
  if (url.protocol !== 'gac:' || url.host !== 'game' || url.username || url.password) return null;
  const name = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
  if (name.includes('\\') || name.includes('\0') || name.includes(':')) return null;
  const file = path.resolve(root, '.' + name);
  const relative = path.relative(root, file);
  if (!relative || relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) return null;
  return file;
}

module.exports = {validScores, scoreStore, assetPath};
