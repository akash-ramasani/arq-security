"""GET /api/ip?ip=203.0.113.7 -> enrichment, request log and block timeline for one address."""
import json
import os
import sys
from http.server import BaseHTTPRequestHandler
from urllib.parse import parse_qs, urlparse

sys.path.insert(0, os.path.dirname(__file__))
import _engine  # noqa: E402


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        ip = (parse_qs(urlparse(self.path).query).get("ip") or [""])[0].strip()
        data = _engine.lookup(ip) if ip else {"error": "pass ?ip=<address>"}
        body = json.dumps(data).encode()
        self.send_response(400 if "error" in data else 200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "public, s-maxage=300")
        self.end_headers()
        self.wfile.write(body)
