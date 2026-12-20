import json
import os
import re
import shutil
import socket
import subprocess
import tempfile
import time
import unicodedata
import unittest
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent
# Páginas estáticas que se publican en GitHub Pages.
PAGES = ['index.html', 'cartones.html', 'navidad/index.html', 'juegos/index.html', 'juegos/conoces/index.html',
         'juegos/quien/index.html', 'juegos/reto/index.html', 'juegos/intro/index.html', 'juegos/cena/index.html',
         'juegos/amigo/index.html', 'juegos/campanadas/index.html', 'carton/index.html', 'tu-bingo/index.html']
GAMES = ['conoces', 'quien', 'reto', 'intro', 'cena', 'amigo', 'campanadas']


class WebVersionTests(unittest.TestCase):
    """Comprueba la versión para navegador (index.html en la raíz, para GitHub Pages)."""

    def setUp(self):
        self.html = (ROOT / 'index.html').read_text(encoding='utf-8')
        self.js = (ROOT / 'web' / 'navegador.js').read_text(encoding='utf-8')

    def test_local_references_exist(self):
        for page in PAGES:
            path = ROOT / page
            self.assertTrue(path.is_file(), page)
            html = path.read_text(encoding='utf-8')
            refs = re.findall(r'(?:href|src)="([^"#:?]+)"', html)
            self.assertTrue(refs, page)
            for ref in refs:
                self.assertFalse(ref.startswith('/'), f'{page}: {ref} debe ser relativa para funcionar en /BINGO/')
                target = (path.parent / ref)
                if ref.endswith('/'):
                    target = target / 'index.html'
                self.assertTrue(target.is_file(), f'{page}: {ref}')

    def test_script_uses_existing_elements(self):
        ids = set(re.findall(r'\bid="([^"]+)"', self.html))
        used = set(re.findall(r"\$\('([^']+)'\)", self.js))
        self.assertTrue(used)
        self.assertEqual(sorted(used - ids), [])

    def test_card_generator_uses_existing_elements(self):
        html = (ROOT / 'cartones.html').read_text(encoding='utf-8')
        js = (ROOT / 'web' / 'cartones.js').read_text(encoding='utf-8')
        ids = set(re.findall(r'\bid="([^"]+)"', html))
        used = set(re.findall(r"\$\('([^']+)'\)", js))
        self.assertTrue(used)
        self.assertEqual(sorted(used - ids), [])

    def test_mobile_card_uses_existing_elements(self):
        html = (ROOT / 'carton' / 'index.html').read_text(encoding='utf-8')
        js = (ROOT / 'web' / 'carton.js').read_text(encoding='utf-8')
        ids = set(re.findall(r'\bid="([^"]+)"', html))
        used = set(re.findall(r"\$\('([^']+)'\)", js))
        self.assertTrue(used)
        self.assertEqual(sorted(used - ids), [])
        # El cartón del móvil se calcula igual que el impreso: mismo núcleo y mismas ediciones
        self.assertIn('../web/cartones-core.js', html)
        self.assertIn('../web/ediciones.js', html)
        self.assertIn('noindex', html)

    def test_card_generator_qr_opens_the_mobile_card(self):
        js = (ROOT / 'web' / 'cartones.js').read_text(encoding='utf-8')
        self.assertIn("'carton/?c='", js)
        self.assertIn('https://cantalinea.es/', js)

    def test_every_edition_has_a_full_catalog(self):
        self.assertIn('fetch(EDICION.catalogo', self.js)
        editions = (ROOT / 'web' / 'ediciones.js').read_text(encoding='utf-8')
        catalogs = re.findall(r"catalogo: '([^']+)'", editions)
        letters = re.findall(r"letra: '([A-Z])'", editions)
        self.assertIn('catalog.json', catalogs)
        self.assertIn('catalogos/navidad.json', catalogs)
        self.assertIn('catalogos/nochevieja.json', catalogs)
        self.assertIn('catalogos/reyes.json', catalogs)
        self.assertEqual(len(letters), len(set(letters)), 'cada edición necesita una letra distinta')
        for name in catalogs:
            catalog = json.loads((ROOT / name).read_text(encoding='utf-8'))
            self.assertEqual([s['number'] for s in catalog], list(range(1, 51)), name)
            for song in catalog:
                self.assertTrue(song['title'].strip() and song['artist'].strip(), f'{name}: {song}')
            titles = [s['title'].casefold() for s in catalog]
            self.assertEqual(len(titles), len(set(titles)), f'{name}: títulos repetidos')

    def test_built_in_melodies_are_traditional_and_fit_their_bars(self):
        """Las melodías incluidas (web/melodias.js) solo son canciones tradicionales del catálogo y
        cada compás dura lo que dice su compás (la anacrusa y el último compás suman uno)."""
        text = (ROOT / 'web' / 'melodias.js').read_text(encoding='utf-8')
        melodies = json.loads(re.search(r'window\.bingoMelodias = (\{.*\});', text, re.S).group(1))
        self.assertTrue(melodies)
        for script in ('web/melodias.js', 'web/sintetizador.js'):
            self.assertLess(self.html.index(script), self.html.index('web/navegador.js'), script)
        def norm(title):  # igual que norm() en web/navegador.js
            plain = ''.join(c for c in unicodedata.normalize('NFD', title) if unicodedata.category(c) != 'Mn')
            return re.sub(r'[^a-z0-9]', '', plain.lower())
        traditional = {}
        for name in ['catalog.json', 'catalogos/navidad.json', 'catalogos/nochevieja.json', 'catalogos/reyes.json']:
            for song in json.loads((ROOT / name).read_text(encoding='utf-8')):
                traditional.setdefault(norm(song['title']), set()).add(song['artist'])
        note = re.compile(r'^(?:R|[A-G][#b]?[0-8])/(\d*\.?\d+)$')
        chord = re.compile(r'^[A-G][#b]?(?:m7|m|7|dim)?(?:/(\d*\.?\d+))?$')
        for key, mel in melodies.items():
            self.assertEqual(traditional.get(key), {'Tradicional'}, f'{key}: debe ser una canción tradicional del catálogo')
            self.assertIn(mel['estilo'], {'marcha', 'vals', 'seisocho', 'nana', 'himno'}, key)
            self.assertTrue(60 <= mel['tempo'] <= 200 and 1 <= mel.get('repetir', 1) <= 4, key)
            bars = [b.split() for b in mel['notas'].split('|')]
            beats = mel['compas']
            lengths, measures = [], []  # lo que suman las notas y lo que mide cada compás
            for bar in bars:
                measure = re.fullmatch(r'\[(\d*\.?\d+)\]', bar[0]) if bar else None
                if measure:  # cambio de compás: «[3] D5/1 C5/1 B4/1»
                    bar = bar[1:]
                measures.append(float(measure.group(1)) if measure else beats)
                self.assertTrue(bar, key)
                for token in bar:
                    self.assertRegex(token, note, key)
                lengths.append(sum(float(note.match(t).group(1)) for t in bar))
            for i, length in enumerate(lengths[1:-1], start=2):
                self.assertAlmostEqual(length, measures[i - 1], msg=f'{key}: compás {i}')
            first, last = lengths[0], lengths[-1]
            self.assertAlmostEqual(first + last if first < measures[0] else last, measures[0] if first < measures[0] else measures[-1], msg=f'{key}: anacrusa y final')
            chords = mel['acordes'].split()
            self.assertEqual(len(chords), len(bars), f'{key}: un acorde (o «-») por compás')
            for i, (group, measure) in enumerate(zip(chords, measures), start=1):
                if group == '-':
                    continue
                parts = group.split(',')
                for part in parts:
                    self.assertRegex(part, chord, f'{key}: compás {i}')
                fixed = sum(float(chord.match(p).group(1) or 0) for p in parts)
                free = sum(1 for p in parts if not chord.match(p).group(1))
                self.assertTrue(fixed <= measure + 1e-9 and (free or abs(fixed - measure) < 1e-9), f'{key}: compás {i}')
        self.assertIn('sonidoDe(track.number)', self.js)

    def test_no_public_page_links_to_the_card_generator(self):
        # El generador es la herramienta del vendedor: si una página pública lo enlaza,
        # cualquiera se hace gratis los cartones personalizados que se venden. «Tu bingo»
        # (adonde lleva el pago) sí lo abre, en modo cliente, y ninguna página pública la enlaza.
        for page in PAGES:
            if page in ('cartones.html', 'tu-bingo/index.html'):
                continue
            html = (ROOT / page).read_text(encoding='utf-8')
            self.assertNotIn('cartones.html', html, page)
            self.assertNotIn('tu-bingo', html, page)
        for page in ('cartones.html', 'tu-bingo/index.html'):
            self.assertIn('noindex', (ROOT / page).read_text(encoding='utf-8'), page)

    def test_customer_page_uses_existing_elements_and_known_plans(self):
        html = (ROOT / 'tu-bingo' / 'index.html').read_text(encoding='utf-8')
        js = (ROOT / 'web' / 'tu-bingo.js').read_text(encoding='utf-8')
        ids = set(re.findall(r'\bid="([^"]+)"', html))
        used = set(re.findall(r"\$\('([^']+)'\)", js))
        self.assertTrue(used)
        self.assertEqual(sorted(used - ids), [])
        # Cada plan que se compra en la página de venta tiene su enlace de pago y su contenido en «Tu bingo»
        planes = set(re.findall(r'^  (\w+): \{nombre:', (ROOT / 'web' / 'planes.js').read_text(encoding='utf-8'), re.M))
        pagos = set(re.findall(r'^    (\w+): \'\'', (ROOT / 'navidad' / 'tienda.js').read_text(encoding='utf-8'), re.M))
        venta = set(re.findall(r'data-plan="(\w+)"', (ROOT / 'navidad' / 'index.html').read_text(encoding='utf-8')))
        self.assertEqual(planes, {'familia', 'packfiestas', 'fiesta', 'empresa'})
        self.assertEqual(pagos, venta)
        self.assertEqual(venta - planes, {'medida'})
        for script in ('../web/planes.js', '../web/cartones-core.js', '../web/qr.js', '../web/vendor/qrcode.js'):
            self.assertIn(script, html)
        self.assertIn('web/planes.js', (ROOT / 'cartones.html').read_text(encoding='utf-8'))

    def test_card_generator_loads_qr_library(self):
        html = (ROOT / 'cartones.html').read_text(encoding='utf-8')
        self.assertIn('web/vendor/qrcode.js', html)
        lib = (ROOT / 'web' / 'vendor' / 'qrcode.js').read_text(encoding='utf-8')
        self.assertIn('MIT license', lib)

    def test_sales_page_plans_have_payment_slots(self):
        html = (ROOT / 'navidad' / 'index.html').read_text(encoding='utf-8')
        shop = (ROOT / 'navidad' / 'tienda.js').read_text(encoding='utf-8')
        landing = (ROOT / 'navidad' / 'landing.js').read_text(encoding='utf-8')
        for plan in set(re.findall(r'data-plan="([a-z]+)"', html)):
            self.assertRegex(shop, rf'\b{plan}:', plan)
            self.assertRegex(landing, rf'\b{plan}:', plan)

    def test_sales_page_lists_the_songs_of_each_catalog(self):
        # Cada tarjeta de «Ediciones» enseña sus 50 canciones; «♪» marca las que suenan en la demo
        # con su melodía incluida (web/melodias.js). Si cambia un catálogo, hay que cambiar también su lista.
        import html as html_lib
        page = (ROOT / 'navidad' / 'index.html').read_text(encoding='utf-8')
        text = (ROOT / 'web' / 'melodias.js').read_text(encoding='utf-8')
        melodies = json.loads(re.search(r'window\.bingoMelodias = (\{.*\});', text, re.S).group(1))
        def norm(title):  # igual que norm() en web/navegador.js
            plain = ''.join(c for c in unicodedata.normalize('NFD', title) if unicodedata.category(c) != 'Mn')
            return re.sub(r'[^a-z0-9]', '', plain.lower())
        for edition in ('navidad', 'nochevieja', 'reyes'):
            block = re.search(rf'<details class="lista-canciones" data-edicion="{edition}">.*?</details>', page, re.S)
            self.assertIsNotNone(block, edition)
            items = re.findall(r'<li>([^<]*)<span>[^<]*</span>(.*?)</li>', block.group(0))
            catalog = json.loads((ROOT / 'catalogos' / f'{edition}.json').read_text(encoding='utf-8'))
            self.assertEqual([html_lib.unescape(t).strip() for t, _ in items], [s['title'] for s in catalog], edition)
            for (title, mark), song in zip(items, catalog):
                self.assertEqual('♪' in mark, norm(song['title']) in melodies, f'{edition}: {title}')

    def test_quiz_uses_existing_elements(self):
        html = (ROOT / 'juegos' / 'conoces' / 'index.html').read_text(encoding='utf-8')
        js = (ROOT / 'juegos' / 'conoces' / 'conoces.js').read_text(encoding='utf-8')
        ids = set(re.findall(r'\bid="([^"]+)"', html))
        used = set(re.findall(r"\$\('([^']+)'\)", js))
        screens = set(re.findall(r"'(inicio|pregunta|listo|reto|resultado|error)'", js))
        used |= {'pantalla-' + s for s in screens}
        self.assertTrue(used)
        self.assertEqual(sorted(used - ids), [])
        self.assertNotIn('innerHTML', js, 'el nombre llega en el enlace: se escribe siempre como texto')

    def test_quiz_questions_are_valid(self):
        src = (ROOT / 'juegos' / 'conoces' / 'preguntas.js').read_text(encoding='utf-8')
        bank = json.loads(src[src.index('['):src.rindex(']') + 1])
        self.assertGreaterEqual(len(bank), 20)
        ids = [q['id'] for q in bank]
        self.assertEqual(len(ids), len(set(ids)), 'números de pregunta repetidos')
        for q in bank:
            self.assertTrue(1 <= q['id'] <= 255, q)
            self.assertEqual(len(q['op']), 4, q)
            self.assertEqual(len(set(q['op'])), 4, q)
            self.assertIn('{n}', q['el'], q)
            self.assertNotIn('{n}', q['yo'], q)

    def test_games_use_existing_elements(self):
        for game in GAMES:
            html = (ROOT / 'juegos' / game / 'index.html').read_text(encoding='utf-8')
            js = (ROOT / 'juegos' / game / f'{game}.js').read_text(encoding='utf-8')
            ids = set(re.findall(r'\bid="([^"]+)"', html))
            used = set(re.findall(r"\$\('([^']+)'\)", js))
            screens = re.search(r'const pantallas = \[([^\]]+)\]', js)
            self.assertTrue(screens, game)
            used |= {'pantalla-' + s for s in re.findall(r"'([a-z]+)'", screens.group(1))}
            self.assertEqual(sorted(used - ids), [], game)
            self.assertIn('../comun.js', html, game)
            self.assertNotIn('innerHTML', js, f'{game}: los nombres se escriben siempre como texto')
        self.assertNotIn('innerHTML', (ROOT / 'juegos' / 'comun.js').read_text(encoding='utf-8'))

    def bank(self, *parts):
        src = (ROOT / 'juegos').joinpath(*parts).read_text(encoding='utf-8')
        start = min(i for i in (src.find('['), src.find('{')) if i >= 0)
        return json.loads(src[start:max(src.rfind(']'), src.rfind('}')) + 1])

    def test_game_banks_are_valid(self):
        phrases = self.bank('quien', 'frases.js')
        self.assertGreaterEqual(len(phrases), 50)
        self.assertEqual(len(phrases), len(set(phrases)), 'frases repetidas en «¿Quién es más probable?»')
        cards = self.bank('reto', 'cartas.js')
        for level in ('familia', 'atrevido'):
            for kind in ('verdad', 'reto'):
                deck = cards[level][kind]
                self.assertGreaterEqual(len(deck), 15, (level, kind))
                self.assertEqual(len(deck), len(set(deck)), (level, kind))
        dinner = self.bank('cena', 'frases.js')
        self.assertGreaterEqual(len(dinner), 40, 'el bingo de la cena necesita muchas más frases que casillas')
        self.assertEqual(len(dinner), len(set(dinner)), 'frases repetidas en el bingo de la cena')
        self.assertLessEqual(max(map(len, dinner)), 45, 'una frase larga no cabe en la casilla del móvil')

    def test_intro_game_opens_the_bingo_database_the_same_way(self):
        game = (ROOT / 'juegos' / 'intro' / 'intro.js').read_text(encoding='utf-8')
        self.assertIn("indexedDB.open(nombre, 2)", game)
        self.assertRegex(self.js, r"indexedDB\.open\([^,]+, 2\)")
        self.assertIn("STORE = 'canciones', INFO = 'info'", self.js)
        for store, const in (('canciones', 'STORE'), ('info', 'INFO')):
            self.assertIn(f"createObjectStore('{store}', {{keyPath: 'number'}})", game)
            self.assertIn(f"createObjectStore({const}, {{keyPath: 'number'}})", self.js)

    def test_sales_page_3d_scene_has_a_photo_fallback(self):
        html = (ROOT / 'navidad' / 'index.html').read_text(encoding='utf-8')
        landing = (ROOT / 'navidad' / 'landing.js').read_text(encoding='utf-8')
        self.assertIn('data-escena', html)
        # La foto puede llevar una marca de versión (?v=2) para que el navegador no use una copia vieja
        self.assertRegex(html, r'src="img/escena\.jpg(\?v=\d+)?"')
        self.assertIn("import('./escena.js')", landing)
        self.assertIn('webgl2', landing)
        for name in ['escena.jpg', 'bingo-pantalla.jpg', 'carton-a.jpg', 'carton-b.jpg', 'carton-c.jpg']:
            self.assertTrue((ROOT / 'navidad' / 'img' / name).is_file(), name)
        scene = (ROOT / 'navidad' / 'escena.js').read_text(encoding='utf-8')
        self.assertIn('SPDX-License-Identifier: MIT', scene)
        self.assertIn('export{', scene.replace(' ', ''))
        self.assertTrue((ROOT / 'fuentes' / 'escena-navidad.js').is_file())

    def test_pages_skips_jekyll(self):
        self.assertTrue((ROOT / '.nojekyll').is_file())


