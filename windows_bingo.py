import os
import threading
import webbrowser
import traceback
from pathlib import Path
from http.server import ThreadingHTTPServer
import ctypes
import server

def run():
    base = Path(os.environ.get("LOCALAPPDATA", str(Path.home()))) / "BINGO"
    music = base / "Canciones"
    data = base / "Partidas"
    httpd = ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
    httpd.daemon_threads = True
    httpd.store = server.Store(music, data)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{httpd.server_port}"
    webbrowser.open(url)
    ctypes.windll.user32.MessageBoxW(None, "El bingo está abierto en tu navegador.\n\nMantén esta ventana abierta mientras juegas.\nPulsa Aceptar para cerrar el programa.", "BINGO musical", 0x40)
    httpd.shutdown()
    httpd.server_close()

if __name__ == "__main__":
    try:
        run()
    except Exception:
        ctypes.windll.user32.MessageBoxW(None, traceback.format_exc(), "Error de BINGO", 0x10)
