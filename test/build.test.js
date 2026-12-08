const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { assemble, enrich, build, main } = require('../scripts/build');
const { ROOT, tmpRoot, editJson, readJson } = require('./helpers');

test('echtes Projekt: Seite entspricht der committeten index.html', () => {
  const r = build();
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.problems, []);
  assert.equal(r.html, fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'));
  assert.doesNotMatch(r.html, /\/\*__[A-Z_]+__\*\//);
  assert.equal(Object.keys(r.strings).length, 11);
});

test('assemble setzt alles ein, maskiert "<" und lässt "$" in Ruhe', () => {
  const tpl = '/*__BOOT__*/|/*__STYLES__*/|/*__APP__*/|/*__UNIT_DATA__*/|/*__ICON_DATA__*/|/*__TECH_DATA__*/|/*__I18N_DATA__*/';
  const out = assemble(tpl, {
    boot: 'b$&', styles: 's', app: 'a', data: { x: '</script>' }, icons: '{"i":"<"}', techs: '[]', i18n: { l: 1 }
  });
  assert.equal(out, 'b$&|s|a|{"x":"\\u003c/script>"}|{"i":"\\u003c"}|[]|{"l":1}');
});

test('enrich meldet Datenfehler und ergänzt Namen', () => {
  const game = {
    'MechData/name_1': { en: 'Alpha', de: 'Alfa' },
    'MechData/name_2': { en: 'Beta', de: 'Beta' },
    'TechnologyData/name_9': { en: 'T', de: 'T' }
  };
  const data = {
    units: [
      { id: 'a', name: 'Alpha', stage: 1, strong: [{ id: 'b' }, { id: 'zz' }, { id: 'a' }], weak: [{ id: 'b' }] },
      { id: 'b', name: 'Beta', strong: [], weak: [] },
      { id: 'c', name: 'Gamma', stage: 2 }
    ]
  };
  const problems = enrich(data, game, { tech: 'TechnologyData/name_9' });
  assert.deepEqual(problems, [
    'a.strong -> zz (unbekannt)',
    'a.strong -> sich selbst',
    'a: b in strong UND weak',
    'b: keine Ingame-Stufe (stage)',
    'c: Name "Gamma" nicht in den Spieltexten'
  ]);
  assert.equal(data.units[0].names.de, 'Alfa');
  assert.deepEqual(data.techNames.tech, { en: 'T', de: 'T' });
});

test('build bricht bei Sprachfehlern und Datenfehlern ab', () => {
  const root = tmpRoot(['data', 'i18n', 'src', 'package.json']);
  editJson(root, 'i18n/en.json', j => { delete j['ui.brand']; });
  const r = build({ root });
  assert.equal(r.html, null);
  assert.ok(r.errors.length > 0);

  const root2 = tmpRoot(['data', 'i18n', 'src', 'package.json']);
  editJson(root2, 'data/units.json', d => { delete d.units[0].stage; });
  const r2 = build({ root: root2 });
  assert.equal(r2.html, null);
  assert.deepEqual(r2.problems, ['crawler: keine Ingame-Stufe (stage)']);
});

test('main schreibt index.html oder meldet Fehler', () => {
  const root = tmpRoot(['data', 'i18n', 'src', 'package.json']);
  const logs = [];
  let code;
  main({ env: {}, root, log: (...a) => logs.push(a.join(' ')), exit: c => { code = c; } });
  assert.equal(code, 0);
  assert.equal(fs.readFileSync(path.join(root, 'index.html'), 'utf8'), fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'));
  assert.match(logs.at(-1), /geschrieben: index\.html/);

  // fehlende Sprache: streng ein Fehler, mit ALLOW_MISSING eine Warnung und trotzdem gebaut
  fs.rmSync(path.join(root, 'i18n', 'pl.json'));
  const logs2 = [];
  main({ env: {}, root, log: (...a) => logs2.push(a.join(' ')), exit: c => { code = c; } });
  assert.equal(code, 1);
  assert.ok(logs2.some(l => /Build abgebrochen: 1 Fehler/.test(l)));
  const logs3 = [];
  main({ env: { ALLOW_MISSING: '1' }, root, log: (...a) => logs3.push(a.join(' ')), exit: c => { code = c; } });
  assert.equal(code, 0);
  assert.ok(logs3.some(l => /^Warnung: pl\.json fehlt/.test(l)));

  // Datenfehler
  editJson(root, 'data/units.json', d => { delete d.units[1].stage; });
  const logs4 = [];
  main({ env: { ALLOW_MISSING: '1' }, root, log: (...a) => logs4.push(a.join(' ')), exit: c => { code = c; } });
  assert.equal(code, 1);
  assert.ok(logs4.includes('FEHLER: fang: keine Ingame-Stufe (stage)'));
  assert.ok(readJson(root, 'data', 'units.json'));
});
