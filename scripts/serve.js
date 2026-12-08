// Lokale Vorschau: liefert eine HTML-Datei unter http://127.0.0.1:4317 aus.
// node scripts/serve.js index.html
const http = require('http');
const fs = require('fs');

function createServer(file) {
  return http.createServer((req, res) => {
    const stream = fs.createReadStream(file);
    stream.on('open', () => {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      stream.pipe(res);
    });
    // fehlende oder unlesbare Datei: Fehlerseite statt hängender Anfrage
    stream.on('error', () => {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Datei nicht gefunden: ' + file);
    });
  });
}

function main({ argv = process.argv, port = 4317, log = console.log } = {}) {
  if (!argv[2]) {
    log('Aufruf: node scripts/serve.js <datei.html>');
    return null;
  }
  const server = createServer(argv[2]);
  server.listen(port, '127.0.0.1', () => log(`Vorschau: http://127.0.0.1:${server.address().port}`));
  return server;
}

/* node:coverage ignore next */
if (require.main === module) main();
module.exports = { createServer, main };
