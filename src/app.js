// Seitenlogik: Raster, Detail-Panel, Techs, Sprache und Einstellungen.
// Im Browser läuft die Funktion sofort; in Node (Tests) wird sie exportiert und mit einem Fenster aufgerufen.
/* node:coverage disable */
(function (factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else factory(window); // nur im Browser
})(
  /* node:coverage enable */
  function start(win) {
  'use strict';
  const document = win.document;
  const readJson = (id, fallback) => {
    try { return JSON.parse(document.getElementById(id).textContent) || fallback; } catch {
      // fehlender oder kaputter Datenblock: Seite läuft mit leeren Daten weiter
      return fallback;
    }
  };
  const DATA = JSON.parse(document.getElementById('unit-data').textContent);
  const ICONS = readJson('unit-icons', {});
  const TECHS = readJson('tech-data', []);
  const I18N = readJson('i18n-data', {});
  const LANGS = (I18N.languages || []).filter(l => I18N.strings && I18N.strings[l.code]);
  const SOURCE = (LANGS.find(l => l.source) || { code: 'de' }).code;
  const STR = I18N.strings || {};
  const LIST = win.MBK_LIST;
  const CLASS_ORDER = ['small', 'medium', 'large', 'giant', 'air', 'titan'];
  const MARK = { good: '▲', bad: '▼' };

  const store = {
    get(k) {
      try { return win.localStorage.getItem('mbk.' + k); } catch {
        // Speicher nicht verfügbar: so tun, als wäre nichts gespeichert
        return null;
      }
    },
    set(k, v) {
      try { win.localStorage.setItem('mbk.' + k, v); } catch {
        // Speicher nicht verfügbar: Einstellung gilt nur bis zum Neuladen
      }
    }
  };
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function normClass(c, tags) {
    if ((tags || []).some(x => /titan/i.test(x))) return 'titan';
    const cls = String(c || '').toLowerCase();
    if (cls.includes('air')) return 'air';
    if (cls.includes('giant')) return 'giant';
    if (cls.includes('large')) return 'large';
    if (cls.includes('medium')) return 'medium';
    return 'small';
  }
  function normTargets(targets) {
    const tg = String(targets || '').toLowerCase();
    if (tg.includes('both') || (tg.includes('air') && tg.includes('ground'))) return 'both';
    if (tg.includes('air')) return 'air';
    return 'ground';
  }

  const units = DATA.units.map(u => ({
    ...u, cls: normClass(u.class, u.tags), tgt: normTargets(u.targets),
    flies: u.class === 'air' || (u.tags || []).includes('flying'),
    strong: u.strong || [], weak: u.weak || [], names: u.names || { en: u.name }
  }));
  const byId = Object.fromEntries(units.map(u => [u.id, u]));
  // Suche findet Namen in allen Sprachen
  units.forEach(u => { u.search = Object.values(u.names).concat(u.name).join('\n').toLowerCase(); });

  // Kürzel als Ersatz, falls ein Bild fehlt
  const used = new Set();
  units.forEach(u => {
    const words = u.name.replace(/[^A-Za-z0-9 ]/g, '').split(/\s+/).filter(Boolean);
    const cands = [];
    if (words.length > 1) cands.push(words[0][0].toUpperCase() + words[1][0].toUpperCase());
    const w = words.join('');
    for (let i = 1; i < w.length; i++) cands.push(w[0].toUpperCase() + w[i].toLowerCase());
    u.abbr = cands.find(c => !used.has(c)) || w.slice(0, 3);
    used.add(u.abbr);
  });

  // ---------- Sprache ----------
  function langFromPref(p) {
    if (p.startsWith('zh')) return /(tw|hk|mo|hant)/.test(p) ? 'zh-TW' : 'zh-CN';
    if (p.startsWith('es')) return p === 'es' || p === 'es-es' ? 'es' : 'es-419';
    return p.split('-')[0];
  }
  // Sprache aus der Adresse (?lang=de), z. B. aus geteilten Links und für Suchmaschinen
  let urlLang = new URL(win.location.href).searchParams.get('lang');
  if (!STR[urlLang]) urlLang = null;
  function detectLang() {
    if (urlLang) return urlLang;
    const saved = store.get('lang');
    if (saved && STR[saved]) return saved;
    const nav = win.navigator;
    const prefs = (nav.languages && nav.languages.length ? nav.languages : [nav.language || 'en']).map(s => String(s).toLowerCase());
    const hit = prefs.map(langFromPref).find(c => STR[c]);
    if (hit) return hit;
    return STR.en ? 'en' : SOURCE;
  }
  let lang = detectLang();
  const nm = u => u.names[lang] || u.names.en || u.name;
  const alt = u => (lang === 'en' ? '' : (u.names.en || u.name));
  // Namen aus dem Spiel: gewählte Sprache, sonst Englisch, sonst der interne Bezeichner (nie "undefined")
  const techName = ref => { const n = (DATA.techNames || {})[ref]; return (n && (n[lang] || n.en)) || ref; };
  const tn = tech => tech.names[lang] || tech.names.en || tech.key;
  const gameText = tech => String(tech.descs[lang] || tech.descs.en || '').replace(/\{\d+\}/g, '…');
  // Übersetzung: {u:id} = Einheitenname aus dem Spiel, {t:ref} = Tech-Name aus dem Spiel, {name} usw. = Werte
  function t(key, vars) {
    let s = (STR[lang] && STR[lang][key]) ?? (STR[SOURCE] && STR[SOURCE][key]) ?? key;
    s = s.replace(/\{u:([a-z0-9_]+)\}/g, (m, id) => (byId[id] ? nm(byId[id]) : m))
      .replace(/\{t:([a-z0-9_]+)\}/g, (m, ref) => techName(ref));
    if (vars) s = s.replace(/\{([a-zA-Z]+)\}/g, (m, k) => (k in vars ? vars[k] : m));
    return s;
  }
  const has = key => !!(STR[SOURCE] && key in STR[SOURCE]);
  // Feste Trennstellen für lange Namen (nur DE/EN, andere Sprachen nutzen automatische Silbentrennung)
  const HYPH = {
    'Vorschlaghammer': 'Vorschlag|hammer', 'Phantomstrahl': 'Phantom|strahl', 'Kriegsfabrik': 'Kriegs|fabrik',
    'Schmelzpunkt': 'Schmelz|punkt', 'Scharfschütze': 'Scharf|schütze', 'Weitblicker': 'Weit|blicker',
    'Totenglocke': 'Toten|glocke', 'Feuerdachs': 'Feuer|dachs', 'Stahlkugel': 'Stahl|kugel', 'Sturmrufer': 'Sturm|rufer',
    'Säbelzahn': 'Säbel|zahn', 'Sledgehammer': 'Sledge|hammer', 'Stormcaller': 'Storm|caller', 'Sabertooth': 'Saber|tooth'
  };
  const nmh = u => { const n = nm(u); return HYPH[n] ? HYPH[n].replace('|', '­') : n; };

  // ---------- Techs ----------
  const techByKey = Object.fromEntries(TECHS.map(x => [x.key, x]));
  const techsOf = {};
  TECHS.forEach(x => {
    if (!techsOf[x.unit]) techsOf[x.unit] = [];
    techsOf[x.unit].push(x);
  });
  const active = new Set();
  try { (JSON.parse(store.get('techs') || '[]') || []).forEach(k => techByKey[k] && active.add(k)); } catch {
    // kaputter Speicherstand: ohne aktive Techs starten
  }
  const saveTechs = () => store.set('techs', JSON.stringify([...active]));

  function flags(u, act) {
    const f = { hitsAir: u.tgt !== 'ground', hitsGround: u.tgt !== 'air', flies: u.flies, src: {} };
    (techsOf[u.id] || []).forEach(x => {
      if (!act.has(x.key) || !x.set) return;
      Object.entries(x.set).forEach(([k, v]) => { f[k] = v; f.src[k] = x; });
    });
    return f;
  }
  function tgtOf(f) {
    if (f.hitsAir && f.hitsGround) return 'both';
    return f.hitsAir ? 'air' : 'ground';
  }

  // Macht eine Tech den Konter "a schlägt b" unmöglich? 'base' = schon ohne Tech unstimmig (wird ignoriert)
  function breaker(a, b, noAir, act) {
    const fa = flags(a, act), fb = flags(b, act);
    if (fb.flies && !fa.hitsAir) return fa.src.hitsAir || fb.src.flies || 'base';
    if (!fb.flies && !fa.hitsGround) return fa.src.hitsGround || fb.src.flies || 'base';
    if (noAir) {
      if (!fa.flies) return fa.src.flies || 'base';
      if (fb.hitsAir) return fb.src.hitsAir || 'base';
    }
    return null;
  }
  const weakEntry = (x, a, b) => (x.weaken || []).find(w => w.a === a.id && w.b === b.id);
  // Richtung eines Tech-Paares aus Sicht von x: 'good' = kontert x, 'bad' = wird von x gekontert
  function dirOf(pair, x) {
    if (pair.b === x.id) return 'good';
    return pair.a === x.id ? 'bad' : null;
  }

  function basePairs(x) {
    return LIST.pairsOf(units, x).map(p => ({ ...p, a: p.dir === 'good' ? byId[p.id] : x, b: p.dir === 'good' ? x : byId[p.id] }));
  }

  function evaluate(x, act) {
    const list = basePairs(x).map(p => {
      const br = breaker(p.a, p.b, p.noAir, act);
      if (br && br !== 'base') return { ...p, status: 'gone', tech: br, level: br.level };
      const wt = TECHS.find(k => act.has(k.key) && weakEntry(k, p.a, p.b));
      if (wt) return { ...p, status: 'weak', tech: wt, level: 'tendenz', noteKey: `tech.${wt.key}.weaken.${p.a.id}.${p.b.id}` };
      return { ...p, status: 'ok' };
    });
    const haveIds = new Set(list.map(p => p.id));
    TECHS.filter(k => act.has(k.key)).forEach(k => (k.add || []).forEach(ad => {
      const dir = dirOf(ad, x);
      if (!dir) return;
      const other = dir === 'good' ? ad.a : ad.b;
      if (haveIds.has(other) || !byId[other] || breaker(byId[ad.a], byId[ad.b], false, act)) return;
      haveIds.add(other);
      list.push({ dir, id: other, whyKey: `tech.${k.key}.add.${ad.a}.${ad.b}`, a: byId[ad.a], b: byId[ad.b], status: 'new', tech: k, level: ad.level || 'tendenz' });
    }));
    return list;
  }

  function hintsFor(p) {
    if (p.status !== 'ok') return [];
    const cands = [...(techsOf[p.a.id] || []), ...(techsOf[p.b.id] || [])].filter(x => !active.has(x.key));
    const out = [];
    cands.forEach(x => {
      const act2 = new Set(active);
      act2.add(x.key);
      if (breaker(p.a, p.b, p.noAir, act2) === x) out.push({ x, eff: t('ui.status.gone') });
      else if (weakEntry(x, p.a, p.b)) out.push({ x, eff: t('ui.status.weak') });
    });
    return out;
  }
  function maybeNew(x, dir, have) {
    const out = [];
    TECHS.filter(k => !active.has(k.key)).forEach(k => (k.add || []).forEach(ad => {
      const d = dirOf(ad, x);
      const other = d === 'good' ? ad.a : ad.b;
      if (d !== dir || have.has(other) || !byId[other]) return;
      const act2 = new Set(active);
      act2.add(k.key);
      if (breaker(byId[ad.a], byId[ad.b], false, act2)) return;
      out.push({ k, id: other, whyKey: `tech.${k.key}.add.${ad.a}.${ad.b}` });
    }));
    return out;
  }

  // ---------- Darstellung ----------
  const roster = document.getElementById('roster');
  const panel = document.getElementById('panel');
  const techbar = document.getElementById('techbar');
  const q = document.getElementById('q');
  const hoverBtn = document.getElementById('hover-toggle');
  const langSel = document.getElementById('langsel');
  const menu = document.getElementById('view-menu');
  const btns = sel => [...document.querySelectorAll(sel)];
  const groupBtns = btns('.lang button[data-group-set]'), themeBtns = btns('.lang button[data-theme-set]');
  const sizeBtns = btns('.lang button[data-size-set]'), cbBtns = btns('.lang button[data-cb-set]'), sideBtns = btns('.lang button[data-sidebar-set]');
  const tip = document.createElement('div');
  tip.className = 'tip';
  tip.hidden = true;
  tip.setAttribute('role', 'tooltip');
  document.body.appendChild(tip);

  // Zustand
  let grouping = store.get('group') === 'stage' ? 'stage' : 'class';
  let hover = store.get('hover') === '1';
  let hoverTimer = 0;
  let tiles = [], tileById = {};
  let current = null;
  let relMap = {};

  const span = (text, cls) => (cls ? '<span class="' + cls + '">' : '<span>') + esc(text) + '</span>';
  const pic = u => (ICONS[u.id]
    ? '<span class="pic"><img src="' + ICONS[u.id] + '" alt="" loading="lazy" decoding="async"></span>'
    : '<span class="pic">' + esc(u.abbr) + '</span>');
  const lvl = l => `<span class="lvl ${l}">${esc(t(l === 'belegt' ? 'ui.level.proven' : 'ui.level.tendency'))}</span>`;
  const owner = x => esc(nm(byId[x.unit]));
  const isTend = p => p.status !== 'ok' && p.level === 'tendenz';
  const ICO_G = '<svg viewBox="0 0 24 16" aria-hidden="true"><path d="M8 2.5h6v3.5H8zM14 3.4h8.5v1.6H14zM3.5 6h15.5v4H3.5zM3.2 10.6h17.6a2.2 2.2 0 0 1 0 4.4H3.2a2.2 2.2 0 0 1 0-4.4z"/></svg>';
  const ICO_A = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z"/></svg>';
  const targetLabel = f => t('ui.target.' + tgtOf(f)) + (f.src.hitsAir ? ' ' + t('ui.target.byTech') : '');
  function targetIcons(f) {
    const cls = (on, src) => 'ico ' + (on ? 'on' : 'off') + (src ? ' tech' : '');
    const label = esc(targetLabel(f));
    return `<span class="tg" role="img" aria-label="${label}" title="${label}"><span class="${cls(f.hitsGround, f.src.hitsGround)}">${ICO_G}</span><span class="${cls(f.hitsAir, f.src.hitsAir)}">${ICO_A}</span></span>`;
  }
  function tierText(u) {
    if (u.unlockSpecial) return t('ui.tier.special');
    return u.unlock ? t('ui.tier.unlock', { n: u.unlock }) : t('ui.tier.start');
  }

  // Statische Texte der Seite übersetzen
  function applyStatic() {
    document.documentElement.lang = lang;
    document.title = t('ui.docTitle');
    btns('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
    btns('[data-i18n-title]').forEach(el => { el.title = t(el.dataset.i18nTitle); });
    btns('[data-i18n-aria]').forEach(el => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
    btns('[data-i18n-ph]').forEach(el => { el.placeholder = t(el.dataset.i18nPh); });
    let date = DATA.patchDate || '';
    try { date = new Intl.DateTimeFormat(lang, { dateStyle: 'medium' }).format(new Date(DATA.patchDate + 'T12:00:00')); } catch {
      // ungültiges Datum: Rohwert anzeigen
    }
    document.getElementById('patch').textContent = t('ui.patchLine', { count: units.length, patch: DATA.patch || '?', date });
    const desc = document.querySelector('meta[name="description"]');
    if (desc) desc.setAttribute('content', t('ui.metaDescription', { patch: DATA.patch || '?', count: units.length }));
    updateCanonical();
    renderFooter();
    document.getElementById('counter-list').innerHTML = LIST.counterList(units, { lang, t, nm, has, esc });
  }

  // Kanonische Adresse: Startseite oder die Sprachfassung, wenn die Sprache in der Adresse steht
  function updateCanonical() {
    if (!DATA.site) return;
    let link = document.querySelector('link[rel="canonical"]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'canonical';
      document.head.appendChild(link);
    }
    link.href = DATA.site + (urlLang ? '?lang=' + lang : '');
  }
  // Nach einer Sprachwahl im Menü steht die Sprache in der Adresse, damit geteilte Links sie behalten
  function setUrlLang() {
    urlLang = lang;
    try {
      const u = new URL(win.location.href);
      u.searchParams.set('lang', lang);
      win.history.replaceState(null, '', u.toString());
    } catch {
      // Adresse nicht änderbar (z. B. Sandbox): Sprache gilt trotzdem
    }
    updateCanonical();
  }

  // Gruppierung: nach Klasse oder wie im Spiel nach Stufe I–IV
  const STAGES = [{ n: 'I', stage: 1 }, { n: 'II', stage: 2 }, { n: 'III', stage: 3 }, { n: 'IV', stage: 4 }];
  const byCost = (a, b) => (a.cost || 0) - (b.cost || 0) || a.name.localeCompare(b.name);
  const tileHtml = u => `
        <button type="button" class="tile" data-id="${esc(u.id)}" data-rel="">
          ${pic(u)}
          <span><span class="tname"></span><span class="tmeta"></span></span>
          <span class="mark" aria-hidden="true"></span>
        </button>`;
  function buildRoster() {
    let groups;
    if (grouping === 'stage') {
      groups = STAGES.map(s => ({ title: `<span class="roman">${s.n}</span>`, list: units.filter(u => u.stage === s.stage) }));
      const rest = units.filter(u => !STAGES.some(s => s.stage === u.stage));
      if (rest.length) groups.push({ title: esc(t('ui.group.none')), list: rest });
    } else {
      groups = CLASS_ORDER.map(cls => ({ title: esc(t('ui.class.' + cls)), list: units.filter(u => u.cls === cls) }));
    }
    roster.innerHTML = groups.filter(g => g.list.length).map(g => {
      const list = g.list.slice().sort(byCost);
      return `<div class="group${list.length > 10 ? ' wide' : ''}"><h2 class="group-title">${g.title} <span class="count">${list.length}</span></h2>
      <div class="tiles">${list.map(tileHtml).join('')}</div></div>`;
    }).join('');
    tiles = [...roster.querySelectorAll('.tile')];
    tileById = Object.fromEntries(tiles.map(x => [x.dataset.id, x]));
    groupBtns.forEach(b => b.setAttribute('aria-pressed', b.dataset.groupSet === grouping ? 'true' : 'false'));
  }

  function tileMeta(u, f) {
    const parts = [];
    if (u.cost) parts.push('<span class="tc">' + u.cost + '</span>');
    parts.push(targetIcons(f));
    if (f.flies && (u.cls === 'titan' || !u.flies)) parts.push(span(t('ui.tile.flies')));
    if (!f.flies && u.flies) parts.push(span(t('ui.tile.grounded')));
    if ((techsOf[u.id] || []).some(x => active.has(x.key))) parts.push(span('⚙ ' + t('ui.tile.tech'), 'ttech'));
    return parts.join('');
  }
  function updateTiles() {
    tiles.forEach(el => {
      const u = byId[el.dataset.id];
      const name = el.querySelector('.tname');
      name.textContent = nmh(u);
      name.classList.toggle('long', nm(u).length > 13);
      el.querySelector('.tmeta').innerHTML = tileMeta(u, flags(u, active));
    });
  }

  function select(id, opts = {}) {
    const x = byId[id];
    if (!x || (id === current && !opts.force)) return;
    current = id;
    if (opts.save !== false) store.set('sel', id);
    const list = evaluate(x, active);
    const rel = {};
    list.forEach(p => { if (p.status !== 'gone') rel[p.id] = p; });
    relMap = rel;
    tiles.forEach(el => {
      const tid = el.dataset.id;
      const p = rel[tid];
      let r = '';
      if (tid === id) r = 'sel';
      else if (p) r = p.dir;
      el.dataset.rel = r;
      el.dataset.tend = p && isTend(p) ? '1' : '';
      el.querySelector('.mark').textContent = MARK[r] || '';
      el.setAttribute('aria-pressed', r === 'sel' ? 'true' : 'false');
    });
    roster.classList.add('focus');
    renderPanel(x, list);
  }

  function renderEmpty() {
    panel.innerHTML = `<div class="empty-state"><h2>${esc(t('ui.empty.title'))}</h2><p>${esc(t(hover ? 'ui.empty.textHover' : 'ui.empty.text'))}</p></div>`;
  }
  function deselect() {
    if (!current) return;
    current = null;
    relMap = {};
    store.set('sel', '');
    tiles.forEach(el => {
      el.dataset.rel = '';
      el.dataset.tend = '';
      el.querySelector('.mark').textContent = '';
      el.setAttribute('aria-pressed', 'false');
    });
    roster.classList.remove('focus');
    hideTip();
    renderEmpty();
  }

  const byLine = p => esc(t('ui.status.by', { tech: tn(p.tech), unit: nm(byId[p.tech.unit]) }));
  function statusLine(p) {
    const wrap = (sym, key, level, extra) => '<span class="rs">' + sym + ' ' + esc(t(key)) + lvl(level) + ' ' + byLine(p) + (extra || '') + '</span>';
    if (p.status === 'gone') return wrap('✕', 'ui.status.gone', p.level);
    if (p.status === 'weak') return wrap('◐', 'ui.status.weak', 'tendenz', p.noteKey && has(p.noteKey) ? ': ' + esc(t(p.noteKey)) : '');
    if (p.status === 'new') return wrap('＋', 'ui.status.new', p.level);
    return '';
  }
  const whyText = p => (has(p.whyKey) ? esc(t(p.whyKey)) : '<em>' + esc(t('ui.sec.noReason')) + '</em>');
  const hintBtn = (key, label) => `<button type="button" class="hint" data-tech="${esc(key)}" title="${esc(t('ui.hint.title'))}">⚙ ${esc(label)}</button>`;

  function rowHtml(p) {
    const u = byId[p.id];
    const hs = hintsFor(p);
    const cls = ['row', p.status === 'gone' ? 'gone' : '', isTend(p) ? 'tend' : ''].join(' ');
    const hints = hs.length
      ? '<div class="hints">' + hs.map(h => hintBtn(h.x.key, t('ui.hint.with', { tech: tn(h.x), unit: nm(byId[h.x.unit]), effect: h.eff }))).join('') + '</div>'
      : '';
    return `<li class="${cls}">
        <button type="button" class="go" data-go="${esc(p.id)}">
          ${pic(u)}
          <span><span class="rn">${esc(nmh(u))}</span><span class="rw">${whyText(p)}</span>${statusLine(p)}</span>
        </button>
        ${hints}
      </li>`;
  }
  function rowList(list, x, dir) {
    const order = { ok: 0, new: 1, weak: 2, gone: 3 };
    const sorted = list.filter(p => p.dir === dir).sort((a, b) => order[a.status] - order[b.status]);
    let html = sorted.length ? '<ul class="rows">' + sorted.map(rowHtml).join('') + '</ul>' : '<p class="empty">' + esc(t('ui.sec.empty')) + '</p>';
    const mb = maybeNew(x, dir, new Set(list.map(p => p.id)));
    if (mb.length) {
      const items = mb.map(m => hintBtn(m.k.key, t('ui.maybe.item', { name: nm(byId[m.id]), tech: tn(m.k), unit: nm(byId[m.k.unit]), why: has(m.whyKey) ? t(m.whyKey) : '' })));
      html += `<div class="maybe"><div class="maybe-title">${esc(t('ui.maybe.title'))}</div><div class="hints" style="padding-left:6px">${items.join('')}</div></div>`;
    }
    return html;
  }

  function techOpt(k) {
    const on = active.has(k.key);
    return `<button type="button" class="tech-opt" data-tech="${esc(k.key)}" aria-pressed="${on}">
        <span class="box" aria-hidden="true">${on ? '✓' : ''}</span>
        <span><span class="tech-name">${esc(tn(k))}</span>${lvl(k.level)}
          <span class="tech-eff">${esc(t('tech.' + k.key + '.effect'))}</span>
          <span class="tech-game">${esc(t('ui.techs.gameText'))} <i>${esc(gameText(k))}</i></span></span>
      </button>`;
  }
  function techSection(x) {
    const ts = techsOf[x.id] || [];
    if (!ts.length) return '';
    return `<div class="sec tech"><h3>⚙ ${esc(t('ui.techs.title'))} <small>${esc(t('ui.techs.hint'))}</small></h3><div class="techs">${ts.map(techOpt).join('')}</div></div>`;
  }

  function quickBtn(p) {
    const u = byId[p.id];
    const why = has(p.whyKey) ? t(p.whyKey) : '';
    return `<button type="button" class="qb${isTend(p) ? ' tend' : ''}" data-go="${esc(p.id)}" title="${esc(nm(u))}: ${esc(why)}" aria-label="${esc(nm(u))}">${pic(u)}</button>`;
  }
  function quickRow(list, dir) {
    const order = { ok: 0, new: 1, weak: 2 };
    const ps = list.filter(p => p.dir === dir && p.status !== 'gone').sort((a, b) => order[a.status] - order[b.status]);
    if (!ps.length) return '';
    const shown = ps.slice(0, 6), rest = ps.length - shown.length;
    const title = dir === 'good' ? '▲ ' + esc(t('ui.quick.buy')) : '▼ ' + esc(t('ui.quick.avoid'));
    const more = rest > 0 ? '<span class="qmore">+' + rest + '</span>' : '';
    return `<div class="quick ${dir}"><span class="qt">${title}</span><span class="qi">${shown.map(quickBtn).join('')}${more}</span></div>`;
  }

  function flyNote(x, f) {
    if (f.src.flies) return ' (' + t(f.flies ? 'ui.meta.fliesTech' : 'ui.meta.groundTech') + ')';
    return x.flies && x.cls === 'titan' ? ' (' + t('ui.meta.flies') + ')' : '';
  }
  function renderPanel(x, list) {
    const f = flags(x, active);
    const meta = [t('ui.class1.' + x.cls) + flyNote(x, f), x.cost ? t('ui.meta.cost', { n: x.cost }) : '', tierText(x), targetLabel(f)].filter(Boolean).join(' · ');
    const a = alt(x);
    const altLine = a && a !== nm(x) ? '<div class="p-alt">EN: ' + esc(a) + '</div>' : '';
    const chips = x.tags && x.tags.length
      ? '<div class="chips">' + x.tags.filter(k => has('tag.' + k)).map(k => span(t('tag.' + k), 'chip')).join('') + '</div>'
      : '';
    const note = has('note.' + x.id) ? '<p class="note"><b>' + esc(t('ui.note.label')) + '</b> ' + esc(t('note.' + x.id)) + '</p>' : '';
    panel.innerHTML = `
      <div class="p-head">${pic(x)}
        <div><h2>${esc(nmh(x))}</h2>${altLine}<div class="p-meta">${esc(meta)}</div></div></div>
      ${quickRow(list, 'good')}${quickRow(list, 'bad')}
      ${chips}
      <div class="sec good"><h3>▲ ${esc(t('ui.sec.good', { name: nm(x) }))} <small>${esc(t('ui.sec.good.hint'))}</small></h3>${rowList(list, x, 'good')}</div>
      <div class="sec bad"><h3>▼ ${esc(t('ui.sec.bad', { name: nm(x) }))} <small>${esc(t('ui.sec.bad.hint'))}</small></h3>${rowList(list, x, 'bad')}</div>
      ${techSection(x)}
      ${note}`;
  }

  function renderTechbar() {
    const on = TECHS.filter(k => active.has(k.key));
    techbar.hidden = !on.length;
    if (!on.length) {
      techbar.innerHTML = '';
      return;
    }
    const chips = on.map(k => `<button type="button" class="tchip" data-tech="${esc(k.key)}" title="${esc(t('ui.techbar.off'))}">${owner(k)}: ${esc(tn(k))} <span class="x" aria-hidden="true">✕</span></button>`);
    techbar.innerHTML = `${esc(t('ui.techbar.active'))}${chips.join('')}
      <button type="button" class="linkbtn" data-clear="1">${esc(t('ui.techbar.clear'))}</button>`;
  }

  function sourceLink(s) {
    let host = s;
    try { host = new URL(s).hostname.replace(/^www\./, ''); } catch {
      // keine gültige URL: Text unverändert anzeigen
    }
    return `<a href="${esc(s)}" target="_blank" rel="noopener">${esc(host)}</a>`;
  }
  function renderFooter() {
    const kbd = s => '<kbd>' + s + '</kbd>';
    const wiki = `<a href="https://mbwiki.dreamhaven.com/units/" target="_blank" rel="noopener">${esc(t('ui.foot.wiki'))}</a>`;
    const src = [...new Set((DATA.sources || []).map(sourceLink))];
    const srcLine = src.length ? '<p>' + esc(t('ui.foot.matchupSources')) + ' ' + src.join(' · ') + '</p>' : '';
    document.getElementById('foot').innerHTML = `
      <p>${esc(t('ui.foot.ratings'))}</p>
      <p><b>${esc(t('ui.foot.techsLabel'))}</b> ${esc(t('ui.foot.techs'))}</p>
      <p>${esc(t('ui.foot.sources')).replace('{wiki}', wiki)} ${esc(t('ui.foot.translation'))}</p>
      <p>${esc(t('ui.foot.usage')).replace('{enter}', kbd('Enter')).replace('{esc}', kbd('Esc'))}</p>
      ${srcLine}
      <p>${esc(t('ui.foot.owner'))}</p>`;
  }

  function refresh() {
    updateTiles();
    renderTechbar();
    if (current) select(current, { force: true, save: false });
    else renderEmpty();
  }
  function toggleTech(key) {
    if (!techByKey[key]) return;
    if (active.has(key)) active.delete(key);
    else active.add(key);
    saveTechs();
    refresh();
  }

  // Suche findet Namen in allen Sprachen
  function matches() {
    const s = q.value.trim().toLowerCase();
    return tiles.filter(el => {
      const hit = !s || byId[el.dataset.id].search.includes(s);
      el.classList.toggle('dim', !hit);
      return hit;
    });
  }

  // ---------- Einstellungen ----------
  langSel.innerHTML = LANGS.map(l => `<option value="${esc(l.code)}" lang="${esc(l.code)}">${esc(l.name)}</option>`).join('');
  function applyLang(next) {
    lang = STR[next] ? next : lang;
    store.set('lang', lang);
    langSel.value = lang;
    applyStatic();
    buildRoster();
    matches();
    refresh();
  }
  langSel.addEventListener('change', () => {
    applyLang(langSel.value);
    setUrlLang();
  });

  function setGrouping(mode) {
    grouping = mode === 'stage' ? 'stage' : 'class';
    store.set('group', grouping);
    buildRoster();
    matches();
    refresh();
  }
  groupBtns.forEach(b => b.addEventListener('click', () => setGrouping(b.dataset.groupSet)));

  // Hinweis an der Kachel: Begründung des Konters (nur ohne Hover-Modus)
  function hideTip() { tip.hidden = true; }
  function tipContent(u) {
    const p = relMap[u.id];
    const x = current && byId[current];
    if (p && x) {
      const head = p.dir === 'good' ? '▲ ' + t('ui.tip.counters', { a: nm(u), b: nm(x) }) : '▼ ' + t('ui.tip.counters', { a: nm(x), b: nm(u) });
      const why = has(p.whyKey) ? esc(t(p.whyKey)) : '';
      return { cls: 'tip ' + p.dir, html: `<b>${esc(head)}</b><span class="tw">${why}</span>${p.status === 'ok' ? '' : statusLine(p)}` };
    }
    if (alt(u) && alt(u) !== nm(u)) return { cls: 'tip', html: `<b>${esc(nm(u))}</b><span class="tw">EN: ${esc(alt(u))}</span>` };
    return null;
  }
  function showTip(el) {
    const c = tipContent(byId[el.dataset.id]);
    if (!c) {
      hideTip();
      return;
    }
    tip.className = c.cls;
    tip.innerHTML = c.html;
    tip.hidden = false;
    const r = el.getBoundingClientRect();
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    const left = Math.max(8, Math.min(win.innerWidth - tw - 8, r.left + r.width / 2 - tw / 2));
    let top = r.top - th - 8;
    if (top < 8) top = r.bottom + 8;
    tip.style.left = left + 'px';
    tip.style.top = top + 'px';
  }

  // Einfache Umschalter, die ein Attribut am Wurzelelement setzen
  function setter(key, attr, buttons, dataKey, valid, fallback) {
    const apply = v => {
      const val = valid.includes(v) ? v : fallback;
      document.documentElement.setAttribute(attr, val);
      store.set(key, val);
      buttons.forEach(b => b.setAttribute('aria-pressed', b.dataset[dataKey] === val ? 'true' : 'false'));
      hideTip();
    };
    buttons.forEach(b => b.addEventListener('click', () => apply(b.dataset[dataKey])));
    apply(store.get(key));
  }
  setter('theme', 'data-mbk-theme', themeBtns, 'themeSet', ['dark', 'light'], 'dark');
  setter('size', 'data-mbk-size', sizeBtns, 'sizeSet', ['normal', 'large'], 'normal');
  setter('cb', 'data-mbk-cb', cbBtns, 'cbSet', ['0', '1', '2'], '0');
  setter('sidebar', 'data-mbk-sidebar', sideBtns, 'sidebarSet', ['on', 'off'], 'on');

  panel.addEventListener('click', e => {
    const tb = e.target.closest('[data-tech]');
    if (tb) {
      toggleTech(tb.dataset.tech);
      return;
    }
    const b = e.target.closest('[data-go]');
    if (b) {
      select(b.dataset.go);
      tileById[b.dataset.go]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  });
  techbar.addEventListener('click', e => {
    if (e.target.closest('[data-clear]')) {
      active.clear();
      saveTechs();
      refresh();
      return;
    }
    const tb = e.target.closest('[data-tech]');
    if (tb) toggleTech(tb.dataset.tech);
  });
  roster.addEventListener('click', e => {
    const el = e.target.closest('.tile');
    if (el) select(el.dataset.id);
  });

  // Hover-Modus: Auswahl folgt dem Mauszeiger und bleibt stehen, wenn die Maus das Raster verlässt
  function setHover(on) {
    hover = on;
    hoverBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    store.set('hover', on ? '1' : '0');
    if (!current) renderEmpty();
  }
  hoverBtn.addEventListener('click', () => setHover(!hover));
  roster.addEventListener('pointerover', e => {
    if (e.pointerType === 'touch') return;
    const el = e.target.closest('.tile');
    if (!hover) {
      if (el) showTip(el);
      else hideTip();
      return;
    }
    if (!el) return;
    win.clearTimeout(hoverTimer);
    hoverTimer = win.setTimeout(() => select(el.dataset.id), 45);
  });
  roster.addEventListener('pointerleave', () => {
    win.clearTimeout(hoverTimer);
    hideTip();
  });
  win.addEventListener('scroll', hideTip, { passive: true });

  // Klick ins Leere hebt die Auswahl auf; ein offenes Ansicht-Menü schließt sich zuerst
  document.addEventListener('click', e => {
    if (menu.open && !e.target.closest('.menu')) {
      menu.open = false;
      return;
    }
    if (e.target.closest('.tile, .panel, .menu, .techbar, .info, button, a, input, select, label, summary')) return;
    deselect();
  });

  q.addEventListener('input', () => {
    const m = matches();
    if (q.value.trim() && m.length === 1) select(m[0].dataset.id);
  });
  q.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      const m = matches();
      if (m[0]) select(m[0].dataset.id);
      q.select();
    }
    if (e.key === 'Escape') {
      q.value = '';
      matches();
      q.blur();
    }
  });
  document.addEventListener('keydown', e => {
    if (e.target === q || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (e.key === 'Escape') {
      if (menu.open) menu.open = false;
      else deselect();
      return;
    }
    if (e.key === '/') {
      e.preventDefault();
      q.focus();
      q.select();
      return;
    }
    if (e.key.length === 1 && /\p{L}/u.test(e.key)) {
      // der Buchstabe landet danach im Suchfeld
      q.focus();
      q.value = '';
    }
  });

  // Start: Sprache anwenden, zuletzt gewählte Einheit, bewusst leere Auswahl bleibt leer
  setHover(hover);
  applyLang(lang);
  const startId = store.get('sel');
  if (startId === '') renderEmpty();
  else select(byId[startId] ? startId : (tiles[0] && tiles[0].dataset.id), { save: false });
});
