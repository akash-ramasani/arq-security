"""Local stand-in for the Vercel Python functions: python3 scripts/dev_api.py (port 8787)."""
import os
import sys
from http.server import ThreadingHTTPServer

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "api"))
import ip as ip_fn  # noqa: E402
import telemetry  # noqa: E402


class Router(telemetry.handler):
    def do_GET(self):
        if self.path.startswith("/api/ip"):
            return ip_fn.handler.do_GET(self)
        if self.path.startswith("/api/telemetry"):
            return telemetry.handler.do_GET(self)
        self.send_error(404)


if __name__ == "__main__":
    print("api on http://127.0.0.1:8787")
    ThreadingHTTPServer(("127.0.0.1", 8787), Router).serve_forever()
