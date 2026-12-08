const { test } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const boot = require('../src/boot');

const run = (storage, broken) => {
  const win = new JSDOM('<!doctype html><p>', { url: 'https://example.test/' }).window;
  Object.entries(storage).forEach(([k, v]) => win.localStorage.setItem('mbk.' + k, v));
  if (broken) Object.defineProperty(win, 'localStorage', { get() { throw new Error('gesperrt'); } });
  boot(win);
  const r = win.document.documentElement;
  return ['theme', 'size', 'cb', 'sidebar'].map(k => r.getAttribute('data-mbk-' + k)).join(' ');
};

test('Standardwerte ohne Speicher', () => {
  assert.equal(run({}), 'dark normal 0 on');
});

test('gespeicherte Werte werden übernommen', () => {
  assert.equal(run({ theme: 'light', size: 'large', cb: '2', sidebar: 'off' }), 'light large 2 off');
  assert.equal(run({ cb: '1' }), 'dark normal 1 on');
});

test('ungültige Werte fallen auf den Standard zurück', () => {
  assert.equal(run({ theme: 'pink', size: 'xl', cb: '7', sidebar: 'maybe' }), 'dark normal 0 on');
});

test('gesperrter Speicher: Standardwerte', () => {
  assert.equal(run({ theme: 'light' }, true), 'dark normal 0 on');
});
