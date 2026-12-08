const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { techPage, targetsOf, breaker, report, main } = require('../scripts/gentechs');
const { ROOT, tmpRoot, readJson } = require('./helpers');

const units = readJson(ROOT, 'data', 'units.json').units;
const game = readJson(ROOT, 'data', 'gametexts.json').texts;
const cfg = require('../data/techs.config.js');

test('echtes Projekt: erzeugte Tech-Daten entsprechen data/techs.page.json', () => {
  assert.deepEqual(techPage(cfg, game, units), readJson(ROOT, 'data', 'techs.page.json'));
});

test('techPage wirft bei unbekannten Techs, Einheiten und Paaren', () => {
  const ok = cfg[0];
  assert.throws(() => techPage([{ ...ok, num: '0' }], game, units), /Tech nicht in den Spieltexten/);
  assert.throws(() => techPage([{ ...ok, unit: 'gibtsnicht' }], game, units), /Einheit unbekannt/);
  assert.throws(() => techPage([{ ...ok, add: [{ a: 'crawler', b: 'gibtsnicht' }] }], game, units), /Paar unbekannt/);
  assert.throws(() => techPage([{ ...ok, add: undefined, weaken: [{ a: 'gibtsnicht', b: 'crawler' }] }], game, units), /Paar unbekannt/);
});

test('targetsOf erkennt Boden, Luft und beides', () => {
  assert.equal(targetsOf({ targets: 'both' }), 'both');
  assert.equal(targetsOf({ targets: 'air' }), 'air');
  assert.equal(targetsOf({ targets: 'ground' }), 'ground');
});

test('breaker: Zieltypen, Fliegen und noAir', () => {
  const g = { id: 'g', targets: 'ground', class: 'small' };
  const air = { id: 'air', targets: 'both', class: 'air' };
  const airOnly = { id: 'ao', targets: 'air', class: 'small' };
  const flyTag = { id: 'ft', targets: 'both', class: 'large', tags: ['flying'] };
  const none = new Set();
  assert.equal(breaker([], g, air, false, none), 'base');
  assert.equal(breaker([], airOnly, g, false, none), 'base');
  assert.equal(breaker([], air, g, true, none), null);
  assert.equal(breaker([], g, g, true, none), 'base');
  assert.equal(breaker([], flyTag, air, true, none), 'base');
  assert.equal(breaker([], flyTag, g, true, none), null);
  const tech = { key: 'aa', unit: 'g', set: { hitsAir: true } };
  assert.equal(breaker([tech], g, air, false, new Set(['aa'])), null);
  const ground = { key: 'down', unit: 'air', set: { flies: false, hitsAir: false } };
  assert.equal(breaker([ground], air, flyTag, false, new Set(['down'])), ground);
});

test('report listet unstimmige Grund-Konter und Tech-Wirkungen', () => {
  const lines = report(readJson(ROOT, 'data', 'techs.page.json'), units);
  assert.match(lines[0], /^Unstimmige Grund-Konter \(ohne Tech\): /);
  assert.ok(lines.some(l => /^arclight_aa .* neu: arclight>wasp/.test(l)));
  assert.ok(lines.some(l => /^raiden_chain .* geschwächt: fang>raiden, wasp>raiden/.test(l)));
  const tiny = [{ id: 'a', targets: 'ground', class: 'small', strong: [{ id: 'b' }], weak: [] }, { id: 'b', targets: 'ground', class: 'small', strong: [], weak: [] }];
  assert.deepEqual(report([], tiny), ['Unstimmige Grund-Konter (ohne Tech): keine']);
});

test('main schreibt techs.page.json und den Bericht', () => {
  const root = tmpRoot(['data']);
  fs.rmSync(path.join(root, 'data', 'techs.page.json'));
  const logs = [];
  main({ root, log: l => logs.push(l) });
  assert.deepEqual(readJson(root, 'data', 'techs.page.json'), readJson(ROOT, 'data', 'techs.page.json'));
  assert.equal(logs.length, cfg.length + 1);
});
