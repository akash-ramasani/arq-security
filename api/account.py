"""GET /api/account?id=acct_xxxx -> every IP, device and session for one account, with travel analysis."""
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import _engine  # noqa: E402
from _http import make_handler  # noqa: E402

class handler(make_handler(lambda q: _engine.account(q.get("id", "")) if q.get("id") else {"error": "pass ?id=<account>"})):
    pass