@unittest.skipUnless(shutil.which('node'), 'hace falta node')
class CartonesUnicosTests(unittest.TestCase):
    """Ningún cartón se repite: ni los impresos (1–300) ni los del móvil (10000 en adelante)."""

    def test_no_two_cards_of_a_series_have_the_same_songs(self):
        script = r'''
        const fs = require('fs'), window = {};
        new Function('window', 'crypto', fs.readFileSync(process.argv[1], 'utf8'))(window, require('crypto').webcrypto);
        const C = window.bingoCartones, fallos = [];
        for (const t of [3, 4, 5]) for (const serie of ['AGL', 'K7Q', 'ZZ2']) {
          const vistos = new Map();
          for (const i of [...Array(300).keys()].map(i => i + 1).concat([...Array(500).keys()].map(i => i + 10000))) {
            const nums = C.numeros('N', t, serie, i, 50);
            if (nums.length !== t * t || nums.join() !== C.numeros('N', t, serie, i, 50).join()) fallos.push(`${t} ${serie} ${i} cambia`);
            const firma = nums.filter(Boolean).sort((a, b) => a - b).join();
            if (vistos.has(firma)) fallos.push(`${t} ${serie} ${i} = ${vistos.get(firma)}`);
            vistos.set(firma, i);
          }
        }
        // Con pocas canciones no caben cartones distintos para todos: no se queda colgado
        C.numeros('N', 3, 'AAA', 200, 10);
        const azar = Array.from({length: 500}, () => C.numeroMovil());
        if (Math.min(...azar) < C.MOVIL.azar || Math.max(...azar) > C.MOVIL.hasta) fallos.push('azar fuera de 50000–99999');
        console.log(JSON.stringify(fallos));
        '''
        salida = subprocess.run(['node', '-e', script, str(ROOT / 'web' / 'cartones-core.js')],
                                capture_output=True, text=True, timeout=60, check=True).stdout
        self.assertEqual(json.loads(salida), [])


