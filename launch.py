"""Serve only the static app on the loopback interface."""
import http.server
import webbrowser
import sys
from pathlib import Path
from functools import partial

class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      '.mjs':'text/javascript','.wasm':'application/wasm'}
    def end_headers(self):
        self.send_header("Cache-Control","no-cache")
        self.send_header("Content-Security-Policy", "default-src 'self'; script-src 'self' 'unsafe-eval' 'wasm-unsafe-eval' blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; object-src 'none'; frame-ancestors 'none'")
        super().end_headers()

if __name__ == '__main__':
    root = Path(__file__).resolve().parent / 'web'
    with http.server.ThreadingHTTPServer(('127.0.0.1',8765),partial(Handler,directory=str(root))) as server:
        url = 'http://127.0.0.1:8765/' + ('?debug' if '--debug' in sys.argv else '')
        print('Open',url,'in Chrome or Edge. Close the tab and press Ctrl+C here to stop.',flush=True)
        if '--headless' not in sys.argv:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
