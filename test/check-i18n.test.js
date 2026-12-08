const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { check, main, unitNamesByEnglish, placeholders } = require('../scripts/check-i18n');
const { tmpRoot, editJson, readJson } = require('./helpers');

const some = (list, re) => list.some(e => re.test(e));

test('echtes Projekt: alle Sprachen vollständig', () => {
  const r = check();
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.warnings, []);
  assert.equal(r.source, 'de');
  assert.equal(r.languages.length, 11);
});

test('unitNamesByEnglish nimmt nur Einheiten-IDs und den ersten Treffer', () => {
  const map = unitNamesByEnglish({
    'MechData/name_1': { en: 'A', de: 'A1' },
    'MechData/name_2': { en: 'A', de: 'A2' },
    'MechData/name_51': { en: 'B' },
    'MechData/name_2001': { en: 'C' },
    'MechData/name_2002': { en: 'D' },
    'MechData/description_3': { en: 'E' }
  });
  assert.deepEqual(Object.keys(map).sort(), ['A', 'C', 'D']);
  assert.equal(map.A.de, 'A1');
});

test('placeholders sortiert die Platzhalter', () => {
  assert.equal(placeholders('{b} x {u:a} {a}'), '{a}|{b}|{u:a}');
  assert.equal(placeholders('ohne'), '');
});

test('Fehler in Sprachdateien werden gemeldet', () => {
  const root = tmpRoot(['data', 'i18n']);
  editJson(root, 'i18n/en.json', j => {
    delete j['ui.brand'];
    j['ui.extra'] = 'x';
    j['ui.search.aria'] = '  ';
    j['ui.patchLine'] = 'ohne Platzhalter';
    j['ui.empty.title'] = '{u:gibtsnicht} {t:gibtsnicht}';
  });
  editJson(root, 'i18n/fr.json', j => { j['ui.empty.title'] = 'Crawler'; });
  fs.writeFileSync(path.join(root, 'i18n', 'pl.json'), '{ kaputt');
  fs.rmSync(path.join(root, 'i18n', 'ko.json'));
  const r = check({ root });
  assert.ok(some(r.errors, /en\.json: Text fehlt: ui\.brand/));
  assert.ok(some(r.errors, /en\.json: Schlüssel gibt es in de\.json nicht: ui\.extra/));
  assert.ok(some(r.errors, /en\.json: leerer Text: ui\.search\.aria/));
  assert.ok(some(r.errors, /en\.json: Platzhalter weichen ab bei ui\.patchLine/));
  assert.ok(some(r.errors, /unbekannte Einheit \{u:gibtsnicht\}/));
  assert.ok(some(r.errors, /unbekannte Tech \{t:gibtsnicht\}/));
  assert.ok(some(r.errors, /pl\.json: kein gültiges JSON/));
  assert.ok(some(r.errors, /ko\.json fehlt/));
  assert.ok(some(r.warnings, /fr\.json: englischer Einheitenname "Crawler"/));

  const lax = check({ root, allowMissing: true });
  assert.ok(some(lax.warnings, /ko\.json fehlt/));
  assert.ok(!some(lax.errors, /ko\.json fehlt/));
});

test('Quellsprache: fehlende, verwaiste und falsche Hinweis-Texte', () => {
  const root = tmpRoot(['data', 'i18n']);
  editJson(root, 'i18n/de.json', j => {
    delete j['why.s.crawler.marksman'];
    j['why.s.crawler.gibtsnicht'] = 'x';
    j['note.gibtsnicht'] = 'x';
  });
  const r = check({ root });
  assert.ok(some(r.errors, /de\.json: Text fehlt für why\.s\.crawler\.marksman/));
  assert.ok(some(r.errors, /verwaister Text why\.s\.crawler\.gibtsnicht/));
  assert.ok(some(r.errors, /Hinweis für unbekannte Einheit note\.gibtsnicht/));
});

test('ohne Quellsprache gibt es einen Fehler', () => {
  const root = tmpRoot(['data', 'i18n']);
  editJson(root, 'i18n/languages.json', l => l.map(x => { const r = { ...x }; delete r.source; return r; }));
  const r = check({ root });
  assert.ok(some(r.errors, /keine Quellsprache/));
});

test('Tech-Konfiguration verlangt Texte für Wirkung, neue und geschwächte Konter', () => {
  const root = tmpRoot(['data', 'i18n']);
  const cfg = require(path.join(root, 'data', 'techs.config.js'));
  cfg.push({ key: 'probe', unit: 'crawler', table: 'X', num: '1', level: 'tendenz', add: [{ a: 'crawler', b: 'fang' }], weaken: [{ a: 'fang', b: 'crawler' }] });
  fs.writeFileSync(path.join(root, 'data', 'techs.config.js'), 'module.exports = ' + JSON.stringify(cfg));
  const r = check({ root });
  ['tech.probe.effect', 'tech.probe.add.crawler.fang', 'tech.probe.weaken.fang.crawler']
    .forEach(k => assert.ok(some(r.errors, new RegExp('Text fehlt für ' + k.replace(/\./g, '\\.')))));
  assert.ok(readJson(root, 'i18n', 'de.json'));
});

test('main meldet Ergebnis und Exit-Code', () => {
  const logs = [];
  let code;
  main({ env: {}, log: (...a) => logs.push(a.join(' ')), exit: c => { code = c; } });
  assert.equal(code, 0);
  assert.match(logs.at(-1), /Sprachen ok/);

  const root = tmpRoot(['data', 'i18n']);
  fs.rmSync(path.join(root, 'i18n', 'ja.json'));
  editJson(root, 'i18n/fr.json', j => { j['ui.empty.title'] = 'Crawler'; });
  const logs2 = [];
  main({ env: {}, root, log: (...a) => logs2.push(a.join(' ')), exit: c => { code = c; } });
  assert.equal(code, 1);
  assert.ok(some(logs2, /^FEHLER: ja\.json fehlt/));
  assert.ok(some(logs2, /^Warnung: fr\.json/));
  assert.match(logs2.at(-1), /1 Fehler, 1 Warnungen/);

  main({ env: { ALLOW_MISSING: '1' }, root, log: () => {}, exit: c => { code = c; } });
  assert.equal(code, 0);
});
