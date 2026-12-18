// Fotografía las siete escenas de fuentes/estudio-juegos.js y guarda juegos/img/<juego>.jpg (1200×750).
// Necesita Playwright con Chromium (npm i -D playwright && npx playwright install chromium) y «npm run estudio» antes.
// Uso: node fuentes/fotos-juegos.js [amigo,cena,...]
const {chromium} = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const raiz = path.join(__dirname, '..');
const juegos = (process.argv[2] || 'amigo,cena,quien,reto,intro,conoces,campanadas').split(',');
const tipos = {'.html': 'text/html', '.js': 'text/javascript'};
const servidor = http.createServer((pet, res) => {
  const f = path.join(raiz, decodeURIComponent(new URL(pet.url, 'http://x').pathname));
  if (!f.startsWith(path.join(raiz, 'fuentes')) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, {'Content-Type': tipos[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(res);
});
servidor.listen(0, '127.0.0.1', async () => {
  const puerto = servidor.address().port;
  // SwiftShader da el mismo resultado en cualquier equipo, tenga o no tarjeta gráfica
  const nav = await chromium.launch({args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
  for (const j of juegos) {
    const p = await nav.newPage({viewport: {width: 2400, height: 1500}, deviceScaleFactor: 1});
    await p.goto(`http://127.0.0.1:${puerto}/fuentes/estudio-juegos.html?juego=${j}&w=2400&h=1500`);
    await p.waitForFunction(() => window.listo, null, {timeout: 600000});
    const error = await p.evaluate(() => window.error);
    if (error) { console.error(j, error); process.exitCode = 1; continue; }
    // Se dibuja al doble y se reduce a la mitad en dos pasos: bordes y letras quedan finos
    const datos = await p.evaluate(() => {
      const origen = document.querySelector('canvas');
      const medio = Object.assign(document.createElement('canvas'), {width: 1800, height: 1125}), fin = Object.assign(document.createElement('canvas'), {width: 1200, height: 750});
      for (const [c, de] of [[medio, origen], [fin, medio]]) { const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(de, 0, 0, c.width, c.height); }
      return fin.toDataURL('image/jpeg', 0.82).split(',')[1];
    });
    fs.writeFileSync(path.join(raiz, 'juegos', 'img', j + '.jpg'), Buffer.from(datos, 'base64'));
    console.log(j, 'ok');
    await p.close();
  }
  await nav.close(); servidor.close();
});
