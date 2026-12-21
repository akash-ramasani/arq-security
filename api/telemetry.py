"""GET /api/telemetry -> 24h aggregate snapshot (fabricated)."""
import json
import os
import sys
from http.server import BaseHTTPRequestHandler

sys.path.insert(0, os.path.dirname(__file__))
import _engine  # noqa: E402


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        body = json.dumps(_engine.build()).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "public, s-maxage=300, stale-while-revalidate=600")
        self.end_headers()
        self.wfile.write(body)
