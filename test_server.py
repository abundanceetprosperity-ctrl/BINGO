import io
import json
import tempfile
import threading
import unittest
import urllib.request
import urllib.error
import wave
from pathlib import Path
from server import Store, Handler, ThreadingHTTPServer


class BingoTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.music = self.root / 'music'
        self.music.mkdir()
        for n in range(1, 26):
            (self.music / f'{n:02d} - Test.mp3').write_bytes(b'ID3' + bytes(range(256)) * 4)
        self.store = Store(self.music, self.root / 'data')

    def tearDown(self):
        self.tmp.cleanup()

    def cmd(self, action, **kwargs):
        return self.store.command(dict(action=action, gameId=self.store.state['id'], **kwargs))

    def test_draw_not_counted_until_playing(self):
        self.cmd('next')
        self.assertEqual(self.store.state['history'], [])
        n = self.store.state['current']
        self.cmd('heard', number=n)
        self.cmd('heard', number=n)
        self.assertEqual(len(self.store.state['history']), 1)

    def test_first_install_without_music_folder(self):
        fresh = Store(self.root / 'new' / 'music', self.root / 'new' / 'data')
        self.assertTrue(fresh.music.is_dir())
        self.assertEqual(len(fresh.snapshot()['tracks']), 50)
        self.assertFalse(any(t['available'] for t in fresh.snapshot()['tracks']))
        with self.assertRaises(ValueError):
            fresh.command(dict(action='next', gameId=fresh.state['id']))

    def test_no_repetition_and_exhaustion(self):
        seen = []
        for _ in range(25):
            self.cmd('next')
            n = self.store.state['current']
            self.assertNotIn(n, seen)
            seen.append(n)
            self.cmd('heard', number=n)
        self.assertEqual(set(seen), set(range(1, 26)))
        with self.assertRaises(ValueError):
            self.cmd('next')

    def test_restart_and_archive(self):
        self.cmd('next')
        self.cmd('heard', number=self.store.state['current'])
        old = json.loads(json.dumps(self.store.state))
        reopened = Store(self.music, self.root / 'data')
        self.assertEqual(old, reopened.state)
        self.cmd('new')
        self.assertEqual(self.store.state['history'], [])
        self.assertNotEqual(self.store.state['id'], old['id'])
        archived = json.loads((self.root / 'data' / 'partidas' / (old['id'] + '.json')).read_text(encoding='utf-8'))
        self.assertEqual(archived, old)

    def test_stale_session_and_wrong_track_rejected(self):
        with self.assertRaises(ValueError):
            self.store.command(dict(action='next', gameId='old-game'))
        self.cmd('next')
        with self.assertRaises(ValueError):
            self.cmd('heard', number=50)
        self.assertFalse(self.store.state['history'])

    def test_new_files_join_current_game_and_alternates_ignored(self):
        self.cmd('next')
        n = self.store.state['current']
        self.cmd('heard', number=n)
        (self.music / '26 - Gasolina.mp3').write_bytes(b'ID3test')
        (self.music / '21b - alternate.mp3').write_bytes(b'ID3test')
        self.assertEqual(len(self.store.files()), 26)
        self.assertEqual(self.store.state['history'][0]['number'], n)

    def test_http_media_and_import(self):
        server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
        server.store = self.store
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        base = f'http://127.0.0.1:{server.server_port}'
        try:
            req = urllib.request.Request(base + '/media/1', headers={'Range':'bytes=10-29'})
            with urllib.request.urlopen(req) as res:
                self.assertEqual(res.status, 206)
                self.assertEqual(res.read(), (self.music / '01 - Test.mp3').read_bytes()[10:30])
            wav = io.BytesIO()
            with wave.open(wav, 'wb') as f:
                f.setnchannels(1); f.setsampwidth(2); f.setframerate(8000); f.writeframes(bytes(8000))
            def upload(origin, number):
                req = urllib.request.Request(base + f'/api/import?number={number}&ext=.wav', data=wav.getvalue(), headers={'Origin':origin,'Content-Type':'application/octet-stream'}, method='POST')
                return urllib.request.urlopen(req)
            with self.assertRaises(urllib.error.HTTPError) as err:
                upload('http://example.com', 26)
            self.assertEqual(err.exception.code, 403)
            with upload(base, 26) as res:
                payload = json.load(res)
                self.assertTrue(payload['tracks'][25]['available'])
            expected = self.music / '26 - Gasolina - Daddy Yankee.wav'
            self.assertEqual(expected.read_bytes(), wav.getvalue())
            with self.assertRaises(urllib.error.HTTPError) as err:
                upload(base, 26)
            self.assertEqual(err.exception.code, 400)
            self.assertEqual(expected.read_bytes(), wav.getvalue())
        finally:
            server.shutdown(); server.server_close(); thread.join()


if __name__ == '__main__':
    unittest.main(verbosity=2)
