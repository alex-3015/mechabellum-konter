// Grenzfälle und Fehlerpfade quer durch das Projekt (die normalen Abläufe testen die anderen Dateien)
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const serve = require('../scripts/serve');
const extract = require('../scripts/extract/gametexts');
const { report } = require('../scripts/gentechs');
const { check } = require('../scripts/check-i18n');
const seo = require('../scripts/seo');
const { tmpRoot, editJson, openPage } = require('./helpers');

const get = url => new Promise((resolve, reject) => {
  http.get(url, res => {
    let body = '';
    res.on('data', c => { body += c; });
    res.on('end', () => resolve({ status: res.statusCode, type: res.headers['content-type'], body }));
  }).on('error', reject);
});

describe('Vorschau-Server', () => {
  test('fehlende Datei: 404 statt hängender Anfrage, Server läuft weiter', async () => {
    const server = serve.main({ argv: ['node', 'serve.js', '/gibt/es/nicht.html'], port: 0, log: () => {} });
    await new Promise(r => { server.on('listening', r); });
    const url = `http://127.0.0.1:${server.address().port}/`;
    const first = await get(url);
    assert.equal(first.status, 404);
    assert.equal(first.type, 'text/plain; charset=utf-8');
    assert.match(first.body, /Datei nicht gefunden: \/gibt\/es\/nicht\.html/);
    assert.equal((await get(url)).status, 404);
    await new Promise(r => { server.close(r); });
  });

  test('ohne Dateiangabe: Hinweis zum Aufruf, kein Server', () => {
    const logs = [];
    assert.equal(serve.main({ argv: ['node', 'serve.js'], log: l => logs.push(l) }), null);
    assert.match(logs[0], /^Aufruf: node scripts\/serve\.js/);
  });
});

describe('Spieltexte auslesen', () => {
  const int = n => { const b = Buffer.alloc(4); b.writeInt32LE(n); return b; };
  const key = s => { const b = Buffer.from(s); const pad = Buffer.alloc((4 - (b.length % 4)) % 4); return Buffer.concat([int(b.length), b, pad]); };
  const str = s => key(s);
  const K = 'ConfigData/MechData/name_1';

  test('leerer Puffer und Puffer ohne Schlüssel', () => {
    assert.deepEqual(extract.parse(Buffer.alloc(0)).texts, {});
    assert.deepEqual(extract.parse(Buffer.from('nur Text ohne Einträge')).texts, {});
  });

  test('Schlüssel ganz am Dateianfang wird ohne Absturz übergangen', () => {
    assert.deepEqual(extract.parse(Buffer.from(K)).texts, {});
  });

  test('Datei endet direkt nach dem Schlüssel', () => {
    assert.deepEqual(extract.parse(Buffer.concat([Buffer.alloc(4), key(K)])).texts, {});
  });

  test('Datei endet mitten in den Texten oder eine Länge reicht über das Ende', () => {
    const head = Buffer.concat([Buffer.alloc(4), key(K), int(0), int(11)]);
    assert.deepEqual(extract.parse(Buffer.concat([head, str('a'), str('b')])).texts, {});
    assert.deepEqual(extract.parse(Buffer.concat([head, str('a'), int(3000), Buffer.from('kurz')])).texts, {});
  });

  test('leere Texte sind erlaubt', () => {
    const vals = extract.LANGS.map(() => str(''));
    const r = extract.parse(Buffer.concat([Buffer.alloc(4), key(K), int(0), int(11), ...vals]));
    assert.equal(r.texts['MechData/name_1'].de, '');
  });
});

describe('Tech-Bericht', () => {
  test('unstimmige Grund-Konter werden aufgezählt', () => {
    const units = [
      { id: 'g', targets: 'ground', class: 'small', strong: [{ id: 'f' }], weak: [] },
      { id: 'f', targets: 'both', class: 'air', strong: [], weak: [] }
    ];
    assert.deepEqual(report([], units), ['Unstimmige Grund-Konter (ohne Tech): g > f']);
  });
});

describe('Sprachprüfung', () => {
  test('Einheit ohne Tags: kein Absturz, nur deren Tag-Texte werden verwaist', () => {
    const root = tmpRoot(['data', 'i18n']);
    editJson(root, 'data/units.json', d => { delete d.units.find(u => u.id === 'crawler').tags; });
    const r = check({ root });
    assert.ok(r.errors.every(e => /verwaister Text tag\./.test(e)), r.errors.join('\n'));
  });

  test('leere Sprachliste: keine Quellsprache, keine Sprachdateien geprüft', () => {
    const root = tmpRoot(['data', 'i18n']);
    fs.writeFileSync(path.join(root, 'i18n', 'languages.json'), '[]');
    const r = check({ root });
    assert.ok(r.errors.some(e => /keine Quellsprache/.test(e)));
    assert.equal(r.languages.length, 0);
  });
});