@unittest.skipUnless(shutil.which('php'), 'hace falta php')
class ContadorSalaTests(unittest.TestCase):
    """api/carton.php reparte los cartones del móvil en orden, sin repetir, aunque pidan muchos a la vez."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        web = Path(self.tmp.name) / 'web'
        (web / 'api').mkdir(parents=True)
        shutil.copy(ROOT / 'api' / 'carton.php', web / 'api' / 'carton.php')
        with socket.socket() as s:
            s.bind(('127.0.0.1', 0))
            self.port = s.getsockname()[1]
        self.php = subprocess.Popen(['php', '-S', f'127.0.0.1:{self.port}', '-t', str(web)],
                                    env={**os.environ, 'PHP_CLI_SERVER_WORKERS': '4'},
                                    stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(100):
            try:
                socket.create_connection(('127.0.0.1', self.port), timeout=0.2).close()
                break
            except OSError:
                time.sleep(0.05)
        self.datos = Path(self.tmp.name) / 'cantalinea-datos' / 'salas'

    def tearDown(self):
        self.php.terminate()
        self.php.wait(timeout=5)
        self.tmp.cleanup()

    def pide(self, sala, metodo='POST'):
        datos = urllib.parse.urlencode({'sala': sala}).encode() if metodo == 'POST' else None
        req = urllib.request.Request(f'http://127.0.0.1:{self.port}/api/carton.php', data=datos, method=metodo)
        try:
            with urllib.request.urlopen(req, timeout=10) as r:
                return r.status, json.loads(r.read()), r.headers.get('Cache-Control')
        except urllib.error.HTTPError as e:
            return e.code, json.loads(e.read()), None

    def test_hands_out_numbers_in_order_without_repeating(self):
        self.assertEqual(self.pide('n3agl')[:2], (200, {'n': 10000}))
        with ThreadPoolExecutor(max_workers=12) as pool:
            numeros = [r[1]['n'] for r in pool.map(lambda _: self.pide('N3AGL'), range(60))]
        self.assertEqual(sorted(numeros), list(range(10001, 10061)))
        self.assertEqual(self.pide('R5K7Q')[:2], (200, {'n': 10000}))  # cada sala cuenta por su lado
        self.assertEqual(self.pide('N3AGL')[2], 'no-store')
        self.assertEqual((self.datos / 'N3AGL.txt').read_text(), '10061')

    def test_rejects_bad_requests_and_full_rooms(self):
        self.assertEqual(self.pide('N3AGL', 'GET')[0], 405)
        for mala in ['', 'X3AGL', 'N6AGL', 'N3AIO', '../../x', 'N3AGL-12']:
            self.assertEqual(self.pide(mala)[0], 400, mala)
        self.datos.mkdir(parents=True)
        (self.datos / 'V4ZZZ.txt').write_text('49999')
        self.assertEqual(self.pide('V4ZZZ')[0], 409)


if __name__ == '__main__':
    unittest.main()
