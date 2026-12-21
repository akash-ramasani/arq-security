"""Tiny shared helper so every endpoint answers JSON the same way."""
import json
from http.server import BaseHTTPRequestHandler
from urllib.parse import parse_qs, urlparse


def make_handler(fn, cache="public, s-maxage=300, stale-while-revalidate=600"):
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            q = {k: v[0] for k, v in parse_qs(urlparse(self.path).query).items()}
            try:
                data = fn(q)
                code = 400 if isinstance(data, dict) and "error" in data else 200
            except (ValueError, TypeError) as e:
                data, code = {"error": str(e)}, 400
            body = json.dumps(data).encode()
            self.send_response(code)
            self.send_header("Content-Type", "application/json")
            self.send_header("Cache-Control", cache if code == 200 else "no-store")
            self.end_headers()
            self.wfile.write(body)

    return Handler
