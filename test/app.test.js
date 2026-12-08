const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { openPage, wait, baseParts } = require('./helpers');

const DE = baseParts().strings.de;

const rel = (p, id) => p.tile(id).dataset.rel;
const panelText = p => p.$('#panel').textContent.replace(/\s+/g, ' ');

describe('Start', () => {
  test('Deutsch: erste Kachel gewählt, Kopfzeile, Titel und Fußzeile', () => {
    const p = openPage();
    assert.equal(p.doc.documentElement.lang, 'de');
    assert.equal(p.doc.title, DE['ui.docTitle']);
    assert.match(p.$('#patch').textContent, /^34 Einheiten · Stand: Patch /);
    assert.equal(p.$$('.tile[aria-pressed="true"]').length, 1);
    assert.equal(p.$$('.tile').length, 34);
    assert.match(p.$('#foot').innerHTML, /<kbd>Enter<\/kbd>/);
    assert.match(p.$('#foot').innerHTML, /mbwiki\.dreamhaven\.com/);
    assert.equal(p.store('sel'), null);
    assert.equal(p.$$('#langsel option').length, 11);
  });

  test('gespeicherte Auswahl, leere Auswahl und unbekannte Einheit', () => {
    assert.equal(openPage({ storage: { sel: 'raiden' } }).tile('raiden').dataset.rel, 'sel');
    const empty = openPage({ storage: { sel: '', hover: '1' } });
    assert.ok(empty.$('#panel .empty-state'));
    assert.equal(empty.$('#hover-toggle').getAttribute('aria-pressed'), 'true');
    assert.equal(empty.$('#panel p').textContent, DE['ui.empty.textHover']);
    const unknown = openPage({ storage: { sel: 'gibtsnicht' } });
    assert.equal(unknown.$$('.tile[data-rel="sel"]').length, 1);
  });

  test('gespeicherte Einstellungen und Techs werden geladen, kaputte ignoriert', () => {
    const p = openPage({ storage: { theme: 'light', group: 'stage', techs: '["arclight_aa","gibtsnicht"]' } });
    assert.equal(p.doc.documentElement.getAttribute('data-mbk-theme'), 'light');
    assert.ok(p.$('.roman'));
    assert.equal(p.$$('#techbar .tchip').length, 1);
    const broken = openPage({ storage: { techs: '{kaputt' } });
    assert.equal(broken.$('#techbar').hidden, true);
  });

  test('gesperrter Speicher: Seite läuft mit Standardwerten', () => {
    const p = openPage({
      before: win => Object.defineProperty(win, 'localStorage', { get() { throw new Error('gesperrt'); } })
    });
    assert.equal(p.doc.documentElement.getAttribute('data-mbk-theme'), 'dark');
    p.select('fang');
    assert.equal(rel(p, 'fang'), 'sel');
  });

  test('fehlende Datenblöcke: Seite startet ohne Bilder, Techs und Texte', () => {
    const p = openPage({
      before: win => {
        ['unit-icons', 'tech-data', 'i18n-data'].forEach(id => win.document.getElementById(id).remove());
      }
    });
    assert.equal(p.doc.title, 'ui.docTitle');
    assert.equal(p.$$('.tile img').length, 0);
    assert.equal(p.$('#langsel').children.length, 0);
  });
});

