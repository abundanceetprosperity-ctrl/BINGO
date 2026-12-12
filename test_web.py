import json
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent
# Páginas estáticas que se publican en GitHub Pages.
PAGES = ['index.html', 'cartones.html', 'navidad/index.html', 'juegos/index.html', 'juegos/conoces/index.html']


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

    def test_pages_skips_jekyll(self):
        self.assertTrue((ROOT / '.nojekyll').is_file())


if __name__ == '__main__':
    unittest.main()
