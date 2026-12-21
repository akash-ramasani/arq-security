"""GET /api/report?ip=203.0.113.7 -> incident write-up (markdown), Slack message and ticket fields."""
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import _engine  # noqa: E402
from _http import make_handler  # noqa: E402

class handler(make_handler(lambda q: _engine.report(q.get("ip", "").strip()) if q.get("ip") else {"error": "pass ?ip=<address>"})):
    pass
