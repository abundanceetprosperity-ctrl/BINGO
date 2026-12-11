#!/usr/bin/env python3
"""Start the local BINGO service, reuse it when running, and open the player."""
import argparse
import json
import subprocess
import sys
import time
import urllib.request
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PORT = 18427
URL = f'http://127.0.0.1:{PORT}'


def ready():
    try:
        with urllib.request.urlopen(URL + '/api/health', timeout=1) as response:
            return json.load(response).get('app') == 'bingo-musical-local'
    except Exception:
        return False


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--no-open', action='store_true')
    args = parser.parse_args()
    data = ROOT / 'data'
    data.mkdir(exist_ok=True)
    if not ready():
        with (data / 'servidor.log').open('ab') as log:
            child = subprocess.Popen([sys.executable, str(ROOT / 'server.py'), '--port', str(PORT)],
                                     cwd=ROOT, stdin=subprocess.DEVNULL, stdout=log, stderr=log,
                                     start_new_session=True)
        for _ in range(50):
            if ready():
                break
            if child.poll() is not None:
                raise RuntimeError('No se pudo iniciar BINGO. Consulta data/servidor.log.')
            time.sleep(0.1)
        else:
            raise RuntimeError('BINGO no ha respondido a tiempo. Prueba a abrirlo de nuevo.')
    if not args.no_open:
        chrome = Path('/Applications/Google Chrome.app')
        if sys.platform == 'darwin' and chrome.exists():
            subprocess.run(['/usr/bin/open', '-a', str(chrome), URL], check=True)
        else:
            webbrowser.open(URL)
    print(URL)


if __name__ == '__main__':
    main()