describe('SEO-Bausteine', () => {
  test('esc verträgt null, undefined und Zahlen', () => {
    assert.equal(seo.esc(null), '');
    assert.equal(seo.esc(undefined), '');
    assert.equal(seo.esc(0), '0');
    assert.equal(seo.esc('<a href="x">&</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;');
  });

  test('Tech-Name ohne passende Sprache fällt auf den Bezeichner zurück', () => {
    const tr = seo.translator({ strings: { de: { k: '{t:x}' } }, source: 'de', lang: 'de', data: { units: [], techNames: { x: { ja: 'ja' } } } });
    assert.equal(tr.t('k'), 'x');
  });

  test('prefill lässt HTML ohne Übersetzungsattribute unverändert', () => {
    const html = '<div class="a"><p>Text</p><img src="x" alt=""></div>';
    assert.equal(seo.prefill(html, () => 'X'), html);
    assert.equal(seo.prefill('', () => 'X'), '');
  });

  test('llms.txt: Einheit ohne Konter in einer Richtung bekommt keine leere Überschrift', () => {
    const data = { patch: '1', patchDate: '2026-01-01', units: [
      { id: 'a', name: 'A', strong: [{ id: 'b' }], weak: [] },
      { id: 'b', name: 'B', strong: [], weak: [] }
    ] };
    const tr = seo.translator({ strings: { de: { 'ui.sec.good': 'gut {name}', 'ui.sec.bad': '{name} schlägt' } }, source: 'de', lang: 'de', data });
    const txt = seo.llmsTxt({ site: 'https://x/', data, languages: [{ code: 'de', name: 'Deutsch' }], tr });
    const a = txt.slice(txt.indexOf('### A'), txt.indexOf('### B'));
    assert.match(a, /A schlägt:\n- B/);
    assert.doesNotMatch(a, /gut A/);
  });

  test('nur eine Sprache: keine alternativen Locales', () => {
    const data = { patch: '1', patchDate: '2026-01-01', units: [] };
    const tr = seo.translator({ strings: { de: {} }, source: 'de', lang: 'de', data });
    const head = seo.headTags({ site: 'https://x/', data, languages: [{ code: 'de' }], tr });
    assert.doesNotMatch(head, /og:locale:alternate/);
    assert.equal((head.match(/hreflang=/g) || []).length, 2);
  });
});

describe('Seite: Grenzfälle', () => {
  test('Datenblöcke mit null fallen auf leere Werte zurück', () => {
    const p = openPage({
      before: win => {
        win.document.getElementById('unit-icons').textContent = 'null';
        win.document.getElementById('tech-data').textContent = 'null';
      }
    });
    assert.equal(p.$$('.tile img').length, 0);
    assert.equal(p.$$('#panel .tech-opt').length, 0);
  });

  test('Einheit ohne Klasse, Zieltyp und Kosten', () => {
    const p = openPage({
      mutate: d => {
        const u = d.data.units.find(x => x.id === 'crawler');
        delete u.class;
        delete u.targets;
        delete u.cost;
      }
    });
    p.select('crawler');
    assert.equal(p.tile('crawler').closest('.group').querySelector('.group-title').textContent.trim().startsWith('Klein'), true);
    assert.doesNotMatch(p.$('#panel .p-meta').textContent, /Kosten/);
    assert.equal(p.tile('crawler').querySelector('.tc'), null);
  });

  test('Einheit, die nur Luft trifft: Symbole und unstimmiger Grund-Konter bleiben sichtbar', () => {
    const p = openPage({ mutate: d => { d.data.units.find(x => x.id === 'farseer').targets = 'air'; } });
    const icons = p.tile('farseer').querySelectorAll('.tg .ico');
    assert.match(icons[0].className, /off/);
    assert.match(icons[1].className, /on/);
    p.select('farseer');
    assert.match(p.$('#panel .p-meta').textContent, /Luft/);
  });

  test('gleiche Kosten werden nach Namen sortiert', () => {
    const p = openPage({ languages: ['en'] });
    const small = [...p.$$('.group')[0].querySelectorAll('.tile')].map(t => t.dataset.id);
    assert.deepEqual(small.slice(0, 3), ['crawler', 'fang', 'hound']);
  });

  test('Tech-Namen ohne gewählte Sprache und ohne Englisch zeigen nie "undefined"', () => {
    const p = openPage({
      mutate: d => {
        d.data.techNames.portable_shield = { ja: 'nur japanisch' };
        const aa = d.techs.find(t => t.key === 'arclight_aa');
        aa.names = { ja: 'nur japanisch' };
      }
    });
    p.select('fang');
    assert.equal(p.$('#panel .note').textContent.includes('undefined'), false);
    assert.match(p.$('#panel .note').textContent, /portable_shield/);
    p.select('arclight');
    assert.equal(p.$('#panel .tech-name').textContent, 'arclight_aa');
  });

  test('gespeicherte Techs als "null"', () => {
    const p = openPage({ storage: { techs: 'null' } });
    assert.equal(p.$('#techbar').hidden, true);
  });

  test('Tech macht einen fliegenden Angreifer zur Bodeneinheit: noAir-Konter entfällt', () => {
    const p = openPage({ storage: { techs: '["wraith_ground"]' } });
    p.select('crawler');
    const row = p.$('#panel .row.gone');
    assert.ok(row);
    assert.match(row.textContent, /✕/);
  });

  test('„Vielleicht neu“ ohne Begründungstext', () => {
    const p = openPage({ mutate: d => { delete d.strings.de['tech.arclight_aa.add.arclight.wasp']; } });
    p.select('wasp');
    assert.ok(p.$('#panel .maybe .hint'));
  });

  test('ohne Quellenliste keine Quellenzeile in der Fußzeile', () => {
    const p = openPage({ mutate: d => { delete d.data.sources; } });
    assert.doesNotMatch(p.$('#foot').innerHTML, /dreamhaven\.com\/units\/" target="_blank" rel="noopener">mbwiki/);
    assert.equal(p.$$('#foot p').length, 5);
  });

  test('Sprache ohne Anzeigenamen im Menü', () => {
    const p = openPage({ mutate: d => { delete d.languages.find(l => l.code === 'pl').name; } });
    assert.equal(p.$('#langsel option[value="pl"]').textContent, '');
  });

  test('Suche: nur Leerzeichen, Großschreibung und Namen anderer Sprachen', () => {
    const p = openPage({ storage: { sel: '' } });
    const q = p.$('#q');
    q.value = '   ';
    q.dispatchEvent(new p.win.Event('input'));
    assert.equal(p.$$('.tile.dim').length, 0);
    assert.equal(p.$$('.tile[data-rel="sel"]').length, 0);
    q.value = 'RAIDEN';
    q.dispatchEvent(new p.win.Event('input'));
    assert.equal(p.tile('raiden').dataset.rel, 'sel');
    q.value = 'クローラー';
    q.dispatchEvent(new p.win.Event('input'));
    assert.equal(p.tile('crawler').dataset.rel, 'sel');
  });
});

describe('Seite: Fehlerpfade', () => {
  test('HTML in Namen und Texten wird maskiert, nie ausgeführt', () => {
    const evil = '<img src=x onerror="window.pwned=1">';
    const p = openPage({
      mutate: d => {
        const u = d.data.units.find(x => x.id === 'arclight');
        u.names = { de: evil, en: evil };
        d.strings.de['why.w.crawler.arclight'] = evil;
        d.strings.de['note.fang'] = evil;
        d.data.sources = ['javascript:alert(1)"><b>x</b>'];
      }
    });
    p.select('crawler');
    p.select('fang');
    p.select('crawler');
    for (const sel of ['#panel', '#roster', '#counter-list', '#foot']) {
      assert.equal(p.$(sel).querySelector('img[onerror]'), null, sel);
      assert.equal(p.$(sel).querySelector('b:not(:is(.note b, .cl-unit b, #foot b))'), null, sel);
    }
    assert.match(p.$('#panel').textContent, /<img src=x onerror/);
    assert.equal(p.win.pwned, undefined);
  });

  test('Speicher voll: Einstellungen wirken trotzdem bis zum Neuladen', () => {
    const p = openPage({
      before: win => { win.Storage.prototype.setItem = () => { throw new Error('QuotaExceededError'); }; }
    });
    p.click(p.$('button[data-theme-set="light"]'));
    assert.equal(p.doc.documentElement.getAttribute('data-mbk-theme'), 'light');
    p.select('raiden');
    p.click(p.$('#panel .tech-opt[data-tech="raiden_chain"]'));
    assert.equal(p.$('#techbar').hidden, false);
  });

  test('Konter auf nicht vorhandene Einheiten werden übergangen', () => {
    const p = openPage({
      mutate: d => {
        d.data.units.find(x => x.id === 'crawler').weak.push({ id: 'gibtsnicht' });
        d.data.units.find(x => x.id === 'fang').strong.push({ id: 'gibtsnicht' });
      }
    });
    p.select('crawler');
    assert.equal(p.$('#panel [data-go="gibtsnicht"]'), null);
    assert.doesNotMatch(p.$('#counter-list').innerHTML, /gibtsnicht/);
  });
});

test('temporäre Ordner der Tests liegen im Systemverzeichnis', () => {
  assert.ok(tmpRoot(['package.json']).startsWith(os.tmpdir()));
});
