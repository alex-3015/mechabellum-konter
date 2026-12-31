// Rauchtest: die gebaute index.html startet mit ihren eingebetteten Skripten wie im Browser
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const { ROOT } = require('./helpers');

test('index.html läuft mit eingebetteten Skripten', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const dom = new JSDOM(html, {
    url: 'https://example.test/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(win) { win.localStorage.setItem('mbk.theme', 'light'); }
  });
  const doc = dom.window.document;
  assert.equal(doc.documentElement.getAttribute('data-mbk-theme'), 'light');
  assert.equal(doc.querySelectorAll('.tile').length, 34);
  assert.ok(doc.querySelector('#panel .p-head'));
  assert.match(doc.getElementById('patch').textContent, /\d/);
  dom.window.close();
});

test('Discord invitation is visible and localized in all languages', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const dom = new JSDOM(html, {
    url: 'https://example.test/', runScripts: 'dangerously', pretendToBeVisual: true
  });
  const doc = dom.window.document;
  const link = doc.querySelector('.controls .discord');
  assert.equal(link.href, 'https://discord.gg/mzyjXS5RWw');
  assert.equal(link.target, '_blank');
  assert.ok(link.relList.contains('noopener'));
  const strings = JSON.parse(doc.querySelector('#i18n-data').textContent).strings;
  const select = doc.querySelector('#langsel');
  for (const lang of Object.keys(strings)) {
    select.value = lang;
    select.dispatchEvent(new dom.window.Event('change'));
    assert.equal(link.textContent.trim(), strings[lang]['ui.discord.label']);
    assert.equal(link.title, strings[lang]['ui.discord.title']);
    assert.ok(link.title.length > 0);
  }
  dom.window.close();
});
