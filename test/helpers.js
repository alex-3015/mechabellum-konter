// Gemeinsame Helfer für die Tests: temporäre Projektkopien und eine Seite in jsdom.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { JSDOM } = require('jsdom');
const { build, assemble } = require('../scripts/build');
const boot = require('../src/boot');
const app = require('../src/app');
const list = require('../src/list');

const ROOT = path.join(__dirname, '..');

// Kopie der angegebenen Projektordner in ein neues temporäres Verzeichnis
function tmpRoot(dirs = ['data', 'i18n', 'src', 'icons', 'package.json']) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mbk-'));
  dirs.forEach(d => fs.cpSync(path.join(ROOT, d), path.join(dir, d), { recursive: true }));
  return dir;
}
const readJson = (root, ...p) => JSON.parse(fs.readFileSync(path.join(root, ...p), 'utf8'));
const writeJson = (root, obj, ...p) => fs.writeFileSync(path.join(root, ...p), JSON.stringify(obj, null, 1));
const editJson = (root, file, fn) => {
  const p = file.split('/');
  const obj = readJson(root, ...p);
  const res = fn(obj);
  writeJson(root, res === undefined ? obj : res, ...p);
};

// Seitendaten einmal aus dem echten Projekt bauen; Bilder durch kleine Platzhalter ersetzen (schneller)
let base = null;
function baseParts() {
  if (!base) {
    const r = build({ root: ROOT });
    const icons = Object.fromEntries(r.data.units.map(u => [u.id, 'data:image/jpeg;base64,AAAA']));
    delete icons.steel_ball; // eine Einheit ohne Bild: Kürzel statt Bild
    base = {
      template: fs.readFileSync(path.join(ROOT, 'src', 'template.html'), 'utf8'),
      data: r.data, strings: r.strings, languages: r.languages, icons,
      techs: readJson(ROOT, 'data', 'techs.page.json')
    };
  }
  return structuredClone(base);
}

function pageHtml(mutate) {
  const p = baseParts();
  if (mutate) mutate(p);
  return assemble(p.template, {
    boot: '', styles: '', app: '', head: '<meta name="description" content="">',
    data: p.data, icons: JSON.stringify(p.icons), techs: JSON.stringify(p.techs),
    i18n: { languages: p.languages, strings: p.strings }
  });
}

// Öffnet die Seite in jsdom und startet boot.js und app.js wie im Browser
function openPage({ mutate, languages = ['de-DE'], language, storage = {}, before, url = 'https://example.test/' } = {}) {
  const dom = new JSDOM(pageHtml(mutate), { url, pretendToBeVisual: true });
  const win = dom.window;
  Object.defineProperty(win.navigator, 'languages', { get: () => languages, configurable: true });
  if (language !== undefined) Object.defineProperty(win.navigator, 'language', { get: () => language, configurable: true });
  Object.entries(storage).forEach(([k, v]) => win.localStorage.setItem('mbk.' + k, v));
  win.HTMLElement.prototype.scrollIntoView = function scrollIntoView() { this.dataset.scrolled = '1'; };
  win.MBK_LIST = list;
  if (before) before(win);
  boot(win);
  app(win);
  const doc = win.document;
  const $ = s => doc.querySelector(s);
  const $$ = s => [...doc.querySelectorAll(s)];
  const click = el => el.dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
  const key = (el, k, opts = {}) => el.dispatchEvent(new win.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...opts }));
  const pointer = (el, type, pointerType = 'mouse') => {
    const e = new win.Event(type, { bubbles: type !== 'pointerleave' });
    Object.defineProperty(e, 'pointerType', { value: pointerType });
    el.dispatchEvent(e);
  };
  const tile = id => $(`.tile[data-id="${id}"]`);
  const select = id => click(tile(id));
  const store = k => win.localStorage.getItem('mbk.' + k);
  return { win, doc, $, $$, click, key, pointer, tile, select, store };
}

const wait = ms => new Promise(r => { setTimeout(r, ms); });

module.exports = { ROOT, tmpRoot, readJson, writeJson, editJson, baseParts, pageHtml, openPage, wait };
