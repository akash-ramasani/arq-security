"""Local stand-in for the Vercel Python functions: python3 scripts/dev_api.py (port 8787)."""
import importlib
import os
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "api"))
ROUTES = {name: importlib.import_module(name).handler for name in ("telemetry", "ip", "replay", "account", "report", "live")}


class Router(BaseHTTPRequestHandler):
    def do_GET(self):
        name = self.path.split("?")[0].removeprefix("/api/").strip("/")
        if name not in ROUTES:
            return self.send_error(404)
        ROUTES[name].do_GET(self)

    def log_message(self, *a):
        pass


if __name__ == "__main__":
    print("api on http://127.0.0.1:8787")
    ThreadingHTTPServer(("127.0.0.1", 8787), Router).serve_forever()
