const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const icons = require('../scripts/icons');
const serve = require('../scripts/serve');
const extract = require('../scripts/extract/gametexts');
const { ROOT, tmpRoot, readJson } = require('./helpers');

test('icons: data-URIs für vorhandene Bilder, fehlende werden gemeldet', () => {
  const root = tmpRoot(['data', 'icons']);
  fs.rmSync(path.join(root, 'icons', 'voideye.jpg'));
  const units = readJson(root, 'data', 'units.json').units;
  const r = icons.collectIcons(root, units);
  assert.deepEqual(r.missing, ['void_eye']);
  assert.match(r.icons.crawler, /^data:image\/jpeg;base64,/);

  const logs = [];
  icons.main({ root, log: (...a) => logs.push(a.join(' ')) });
  assert.equal(Object.keys(readJson(root, 'data', 'icons.json')).length, units.length - 1);
  assert.equal(logs[0], `Bilder: ${units.length - 1} | ohne Bild: void_eye`);
  fs.cpSync(path.join(ROOT, 'icons', 'voideye.jpg'), path.join(root, 'icons', 'voideye.jpg'));
  icons.main({ root, log: (...a) => logs.push(a.join(' ')) });
  assert.match(logs[1], /ohne Bild: -$/);
});

test('serve liefert die Datei als HTML aus', async () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'mbk-')), 'x.html');
  fs.writeFileSync(file, '<p>hallo</p>');
  const logs = [];
  const server = serve.main({ argv: ['node', 'serve.js', file], port: 0, log: l => logs.push(l) });
  await new Promise(r => { server.on('listening', r); });
  const { port } = server.address();
  const body = await new Promise((resolve, reject) => {
    http.get(`http://127.0.0.1:${port}/`, res => {
      assert.equal(res.headers['content-type'], 'text/html; charset=utf-8');
      let s = '';
      res.on('data', c => { s += c; });
      res.on('end', () => resolve(s));
    }).on('error', reject);
  });
  assert.equal(body, '<p>hallo</p>');
  assert.match(logs[0], new RegExp(`127\\.0\\.0\\.1:${port}`));
  await new Promise(r => { server.close(r); });
});

// Baut einen Puffer im Format von resources.assets: Länge + UTF-8, auf 4 Byte ausgerichtet
function assets(entries) {
  const parts = [Buffer.alloc(4)];
  let size = 4;
  const push = b => { parts.push(b); size += b.length; };
  const pad = () => { if (size % 4) push(Buffer.alloc(4 - (size % 4))); };
  const int = n => { const b = Buffer.alloc(4); b.writeInt32LE(n); push(b); };
  const str = s => { const b = Buffer.from(s); int(b.length); push(b); pad(); };
  entries.forEach(({ key, values, count = values.length, rawLen }) => {
    if (rawLen !== undefined) { int(rawLen); push(Buffer.from(key)); pad(); return; }
    str(key);
    int(0);
    int(count);
    values.forEach(v => (typeof v === 'number' ? int(v) : str(v)));
  });
  return Buffer.concat(parts);
}
const eleven = p => extract.LANGS.map(l => `${p}-${l}`);

test('extract liest die gewünschten Spieltexte', () => {
  const buf = assets([
    { key: 'ConfigData/MechData/name_1', values: eleven('Crawler') },
    { key: 'ConfigData/MechData/name_1', values: eleven('Doppelt') },
    { key: 'ConfigData/TechnologyData/description_7', values: eleven('Text äöü') },
    { key: 'ConfigData/OtherData/name_1', values: eleven('egal') },
    { key: 'ConfigData/TagData/name_2', values: ['nur', 'zwei'] },
    { key: 'ConfigData/TagData/name_3', values: [...eleven('x').slice(0, 3), -1], count: 11 },
    { key: 'ConfigData/TagData/name_4', values: [5000], count: 11 },
    { key: 'ConfigData/x', values: [], rawLen: 3 },
    { key: 'ConfigData/' + 'y'.repeat(200), values: [], rawLen: 211 }
  ]);
  const r = extract.parse(buf);
  assert.deepEqual(r.langs, extract.LANGS);
  assert.deepEqual(Object.keys(r.texts), ['MechData/name_1', 'TechnologyData/description_7']);
  assert.equal(r.texts['MechData/name_1'].de, 'Crawler-de');
  assert.equal(r.texts['TechnologyData/description_7']['zh-TW'], 'Text äöü-zh-TW');
});

test('extract main schreibt die JSON-Datei', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mbk-'));
  const src = path.join(dir, 'resources.assets');
  const out = path.join(dir, 'out.json');
  fs.writeFileSync(src, assets([{ key: 'ConfigData/MechData/name_5', values: eleven('Fang') }]));
  const logs = [];
  extract.main({ argv: ['node', 'x', src, out], log: (...a) => logs.push(a.join(' ')) });
  assert.equal(JSON.parse(fs.readFileSync(out, 'utf8')).texts['MechData/name_5'].pl, 'Fang-pl');
  assert.match(logs[0], /^Texte: 1 \| Sprachen: en, zh-CN/);
});
