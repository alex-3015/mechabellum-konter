// Erzeugt data/icons.json (Bilder als data-URIs) aus icons/<id ohne Unterstriche>.jpg
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

const iconFile = (root, id) => path.join(root, 'icons', id.replace(/_/g, '') + '.jpg');

function collectIcons(root, units) {
  const icons = {};
  const missing = [];
  units.forEach(u => {
    const file = iconFile(root, u.id);
    if (fs.existsSync(file)) icons[u.id] = 'data:image/jpeg;base64,' + fs.readFileSync(file).toString('base64');
    else missing.push(u.id);
  });
  return { icons, missing };
}

function main({ root = ROOT, log = console.log } = {}) {
  const units = JSON.parse(fs.readFileSync(path.join(root, 'data', 'units.json'), 'utf8')).units;
  const { icons, missing } = collectIcons(root, units);
  fs.writeFileSync(path.join(root, 'data', 'icons.json'), JSON.stringify(icons));
  log('Bilder:', Object.keys(icons).length, '| ohne Bild:', missing.join(', ') || '-');
}

/* node:coverage ignore next */
if (require.main === module) main();
module.exports = { collectIcons, main };
