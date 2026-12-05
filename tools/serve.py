# Serves the game on this computer only (http://localhost:PORT/) for
# SoWSam.bat: opened as a file (file://) the browser runs no module and lets
# WebGL use no picture from disk, so the 3D map needs a server.
#   usage: python tools/serve.py [PORT=8765]
# Every answer says "no-cache": the browser asks again each time (a cheap
# "not modified" when nothing changed), so an updated game is never stale.
import http.server
import os
import sys

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Handler(http.server.SimpleHTTPRequestHandler):
    # Windows may map .js to text/plain in the registry, and browsers refuse
    # a module served so.
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript",
        ".mjs": "text/javascript",
        ".json": "application/json",
        ".bin": "application/octet-stream",
        ".svg": "image/svg+xml",
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def log_message(self, *args):
        pass  # quiet: the window shows only how to stop


if __name__ == "__main__":
    try:
        server = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    except OSError as e:
        print(f"포트 {PORT}을 열 수 없습니다: {e}")
        sys.exit(1)
    print(f"SoW 삼국지: http://localhost:{PORT}/")
    print("이 창을 닫으면 게임 서버가 꺼집니다. (게임은 저장한 뒤 닫으세요)")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