describe('Sprache', () => {
  const langOf = opts => openPage(opts).doc.documentElement.lang;
  test('Browsersprache wird erkannt', () => {
    assert.equal(langOf({ languages: ['zh-HK'] }), 'zh-TW');
    assert.equal(langOf({ languages: ['zh-Hant-TW'] }), 'zh-TW');
    assert.equal(langOf({ languages: ['zh'] }), 'zh-CN');
    assert.equal(langOf({ languages: ['es-ES'] }), 'es');
    assert.equal(langOf({ languages: ['es-MX'] }), 'es-419');
    assert.equal(langOf({ languages: ['xx', 'pl-PL'] }), 'pl');
    assert.equal(langOf({ languages: ['xx'] }), 'en');
    assert.equal(langOf({ languages: [], language: 'fr-FR' }), 'fr');
    assert.equal(langOf({ languages: [], language: '' }), 'en');
    assert.equal(langOf({ storage: { lang: 'ja' } }), 'ja');
    assert.equal(langOf({ storage: { lang: 'xx' }, languages: ['ko'] }), 'ko');
  });

  test('ohne Englisch fällt die Seite auf die Quellsprache zurück', () => {
    const p = openPage({ languages: ['xx'], mutate: d => { delete d.strings.en; } });
    assert.equal(p.doc.documentElement.lang, 'de');
  });

  test('Sprachwahl im Menü übersetzt Seite und Raster', () => {
    const p = openPage();
    const sel = p.$('#langsel');
    sel.value = 'en';
    sel.dispatchEvent(new p.win.Event('change'));
    assert.equal(p.doc.documentElement.lang, 'en');
    assert.equal(p.store('lang'), 'en');
    assert.match(p.$('#patch').textContent, /^34 units/);
    assert.equal(p.$('#panel .p-alt'), null);
    sel.value = 'xx';
    sel.dispatchEvent(new p.win.Event('change'));
    assert.equal(p.doc.documentElement.lang, 'en');
  });

  test('Fallbacks: fehlender Text, unbekannte Platzhalter, fehlende Tech-Namen', () => {
    const p = openPage({
      languages: ['en'],
      mutate: d => {
        delete d.strings.en['ui.empty.title'];
        d.strings.de['ui.empty.text'] = '{u:gibtsnicht} {nichtda}';
        delete d.strings.en['ui.empty.text'];
        delete d.strings.de['ui.sec.empty'];
        delete d.data.techNames;
        delete d.data.patchDate;
        delete d.data.patch;
        d.data.sources = [];
      },
      storage: { sel: '' }
    });
    assert.equal(p.$('#panel h2').textContent, DE['ui.empty.title']);
    assert.equal(p.$('#panel p').textContent, '{u:gibtsnicht} {nichtda}');
    assert.match(p.$('#patch').textContent, /patch \?/i);
    assert.doesNotMatch(p.$('#foot').innerHTML, /dreamhaven\.com\/updates/);
  });

  test('Quellen ohne gültige URL erscheinen als Text', () => {
    const p = openPage({ mutate: d => { d.data.sources = ['kein-link', 'https://www.example.org/a', 'https://example.org/b']; } });
    assert.match(p.$('#foot').innerHTML, />kein-link<\/a>/);
    assert.equal((p.$('#foot').innerHTML.match(/>example\.org</g) || []).length, 2);
  });

  test('Tech-Namen: Sprache, Englisch oder Verweis', () => {
    const p = openPage({
      mutate: d => {
        d.data.techNames.portable_shield = { en: 'Shield EN' };
        delete d.data.techNames.energy_diffraction;
        d.techs[0].descs = { en: 'Desc {0}' };
        d.techs[1].descs = {};
      }
    });
    p.select('fang');
    assert.match(p.$('#panel .note').textContent, /Shield EN/);
    p.select('melting_point');
    assert.match(p.$('#panel .note').textContent, /energy_diffraction/);
    p.select('arclight');
    assert.match(p.$('#panel .tech-game i').textContent, /^Desc …$/);
    p.select('tarantula');
    assert.equal(p.$('#panel .tech-game i').textContent, '');
  });
});

