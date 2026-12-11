import json
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent


class WebVersionTests(unittest.TestCase):
    """Comprueba la versión para navegador (index.html en la raíz, para GitHub Pages)."""

    def setUp(self):
        self.html = (ROOT / 'index.html').read_text(encoding='utf-8')
        self.js = (ROOT / 'web' / 'navegador.js').read_text(encoding='utf-8')

    def test_local_references_exist(self):
        refs = re.findall(r'(?:href|src)="([^"#:]+)"', self.html)
        self.assertTrue(refs)
        for ref in refs:
            self.assertFalse(ref.startswith('/'), f'{ref} debe ser relativa para funcionar en /BINGO/')
            self.assertTrue((ROOT / ref).is_file(), ref)

    def test_script_uses_existing_elements(self):
        ids = set(re.findall(r'\bid="([^"]+)"', self.html))
        used = set(re.findall(r"\$\('([^']+)'\)", self.js))
        self.assertTrue(used)
        self.assertEqual(sorted(used - ids), [])

    def test_catalog_is_served_from_the_root(self):
        self.assertIn("fetch('catalog.json'", self.js)
        catalog = json.loads((ROOT / 'catalog.json').read_text(encoding='utf-8'))
        self.assertEqual([s['number'] for s in catalog], list(range(1, 51)))

    def test_pages_skips_jekyll(self):
        self.assertTrue((ROOT / '.nojekyll').is_file())


if __name__ == '__main__':
    unittest.main()
