#!/usr/bin/env python3
"""Create a BINGO desktop launcher pointing to this checkout."""
import argparse
import plistlib
import shlex
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
IDENTIFIER = 'local.eugenio.bingo'


def install(destination):
    destination = Path(destination).expanduser().resolve()
    if destination.exists():
        info = destination / 'Contents' / 'Info.plist'
        if not info.is_file() or plistlib.loads(info.read_bytes()).get('CFBundleIdentifier') != IDENTIFIER:
            raise RuntimeError('Ya existe otra aplicación en ese destino. Elige otra ubicación.')
    contents = destination / 'Contents'
    (contents / 'MacOS').mkdir(parents=True, exist_ok=True)
    (contents / 'Resources').mkdir(parents=True, exist_ok=True)
    info = dict(CFBundleName='BINGO', CFBundleDisplayName='BINGO',
                CFBundleIdentifier=IDENTIFIER, CFBundleExecutable='BINGO',
                CFBundlePackageType='APPL', CFBundleShortVersionString='1.0',
                CFBundleVersion='1', LSUIElement=True, NSHighResolutionCapable=True)
    icon = ROOT / 'assets' / 'BINGO.icns'
    if icon.exists():
        shutil.copy2(icon, contents / 'Resources' / 'BINGO.icns')
        info['CFBundleIconFile'] = 'BINGO.icns'
    (contents / 'Info.plist').write_bytes(plistlib.dumps(info))
    executable = contents / 'MacOS' / 'BINGO'
    executable.write_text('#!/bin/sh\nexec ' + shlex.quote(sys.executable) + ' ' +
                          shlex.quote(str(ROOT / 'launch.py')) + '\n', encoding='utf-8')
    executable.chmod(0o755)
    return destination


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='Crear BINGO.app en el Escritorio de macOS.')
    parser.add_argument('--destination', type=Path, default=Path.home() / 'Desktop' / 'BINGO.app')
    args = parser.parse_args()
    print(install(args.destination))
