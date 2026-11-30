'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const asar = require('@electron/asar');
const root = path.resolve(__dirname, '..');
const unpacked = path.resolve(process.argv[2] || '');
const archive = path.join(unpacked, 'resources', 'app.asar');
if (!fs.existsSync(archive)) throw new Error('Expected a built unpacked directory with resources/app.asar');
const sha = data => crypto.createHash('sha256').update(data).digest('hex');
const records = [];
function walk(directory, relative, ancestors = new Set()) {
  const real = fs.realpathSync(directory);
  if (ancestors.has(real)) throw new Error('Asset directory loop: ' + directory);
  const branch = new Set(ancestors); branch.add(real);
  for (const entry of fs.readdirSync(directory, {withFileTypes: true})) {
    const name = relative + '/' + entry.name;
    const full = path.join(directory, entry.name);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) walk(full, name, branch);
    else if (stat.isFile()) {
      const source = fs.readFileSync(full), packaged = asar.extractFile(archive, path.normalize(name));
      const digest = sha(source);
      if (digest !== sha(packaged)) throw new Error('Packaged file differs from source: ' + name);
      records.push({file: name, bytes: source.length, sha256: digest});
    }
  }
}
for (const directory of ['live', 'desktop']) walk(path.join(root, directory), directory);
const sourcePackage = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const packedPackage = JSON.parse(asar.extractFile(archive, 'package.json').toString('utf8'));
if (sourcePackage.version !== packedPackage.version) throw new Error('Packaged app version differs');
const report = {version: sourcePackage.version, files: records.length,
  appAsarSha256: sha(fs.readFileSync(archive)), records};
fs.writeFileSync(path.join(root, 'docs', 'diagnostics', 'desktop-payload-v' + sourcePackage.version.replaceAll('.', '_') + '.json'), JSON.stringify(report, null, 2) + '\n');
console.log('PASS: all ' + records.length + ' runtime/desktop files match the packaged payload; version ' + sourcePackage.version);
