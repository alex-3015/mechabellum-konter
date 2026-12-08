const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { pairsOf, counterList } = require('../src/list');
const seo = require('../scripts/seo');
const { build, main } = require('../scripts/build');
const { ROOT, tmpRoot, editJson, openPage } = require('./helpers');

const real = build();
const SITE = 'https://alex-3015.github.io/mechabellum-konter/';
const enTr = () => seo.translator({ strings: real.strings, source: 'de', lang: 'en', data: real.data });

test('pairsOf: beide Richtungen, keine Doppelten, unbekannte IDs übergangen', () => {
  const units = [
    { id: 'a', strong: [{ id: 'b' }, { id: 'x' }], weak: [{ id: 'c', noAir: true }] },
    { id: 'b', strong: [], weak: [{ id: 'a' }] },
    { id: 'c', strong: [{ id: 'a' }] },
    { id: 'd', weak: [{ id: 'a' }] }
  ];
  assert.deepEqual(pairsOf(units, units[0]), [
    { dir: 'good', id: 'c', whyKey: 'why.w.a.c', noAir: true },
    { dir: 'bad', id: 'b', whyKey: 'why.s.a.b', noAir: false },
    { dir: 'bad', id: 'd', whyKey: 'why.w.d.a', noAir: false }
  ]);
  assert.deepEqual(pairsOf(units, { id: 'z' }), []);
});

test('counterList: alphabetisch, mit und ohne Begründung, leere Abschnitte fehlen', () => {
  const units = [{ id: 'b', name: 'Beta', strong: [{ id: 'a' }], weak: [] }, { id: 'a', name: 'Alpha', strong: [], weak: [] }];
  const html = counterList(units, {
    lang: 'en', nm: u => u.name, esc: s => s,
    t: (k, v) => (v ? k + ':' + v.name : 'R<' + k), has: k => k === 'why.s.b.a'
  });
  assert.equal(html,
    '<section class="cl-unit" id="counter-a"><h3>Alpha</h3><p>ui.sec.good:Alpha</p><ul><li><b>Beta</b>: R<why.s.b.a</li></ul></section>'
    + '<section class="cl-unit" id="counter-b"><h3>Beta</h3><p>ui.sec.bad:Beta</p><ul><li><b>Alpha</b>: R<why.s.b.a</li></ul></section>');
  const noReason = counterList(units, { lang: 'en', nm: u => u.name, esc: s => s, t: k => k, has: () => false });
  assert.match(noReason, /<li><b>Beta<\/b><\/li>/);
});

test('translator: Sprache, Quellsprache, Schlüssel und Platzhalter', () => {
  const data = { units: [{ id: 'u', name: 'Unit', names: { en: 'Unit', de: 'Einheit' } }, { id: 'v', name: 'Vee' }], techNames: { tt: { en: 'Tech' } } };
  const strings = { de: { a: 'A {u:u} {t:tt} {t:xx} {u:zz} {n} {m}', b: 'B' }, fr: { b: 'Bfr' } };
  const tr = seo.translator({ strings, source: 'de', lang: 'fr', data });
  assert.equal(tr.t('a', { n: 1 }), 'A Unit Tech xx {u:zz} 1 {m}');
  assert.equal(tr.t('b'), 'Bfr');
  assert.equal(tr.t('fehlt'), 'fehlt');
  assert.equal(tr.nm(data.units[1]), 'Vee');
  assert.equal(tr.has('a'), true);
  assert.equal(tr.has('fehlt'), false);
  const noTechs = seo.translator({ strings: {}, source: 'de', lang: 'en', data: { units: [] } });
  assert.equal(noTechs.t('{t:x}'), 'x');
  assert.equal(noTechs.has('x'), false);
});

test('setAttr und prefill füllen Texte und Attribute der Vorlage', () => {
  assert.equal(seo.setAttr('<a title="x">', 'title', 'y"z'), '<a title="y&quot;z">');
  assert.equal(seo.setAttr('<a>', 'title', 'y'), '<a title="y">');
  const html = '<p data-i18n="k1">alt</p><input data-i18n-ph="k2" placeholder=""><b data-i18n-title="k3" data-i18n-aria="k4">x</b>';
  assert.equal(seo.prefill(html, k => k.toUpperCase() + '&'),
    '<p data-i18n="k1">K1&amp;</p><input data-i18n-ph="k2" placeholder="K2&amp;"><b data-i18n-title="k3" data-i18n-aria="k4" title="K3&amp;" aria-label="K4&amp;">x</b>');
});

