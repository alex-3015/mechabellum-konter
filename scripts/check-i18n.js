// Prüft die Sprachdateien gegen die Regel: Jeder Text existiert in ALLEN Sprachen aus i18n/languages.json.
// node scripts/check-i18n.js            -> Fehler bei fehlenden Sprachen/Texten (für CI und Pull Requests)
// ALLOW_MISSING=1 node scripts/...      -> fehlende Sprachdateien nur als Warnung (nur für lokale Zwischenstände)
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

// Englischer Einheitenname -> Spieltexte der Einheit (alle Sprachen); nur echte Einheiten-IDs
function unitNamesByEnglish(game) {
  const map = {};
  Object.entries(game).forEach(([k, v]) => {
    if (!/^MechData\/name_\d+$/.test(k)) return;
    const n = Number(k.split('_').pop());
    if ((n <= 50 || n === 2001 || n === 2002) && !map[v.en]) map[v.en] = v;
  });
  return map;
}

// Platzhalter eines Textes, sortiert, als Vergleichsschlüssel
const placeholders = s => (String(s).match(/\{[^{}]+\}/g) || []).sort().join('|');

// Alle Text-Schlüssel, die die Daten verlangen (Konter, Tags, Techs)
function neededKeys(units, cfg) {
  const needed = new Set();
  units.forEach(u => {
    u.strong.forEach(r => needed.add(`why.s.${u.id}.${r.id}`));
    u.weak.forEach(r => needed.add(`why.w.${u.id}.${r.id}`));
    (u.tags || []).forEach(t => needed.add('tag.' + t));
  });
  cfg.forEach(c => {
    needed.add(`tech.${c.key}.effect`);
    (c.add || []).forEach(r => needed.add(`tech.${c.key}.add.${r.a}.${r.b}`));
    (c.weaken || []).forEach(r => needed.add(`tech.${c.key}.weaken.${r.a}.${r.b}`));
  });
  return needed;
}

// Eine Sprachdatei gegen die Quellsprache prüfen
function checkLanguage(ctx, code, x) {
  const { src, source, unitIds, techrefs, units, en2loc, errors, warnings } = ctx;
  const keys = Object.keys(src);
  keys.forEach(k => { if (!(k in x)) errors.push(`${code}.json: Text fehlt: ${k}`); });
  Object.keys(x).forEach(k => { if (!(k in src)) errors.push(`${code}.json: Schlüssel gibt es in ${source}.json nicht: ${k}`); });
  keys.forEach(k => {
    if (!(k in x)) return;
    if (!String(x[k]).trim()) errors.push(`${code}.json: leerer Text: ${k}`);
    if (placeholders(src[k]) !== placeholders(x[k])) errors.push(`${code}.json: Platzhalter weichen ab bei ${k}: ${placeholders(src[k]) || '-'} ≠ ${placeholders(x[k]) || '-'}`);
  });
  // Platzhalter verweisen auf existierende Einheiten/Techs
  Object.entries(x).forEach(([k, v]) => {
    for (const m of String(v).matchAll(/\{u:([^{}]+)\}/g)) if (!unitIds.has(m[1])) errors.push(`${code}.json: unbekannte Einheit ${m[0]} in ${k}`);
    for (const m of String(v).matchAll(/\{t:([^{}]+)\}/g)) if (!techrefs[m[1]]) errors.push(`${code}.json: unbekannte Tech ${m[0]} in ${k}`);
  });
  // Einheitennamen gehören in Platzhalter: englischer Name im Fließtext einer anderen Sprache ist verdächtig
  if (code === 'en') return;
  units.forEach(u => {
    const loc = en2loc[u.name];
    if (!loc || loc[code] === u.name) return;
    const re = new RegExp('(^|[^\\p{L}])' + u.name.replace(/ /g, '\\s') + '(?![\\p{L}])', 'u');
    Object.entries(x).forEach(([k, v]) => { if (re.test(v)) warnings.push(`${code}.json: englischer Einheitenname "${u.name}" direkt im Text ${k} – {u:${u.id}} verwenden`); });
  });
}

function check({ allowMissing = false, root = ROOT } = {}) {
  const R = (...p) => path.join(root, ...p);
  const readJson = (...p) => JSON.parse(fs.readFileSync(R(...p), 'utf8'));
  const errors = [], warnings = [];
  const languages = readJson('i18n', 'languages.json');
  const source = (languages.find(l => l.source) || {}).code;
  if (!source) errors.push('languages.json: keine Quellsprache ("source": true) definiert');
  const load = code => {
    const f = R('i18n', code + '.json');
    if (!fs.existsSync(f)) return null;
    try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) {
      errors.push(`${code}.json: kein gültiges JSON (${e.message})`);
      return null;
    }
  };
  const src = load(source) || {};
  const units = readJson('data', 'units.json').units;
  const unitIds = new Set(units.map(u => u.id));
  const techrefs = readJson('data', 'techrefs.json');
  const cfg = require(R('data', 'techs.config.js'));
  const game = readJson('data', 'gametexts.json').texts;

  // 1. Quellsprache deckt alle Inhalte ab (jede Konter-Beziehung, jeder Tag, jede Tech) und hat keine verwaisten Texte
  const needed = neededKeys(units, cfg);
  needed.forEach(k => { if (!(k in src)) errors.push(`${source}.json: Text fehlt für ${k}`); });
  Object.keys(src).forEach(k => {
    if (/^(why|tag|tech)\./.test(k) && !needed.has(k)) errors.push(`${source}.json: verwaister Text ${k} (gehört zu keinem Datensatz)`);
    if (/^note\./.test(k) && !unitIds.has(k.slice(5))) errors.push(`${source}.json: Hinweis für unbekannte Einheit ${k}`);
  });

  // 2. Jede Sprache hat exakt dieselben Schlüssel, Platzhalter und keine leeren Texte
  const ctx = { src, source, unitIds, techrefs, units, en2loc: unitNamesByEnglish(game), errors, warnings };
  languages.forEach(({ code }) => {
    const x = code === source ? src : load(code);
    if (x) checkLanguage(ctx, code, x);
    else (allowMissing ? warnings : errors).push(`${code}.json fehlt (Regel: jede Sprache aus languages.json braucht alle Texte)`);
  });
  return { errors, warnings, languages, source };
}

function main({ env = process.env, root = ROOT, log = console.log, exit = process.exit } = {}) {
  const { errors, warnings } = check({ allowMissing: !!env.ALLOW_MISSING, root });
  warnings.forEach(w => log('Warnung:', w));
  errors.forEach(e => log('FEHLER:', e));
  log(errors.length ? `${errors.length} Fehler, ${warnings.length} Warnungen` : `Sprachen ok (${warnings.length} Warnungen)`);
  exit(errors.length ? 1 : 0);
}

/* node:coverage ignore next */
if (require.main === module) main();
module.exports = { check, main, unitNamesByEnglish, placeholders };
