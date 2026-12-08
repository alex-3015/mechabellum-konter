// Liest Einheiten-, Tech- und Tag-Texte in allen 11 Spielsprachen aus resources.assets.
// node scripts/extract/gametexts.js <resources.assets> <out.json>
// Unity-String: int32-Länge + UTF-8, auf 4 Byte ausgerichtet. Nach dem Schlüssel: int32 0, int32 Anzahl, dann die Texte.
const fs = require('fs');
// Spaltenreihenfolge der Spiel-Lokalisierung (aus der Sprachliste in den Spieldateien abgeleitet)
const LANGS = ['en', 'zh-CN', 'ru', 'fr', 'de', 'es', 'ko', 'ja', 'zh-TW', 'es-419', 'pl'];
const PREFIX = Buffer.from('ConfigData/');
const WANTED = /^ConfigData\/(MechData|TagData|[A-Za-z]*Tech[A-Za-z]*Data)\/(name|description)_\d+$/;
const align4 = n => Math.ceil(n / 4) * 4;

// Liest die Texte eines Eintrags ab Position p; null, wenn eine Länge unplausibel ist oder über das Dateiende reicht
function readValues(buf, start, count) {
  const vals = {};
  let p = start;
  for (let i = 0; i < count; i++) {
    if (p + 4 > buf.length) return null;
    const len = buf.readInt32LE(p);
    if (len < 0 || len > 4000 || p + 4 + len > buf.length) return null;
    vals[LANGS[i]] = buf.toString('utf8', p + 4, p + 4 + len);
    p = align4(p + 4 + len);
  }
  return vals;
}

function parse(buf) {
  const texts = {};
  let pos = buf.indexOf(PREFIX, 4);
  while (pos !== -1) {
    const klen = buf.readInt32LE(pos - 4);
    const key = klen >= 12 && klen <= 120 ? buf.toString('utf8', pos, pos + klen) : '';
    const p = align4(pos + klen);
    if (WANTED.test(key) && p + 8 <= buf.length) {
      const count = buf.readInt32LE(p + 4);
      const vals = count === LANGS.length ? readValues(buf, p + 8, count) : null;
      const k = key.replace('ConfigData/', '');
      if (vals && !texts[k]) texts[k] = vals;
    }
    pos = buf.indexOf(PREFIX, pos + PREFIX.length);
  }
  return { langs: LANGS, texts };
}

function main({ argv = process.argv, log = console.log } = {}) {
  const [src, out] = argv.slice(2);
  const result = parse(fs.readFileSync(src));
  fs.writeFileSync(out, JSON.stringify(result, null, 1));
  log('Texte:', Object.keys(result.texts).length, '| Sprachen:', LANGS.join(', '));
}

/* node:coverage ignore next */
if (require.main === module) main();
module.exports = { LANGS, parse, main };