test('Seitenkopf: Titel, Beschreibung, Vorschau-Tags, Sprachfassungen, strukturierte Daten', () => {
  const head = seo.headTags({ site: SITE, data: real.data, languages: real.languages, tr: enTr() });
  const html = real.html;
  assert.ok(html.startsWith('<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">'));
  assert.ok(html.includes(head));
  assert.match(head, /<title>Mechabellum Counters – [^<]+<\/title>/);
  assert.match(head, /<meta name="description" content="[^"]*All 34 units[^"]*patch 2\.\d/);
  for (const p of ['og:title', 'og:description', 'og:url', 'og:image', 'og:image:width', 'og:image:alt', 'og:locale']) assert.match(head, new RegExp(`property="${p}"`));
  assert.match(head, new RegExp(`og:image" content="${SITE}docs/og-image\\.png"`));
  assert.match(head, /name="twitter:card" content="summary_large_image"/);
  assert.equal((head.match(/hreflang=/g) || []).length, 12);
  assert.equal((head.match(/og:locale:alternate/g) || []).length, 10);
  const ld = JSON.parse(head.match(/<script type="application\/ld\+json">(.*)<\/script>/)[1]);
  assert.equal(ld['@type'], 'WebApplication');
  assert.equal(ld.author.url, 'https://www.byalexity.com/');
  assert.equal(ld.inLanguage.length, 11);
  assert.ok(fs.existsSync(path.join(ROOT, 'docs', 'og-image.png')));
  assert.ok(fs.existsSync(path.join(ROOT, 'docs', 'favicon-48.png')));
  // ohne Patch-Angabe
  const noPatch = seo.headTags({ site: SITE, data: { ...real.data, patch: undefined }, languages: real.languages, tr: enTr() });
  assert.match(noPatch, /patch \?/);
});

test('statisches HTML ist englisch vorbefüllt und enthält die Konter-Liste', () => {
  assert.match(real.html, /<summary data-i18n="ui\.list\.summary">All counters as a list/);
  assert.match(real.html, /<section class="cl-unit" id="counter-raiden"><h3>Raiden<\/h3>/);
  assert.match(real.html, /aria-label="byAlexity"><svg viewBox="-13 -770 1776 1030"/);
  assert.doesNotMatch(real.html, /\/\*__[A-Z_]+__\*\//);
});

test('Seite rendert dieselbe Liste wie der Build (Englisch) und übersetzt sie', () => {
  const staticList = real.html.match(/<div class="info-body counter-list" id="counter-list">(.*?)<\/div>\s*<\/details>/s)[1];
  const p = openPage({ languages: ['en'] });
  assert.equal(p.$('#counter-list').innerHTML, staticList);
  const de = openPage();
  assert.match(de.$('#counter-list').innerHTML, /<h3>Kriecher<\/h3>/);
});

test('llms.txt und sitemap.xml', () => {
  assert.match(real.llms, /^# Mechabellum Counters/);
  assert.match(real.llms, /\n### Raiden\n/);
  assert.match(real.llms, /- Made by byAlexity: https:\/\/www\.byalexity\.com\//);
  assert.match(real.llms, /\?lang=zh-TW/);
  assert.equal((real.sitemap.match(/<url>/g) || []).length, 12);
  assert.equal((real.sitemap.match(/<xhtml:link /g) || []).length, 12 * 12);
  assert.match(real.sitemap, /<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/);
  const noReason = seo.translator({ strings: { de: {} }, source: 'de', lang: 'de', data: real.data });
  const bare = seo.llmsTxt({ site: SITE, data: { ...real.data, patch: undefined }, languages: real.languages, tr: noReason });
  assert.ok(bare.includes('\n- Kriecher\n'));
  assert.match(bare, /- Patch: undefined/);
});

test('main schreibt index.html, llms.txt und sitemap.xml; ohne homepage bleibt die Adresse leer', () => {
  const root = tmpRoot(['data', 'i18n', 'src', 'package.json']);
  main({ env: {}, root, log: () => {}, exit: () => {} });
  ['index.html', 'llms.txt', 'sitemap.xml'].forEach(f => assert.equal(
    fs.readFileSync(path.join(root, f), 'utf8'), fs.readFileSync(path.join(ROOT, f), 'utf8'), f));
  editJson(root, 'package.json', p => { delete p.homepage; });
  const r = build({ root });
  assert.equal(r.data.site, '');
  assert.match(r.html, /og:url" content=""/);
});

test('ohne englische Texte wird statisch in der Quellsprache gebaut', () => {
  const root = tmpRoot(['data', 'i18n', 'src', 'package.json']);
  fs.rmSync(path.join(root, 'i18n', 'en.json'));
  const r = build({ root, allowMissing: true });
  assert.match(r.html, /<title>Mechabellum Konter/);
  assert.match(r.html, /og:locale" content="de_DE"/);
});