describe('Auswahl und Panel', () => {
  test('Klick wählt Einheit, markiert Konter und füllt das Panel', () => {
    const p = openPage();
    p.select('fang');
    p.select('crawler');
    assert.equal(rel(p, 'crawler'), 'sel');
    assert.equal(rel(p, 'arclight'), 'good');
    assert.equal(rel(p, 'marksman'), 'bad');
    assert.equal(p.tile('arclight').querySelector('.mark').textContent, '▲');
    assert.equal(p.tile('marksman').querySelector('.mark').textContent, '▼');
    assert.equal(p.store('sel'), 'crawler');
    assert.ok(p.$('#panel .quick.good'));
    assert.ok(p.$('#panel .chips .chip'));
    p.select('crawler');
    assert.equal(rel(p, 'crawler'), 'sel');
  });

  test('Meta-Zeile: Stufen, Kosten, Fliegen und Titanen', () => {
    const p = openPage();
    p.select('death_knell');
    assert.match(panelText(p), /Sonder|special|Spezial/i);
    p.select('abyss');
    assert.match(p.$('#panel .p-meta').textContent, /\(/);
    p.select('wasp');
    assert.match(p.$('#panel .p-meta').textContent, /·/);
    p.select('crawler');
    assert.match(p.$('#panel .p-meta').textContent, /100/);
  });

  test('Schnellauswahl mit mehr als sechs Kontern zeigt +N', () => {
    const p = openPage();
    const withMore = ['crawler', 'fang', 'wasp', 'phoenix', 'raiden', 'abyss', 'fortress', 'sabertooth'].find(id => {
      p.select(id);
      return p.$('#panel .qmore');
    });
    assert.ok(withMore);
  });

  test('Klick auf Einträge im Panel wählt die Einheit und scrollt hin', () => {
    const p = openPage();
    p.select('crawler');
    p.click(p.$('#panel .rows [data-go="arclight"]'));
    assert.equal(rel(p, 'arclight'), 'sel');
    assert.equal(p.tile('arclight').dataset.scrolled, '1');
    p.click(p.$('#panel .p-head'));
    assert.equal(rel(p, 'arclight'), 'sel');
  });

  test('fehlende Begründung, leere Liste, ohne Tags und ohne Bild', () => {
    const p = openPage({
      mutate: d => {
        delete d.strings.de['why.w.crawler.arclight'];
        const steel = d.data.units.find(u => u.id === 'steel_ball');
        steel.tags = [];
        const solo = d.data.units.find(u => u.id === 'death_knell');
        solo.strong = [];
        d.data.units.forEach(u => { u.weak = u.weak.filter(r => r.id !== 'death_knell'); });
      }
    });
    p.select('crawler');
    assert.ok(p.$('#panel .rw em'));
    p.select('steel_ball');
    assert.equal(p.$('#panel .chips'), null);
    assert.match(p.tile('steel_ball').querySelector('.pic').textContent, /^\w+$/);
    p.select('death_knell');
    assert.ok(p.$('#panel .sec.bad .empty'));
  });
});

describe('Techs', () => {
  test('Tech im Panel einschalten: Konter entfällt, neuer Konter, Leiste', () => {
    const p = openPage();
    p.select('arclight');
    assert.ok(p.$('#panel .hints .hint'));
    p.click(p.$('#panel .tech-opt[data-tech="arclight_aa"]'));
    assert.equal(p.store('techs'), '["arclight_aa"]');
    assert.equal(p.$('#techbar').hidden, false);
    assert.ok(p.$('#panel .row.gone'));
    assert.match(panelText(p), /＋/);
    assert.ok(p.tile('arclight').querySelector('.ttech'));
    p.click(p.$('#techbar .tchip'));
    assert.equal(p.$('#techbar').hidden, true);
  });

  test('Tendenz: Konter wird geschwächt, mit und ohne Hinweistext', () => {
    const p = openPage({ mutate: d => { delete d.strings.de['tech.raiden_chain.weaken.wasp.raiden']; } });
    p.select('raiden');
    p.click(p.$('#panel .tech-opt[data-tech="raiden_chain"]'));
    const weak = p.$$('#panel .row.tend');
    assert.equal(weak.length, 2);
    assert.equal(p.tile('fang').dataset.tend, '1');
    assert.ok(weak.some(r => /◐ .*: /.test(r.textContent)));
    assert.ok(weak.some(r => !/: \S+$/.test(r.textContent.trim())));
  });

  test('„Vielleicht neu“-Hinweise und Kontext-Hinweise schalten Techs', () => {
    const p = openPage();
    p.select('wasp');
    const maybe = p.$('#panel .maybe .hint');
    assert.ok(maybe);
    p.click(maybe);
    assert.ok(p.$('#techbar .tchip'));
    p.click(p.$('#techbar [data-clear]'));
    assert.equal(p.$('#techbar').hidden, true);
    assert.equal(p.store('techs'), '[]');
  });

  test('Fliegen per Tech: Void Eye fliegt, Wraith landet', () => {
    const p = openPage({ storage: { techs: '["voideye_air","wraith_ground"]' } });
    assert.match(p.tile('void_eye').querySelector('.tmeta').textContent, /\S/);
    p.select('void_eye');
    assert.match(p.$('#panel .p-meta').textContent, /\(/);
    p.select('wraith');
    assert.match(p.$('#panel .p-meta').textContent, /\(/);
  });

  test('unbekannte Tech und Klicks ohne Ziel werden ignoriert', () => {
    const p = openPage();
    p.$('#panel').insertAdjacentHTML('beforeend', '<button data-tech="gibtsnicht">x</button>');
    p.click(p.$('#panel [data-tech="gibtsnicht"]'));
    assert.equal(p.store('techs'), null);
    p.$('#techbar').insertAdjacentHTML('beforeend', '<span id="leer">x</span><button data-tech="gibtsnicht">y</button>');
    p.click(p.$('#leer'));
    p.click(p.$('#techbar [data-tech="gibtsnicht"]'));
    assert.equal(p.store('techs'), null);
  });

  test('Tech-Paare mit unbekannten oder unmöglichen Einheiten werden übergangen', () => {
    const p = openPage({
      storage: { techs: '["arclight_aa"]' },
      mutate: d => {
        const aa = d.techs.find(t => t.key === 'arclight_aa');
        aa.add.push({ a: 'arclight', b: 'gibtsnicht' }, { a: 'crawler', b: 'wasp' }, { a: 'gibtsnicht', b: 'wasp' }, { a: 'arclight', b: 'crawler' }, { a: 'hound', b: 'mustang', level: 'belegt' });
        d.techs.find(t => t.key === 'tarantula_aa').add.push({ a: 'crawler', b: 'phoenix' });
        d.data.units.find(u => u.id === 'arclight').strong.push({ id: 'gibtsnicht' });
      }
    });
    p.select('wasp');
    assert.ok(p.$('#panel .rows [data-go="arclight"]'));
    assert.equal(p.$$('#panel .rows [data-go="arclight"]').length, 1);
    assert.equal(p.$$('#panel .rows [data-go="crawler"]').length, 0);
    p.select('mustang');
    p.select('phoenix');
    assert.ok(p.$('#panel'));
  });
});

describe('Raster und Einstellungen', () => {
  test('Gruppierung nach Stufe inkl. Einheiten ohne Stufe', () => {
    const p = openPage({ mutate: d => { delete d.data.units.find(u => u.id === 'abyss').stage; } });
    p.click(p.$('button[data-group-set="stage"]'));
    assert.equal(p.$$('.roman').length, 4);
    assert.equal(p.$$('.group-title').length, 5);
    assert.equal(p.store('group'), 'stage');
    p.click(p.$('button[data-group-set="class"]'));
    assert.equal(p.$$('.roman').length, 0);
  });

  test('Umschalter für Design, Größe, Farben und Seitenleiste', () => {
    const p = openPage({ storage: { size: 'riesig' } });
    const root = p.doc.documentElement;
    assert.equal(root.getAttribute('data-mbk-size'), 'normal');
    p.click(p.$('button[data-theme-set="light"]'));
    p.click(p.$('button[data-size-set="large"]'));
    p.click(p.$('button[data-cb-set="1"]'));
    p.click(p.$('button[data-sidebar-set="off"]'));
    assert.equal(['theme', 'size', 'cb', 'sidebar'].map(k => root.getAttribute('data-mbk-' + k)).join(' '), 'light large 1 off');
    assert.equal(p.$('button[data-theme-set="light"]').getAttribute('aria-pressed'), 'true');
    assert.equal(p.store('cb'), '1');
  });

  test('Kürzel statt Bild, auch bei gleichen Namen', () => {
    const p = openPage({
      mutate: d => {
        d.data.units.push({ ...d.data.units[0], id: 'aa1', name: 'Ab', names: undefined, strong: [], weak: [], tags: undefined, class: 'medium', targets: 'air ground' });
        d.data.units.push({ ...d.data.units[0], id: 'aa2', name: 'Ab', names: undefined, strong: undefined, weak: undefined, class: 'giant' });
      }
    });
    assert.equal(p.tile('aa1').querySelector('.pic').textContent, 'Ab');
    assert.equal(p.tile('aa2').querySelector('.pic').textContent, 'Ab');
    p.select('aa1');
    assert.match(p.$('#panel').textContent, /Ab/);
  });
});

describe('Hover-Modus und Tooltips', () => {
  test('Hover-Modus wählt nach kurzer Verzögerung, Touch und Leerraum zählen nicht', async () => {
    const p = openPage({ storage: { sel: '' } });
    p.click(p.$('#hover-toggle'));
    assert.equal(p.store('hover'), '1');
    p.pointer(p.tile('fang'), 'pointerover', 'touch');
    p.pointer(p.$('#roster'), 'pointerover');
    p.pointer(p.tile('fang'), 'pointerover');
    p.pointer(p.tile('hound'), 'pointerover');
    await wait(80);
    assert.equal(rel(p, 'hound'), 'sel');
    p.pointer(p.tile('fang'), 'pointerover');
    p.pointer(p.$('#roster'), 'pointerleave');
    await wait(80);
    assert.equal(rel(p, 'hound'), 'sel');
    p.click(p.$('#hover-toggle'));
    assert.equal(p.store('hover'), '0');
  });

  test('Tooltip zeigt Begründung, Status oder englischen Namen', () => {
    const p = openPage({ storage: { techs: '["arclight_aa"]' } });
    const tip = p.$('.tip');
    p.select('wasp');
    p.pointer(p.tile('arclight'), 'pointerover');
    assert.equal(tip.hidden, false);
    assert.match(tip.className, /good/);
    assert.match(tip.innerHTML, /class="rs"/);
    p.pointer(p.tile('wasp'), 'pointerover');
    assert.match(tip.textContent, /EN: Wasp/);
    p.select('crawler');
    p.pointer(p.tile('marksman'), 'pointerover');
    assert.match(tip.className, /bad/);
    p.tile('arclight').getBoundingClientRect = () => ({ top: 500, bottom: 540, left: 10, width: 40 });
    p.pointer(p.tile('arclight'), 'pointerover');
    assert.equal(tip.style.top, '492px');
    p.pointer(p.tile('crawler'), 'pointerover', 'touch');
    p.pointer(p.$('#roster'), 'pointerover');
    assert.equal(tip.hidden, true);
    p.pointer(p.tile('fang'), 'pointerover');
    p.win.dispatchEvent(new p.win.Event('scroll'));
    assert.equal(tip.hidden, true);
  });

  test('Tooltip ohne Inhalt bleibt verborgen (Englisch, ohne Beziehung)', () => {
    const p = openPage({ languages: ['en'], mutate: d => { delete d.strings.en['why.w.crawler.arclight']; delete d.strings.de['why.w.crawler.arclight']; } });
    p.select('crawler');
    p.pointer(p.tile('arclight'), 'pointerover');
    assert.equal(p.$('.tip .tw').textContent, '');
    p.pointer(p.tile('overlord'), 'pointerover');
    assert.equal(p.$('.tip').hidden, true);
  });
});

describe('Klicks ins Leere, Suche und Tastatur', () => {
  test('Klick ins Leere schließt das Menü, dann hebt er die Auswahl auf', () => {
    const p = openPage();
    p.$('#view-menu').open = true;
    p.click(p.doc.body);
    assert.equal(p.$('#view-menu').open, false);
    assert.equal(p.$$('.tile[data-rel="sel"]').length, 1);
    p.click(p.$('#panel'));
    assert.equal(p.$$('.tile[data-rel="sel"]').length, 1);
    p.click(p.doc.body);
    assert.equal(p.$$('.tile[data-rel="sel"]').length, 0);
    assert.equal(p.store('sel'), '');
    p.click(p.doc.body);
    assert.ok(p.$('#panel .empty-state'));
  });

  test('Suche findet Namen in allen Sprachen, Enter und Escape', () => {
    const p = openPage({ storage: { sel: '' } });
    const q = p.$('#q');
    q.value = 'kriecher';
    q.dispatchEvent(new p.win.Event('input'));
    assert.equal(rel(p, 'crawler'), 'sel');
    q.value = 'a';
    q.dispatchEvent(new p.win.Event('input'));
    assert.ok(p.$$('.tile.dim').length > 0);
    q.value = 'Sabertooth';
    p.key(q, 'Enter');
    assert.equal(rel(p, 'sabertooth'), 'sel');
    q.value = 'zzzz';
    p.key(q, 'Enter');
    assert.equal(rel(p, 'sabertooth'), 'sel');
    p.key(q, 'Escape');
    assert.equal(q.value, '');
    assert.equal(p.$$('.tile.dim').length, 0);
    p.key(q, 'a');
  });

  test('Tastatur: Escape, Schrägstrich und Buchstaben', () => {
    const p = openPage();
    const q = p.$('#q');
    p.key(p.doc.body, 'Escape', { ctrlKey: true });
    assert.equal(p.$$('.tile[data-rel="sel"]').length, 1);
    p.key(p.$('#langsel'), 'Escape');
    assert.equal(p.$$('.tile[data-rel="sel"]').length, 1);
    p.$('#view-menu').open = true;
    p.key(p.doc.body, 'Escape');
    assert.equal(p.$('#view-menu').open, false);
    p.key(p.doc.body, 'Escape');
    assert.equal(p.$$('.tile[data-rel="sel"]').length, 0);
    q.value = 'alt';
    p.key(p.doc.body, '/');
    assert.equal(p.doc.activeElement, q);
    q.blur();
    q.value = 'alt';
    p.key(p.doc.body, 'k');
    assert.equal(p.doc.activeElement, q);
    assert.equal(q.value, '');
    q.blur();
    p.key(p.doc.body, 'Enter');
    p.key(p.doc.body, '1');
    assert.notEqual(p.doc.activeElement, q);
  });
});

describe('Adresse, Canonical und Beschreibung', () => {
  test('?lang= in der Adresse hat Vorrang und setzt die Sprachfassung als Canonical', () => {
    const p = openPage({ url: 'https://example.test/?lang=ja', storage: { lang: 'fr' } });
    assert.equal(p.doc.documentElement.lang, 'ja');
    assert.equal(p.$('link[rel="canonical"]').href, 'https://alex-3015.github.io/mechabellum-konter/?lang=ja');
    assert.match(p.$('meta[name="description"]').getAttribute('content'), /34/);
  });

  test('ungültige Sprache in der Adresse wird ignoriert, Canonical ist die Startseite', () => {
    const p = openPage({ url: 'https://example.test/?lang=xx' });
    assert.equal(p.doc.documentElement.lang, 'de');
    assert.equal(p.$('link[rel="canonical"]').href, 'https://alex-3015.github.io/mechabellum-konter/');
  });

  test('Sprachwahl schreibt die Sprache in die Adresse und aktualisiert Canonical', () => {
    const p = openPage();
    const sel = p.$('#langsel');
    sel.value = 'ko';
    sel.dispatchEvent(new p.win.Event('change'));
    assert.equal(p.win.location.search, '?lang=ko');
    assert.equal(p.$('link[rel="canonical"]').href, 'https://alex-3015.github.io/mechabellum-konter/?lang=ko');
    assert.equal(p.$$('link[rel="canonical"]').length, 1);
  });

  test('Adresse nicht änderbar: Sprache wechselt trotzdem', () => {
    const p = openPage({ before: win => { win.history.replaceState = () => { throw new Error('gesperrt'); }; } });
    const sel = p.$('#langsel');
    sel.value = 'pl';
    sel.dispatchEvent(new p.win.Event('change'));
    assert.equal(p.doc.documentElement.lang, 'pl');
  });

  test('ohne Seitenadresse kein Canonical, ohne Beschreibungs-Tag kein Fehler', () => {
    const p = openPage({
      mutate: d => { delete d.data.site; },
      before: win => win.document.querySelector('meta[name="description"]').remove()
    });
    assert.equal(p.$('link[rel="canonical"]'), null);
  });

});
