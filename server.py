#!/usr/bin/env python3
"""BINGO: local music player. Standard-library only, bound to loopback."""
import argparse
import json
import mimetypes
import os
import re
import secrets
import shutil
import threading
import uuid
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

ROOT = Path(__file__).resolve().parent
CATALOG = json.loads((ROOT / 'catalog.json').read_text(encoding='utf-8'))
SONGS = {s['number']: s for s in CATALOG}
EXTENSIONS = {'.mp3', '.m4a', '.wav', '.ogg', '.flac', '.aac', '.aiff'}
LOCK = threading.RLock()


def now():
    return datetime.now().astimezone().isoformat(timespec='seconds')


def new_game():
    return {'id': str(uuid.uuid4()), 'startedAt': now(), 'history': [], 'current': None, 'revision': 0}


class Store:
    def __init__(self, music, data):
        self.music = Path(music).resolve()
        self.data = Path(data).resolve()
        self.music.mkdir(parents=True, exist_ok=True)
        self.data.mkdir(parents=True, exist_ok=True)
        self.path = self.data / 'partida.json'
        self.state = json.loads(self.path.read_text(encoding='utf-8')) if self.path.exists() else new_game()
        assert isinstance(self.state['history'], list)
        self.save()

    def save(self):
        tmp = self.path.with_suffix('.tmp')
        tmp.write_text(json.dumps(self.state, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        if self.path.exists():
            shutil.copy2(self.path, self.data / 'partida.anterior.json')
        os.replace(tmp, self.path)

    def files(self):
        found = {}
        for path in sorted(self.music.iterdir()):
            match = re.match(r'^(\d{1,2})\s*[-_. ]', path.name)
            if match and path.suffix.lower() in EXTENSIONS and path.is_file() and not path.is_symlink():
                number = int(match[1])
                if number in SONGS and path.stat().st_size > 0 and number not in found:
                    found[number] = path
        return found

    def snapshot(self):
        files = self.files()
        return {'game': self.state, 'tracks': [dict(s, available=s['number'] in files,
                filename=files[s['number']].name if s['number'] in files else None) for s in CATALOG],
                'musicFolder': str(self.music)}

    def command(self, body):
        action = body.get('action')
        if body.get('gameId') != self.state['id']:
            raise ValueError('La partida ha cambiado. Actualiza la página para continuar.')
        if action == 'next':
            heard = {x['number'] for x in self.state['history']}
            remaining = sorted(set(self.files()) - heard)
            if not remaining:
                raise ValueError('Ya han sonado todas las canciones disponibles.')
            self.state['current'] = secrets.choice(remaining)
        elif action == 'heard':
            number = body.get('number')
            if number != self.state['current'] or number not in SONGS:
                raise ValueError('Esta canción ya no es la canción actual.')
            if not any(x['number'] == number for x in self.state['history']):
                self.state['history'].append(dict(SONGS[number], heardAt=now(), order=len(self.state['history']) + 1))
        elif action == 'new':
            if self.state['history']:
                archive = self.data / 'partidas'
                archive.mkdir(exist_ok=True)
                (archive / (self.state['id'] + '.json')).write_text(json.dumps(self.state, ensure_ascii=False, indent=2), encoding='utf-8')
            self.state = new_game()
        else:
            raise ValueError('Acción no reconocida.')
        self.state['revision'] += 1
        self.save()
        return self.snapshot()


class Handler(BaseHTTPRequestHandler):
    server_version = 'BINGO/1.0'

    def log_message(self, fmt, *args):
        if args and str(args[1] if len(args) > 1 else '') not in ('200', '206', '304'):
            super().log_message(fmt, *args)

    def valid_host(self):
        return self.headers.get('Host') in {f'127.0.0.1:{self.server.server_port}', f'localhost:{self.server.server_port}'}

    def send_json(self, data, status=200):
        raw = json.dumps(data, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(raw)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self):
        if not self.valid_host():
            return self.send_json({'error': 'Acceso local requerido.'}, 403)
        path = urlparse(self.path).path
        if path == '/api/health':
            return self.send_json({'app': 'bingo-musical-local', 'version': 1})
        if path == '/api/state':
            with LOCK:
                return self.send_json(self.server.store.snapshot())
        match = re.fullmatch(r'/media/(\d{1,2})', path)
        if match:
            with LOCK:
                media = self.server.store.files().get(int(match[1]))
            if media:
                return self.send_file(media, media=True)
            return self.send_json({'error': 'No se encuentra el archivo de esta canción.'}, 404)
        assets = {'/': 'index.html', '/app.js': 'app.js', '/style.css': 'style.css', '/icon.svg': 'icon.svg'}
        if path in assets:
            return self.send_file(ROOT / 'web' / assets[path])
        self.send_json({'error': 'No encontrado.'}, 404)

    def send_file(self, path, media=False):
        size = path.stat().st_size
        start, end, status = 0, size - 1, 200
        value = self.headers.get('Range') if media else None
        if value:
            match = re.fullmatch(r'bytes=(\d*)-(\d*)', value)
            if not match or not any(match.groups()):
                return self.send_json({'error': 'Rango no válido.'}, 416)
            if not match[1]:
                start = max(0, size - int(match[2]))
            else:
                start = int(match[1])
                if match[2]:
                    end = min(end, int(match[2]))
            if start > end or start >= size:
                self.send_response(416)
                self.send_header('Content-Range', f'bytes */{size}')
                self.end_headers()
                return
            status = 206
        self.send_response(status)
        self.send_header('Content-Type', mimetypes.guess_type(str(path))[0] or 'application/octet-stream')
        self.send_header('Content-Length', str(end - start + 1))
        self.send_header('Cache-Control', 'no-store' if not media else 'private, max-age=0')
        self.send_header('X-Content-Type-Options', 'nosniff')
        if media:
            self.send_header('Accept-Ranges', 'bytes')
        else:
            self.send_header('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; media-src 'self'; connect-src 'self'; frame-ancestors 'none'")
        if status == 206:
            self.send_header('Content-Range', f'bytes {start}-{end}/{size}')
        self.end_headers()
        try:
            with path.open('rb') as f:
                f.seek(start)
                left = end - start + 1
                while left > 0:
                    chunk = f.read(min(left, 256 * 1024))
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    left -= len(chunk)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def do_POST(self):
        port = self.server.server_port
        if not self.valid_host() or self.headers.get('Origin') not in {f'http://127.0.0.1:{port}', f'http://localhost:{port}'}:
            return self.send_json({'error': 'Acceso local requerido.'}, 403)
        parsed = urlparse(self.path)
        try:
            length = int(self.headers.get('Content-Length', '0'))
            if parsed.path == '/api/game':
                if length <= 0 or length > 8192:
                    raise ValueError('Petición no válida.')
                body = json.loads(self.rfile.read(length))
                with LOCK:
                    result = self.server.store.command(body)
                return self.send_json(result)
            if parsed.path == '/api/import':
                query = parse_qs(parsed.query)
                number = int(query.get('number', ['0'])[0])
                ext = query.get('ext', [''])[0].lower()
                if number not in SONGS or ext not in EXTENSIONS or not 128 < length <= 150 * 1024 * 1024:
                    raise ValueError('Selecciona una canción del listado y un audio de hasta 150 MB.')
                with LOCK:
                    if number in self.server.store.files():
                        raise ValueError('Esta canción ya tiene un archivo. No se ha sustituido.')
                    song = SONGS[number]
                    filename = f"{number:02d} - {song['title']} - {song['artist']}{ext}"
                    target = self.server.store.music / filename
                    if target.exists():
                        raise ValueError('Ya existe un archivo con ese nombre.')
                    temp = self.server.store.music / ('.bingo-import-' + uuid.uuid4().hex + '.tmp')
                    try:
                        with temp.open('xb') as f:
                            left = length
                            while left:
                                chunk = self.rfile.read(min(left, 256 * 1024))
                                if not chunk:
                                    raise ValueError('La importación se ha interrumpido.')
                                f.write(chunk)
                                left -= len(chunk)
                        # Verify recognizable audio containers without modifying the audio.
                        with temp.open('rb') as f:
                            head = f.read(65536)
                        recognizable = (head.startswith((b'ID3', b'RIFF', b'fLaC', b'OggS', b'FORM'))
                                        or b'ftyp' in head[:32]
                                        or any(head[i] == 255 and head[i + 1] & 224 == 224 for i in range(len(head) - 1)))
                        if not recognizable:
                            raise ValueError('El archivo no parece contener audio. Elige un MP3, M4A, WAV, FLAC, OGG, AAC o AIFF.')
                        os.link(temp, target)  # Atomic no-overwrite publication.
                    finally:
                        temp.unlink(missing_ok=True)
                    return self.send_json(self.server.store.snapshot())
            self.send_json({'error': 'No encontrado.'}, 404)
        except (ValueError, KeyError, TypeError) as exc:
            self.send_json({'error': str(exc)}, 400)
        except OSError:
            self.send_json({'error': 'No se ha podido guardar el archivo. Comprueba el espacio disponible y los permisos.'}, 500)


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--port', type=int, default=18427)
    p.add_argument('--music', default=str(Path.home() / 'Desktop' / 'BINGO'))
    p.add_argument('--data', default=str(ROOT / 'data'))
    args = p.parse_args()
    server = ThreadingHTTPServer(('127.0.0.1', args.port), Handler)
    server.daemon_threads = True
    server.store = Store(args.music, args.data)
    print(f'BINGO http://127.0.0.1:{args.port}', flush=True)
    server.serve_forever()


if __name__ == '__main__':
    main()
