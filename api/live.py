"""GET /api/live?at=<unix seconds> -> synthetic edge events for the 3 seconds ending at `at`."""
import os
import sys
import time

sys.path.insert(0, os.path.dirname(__file__))
import _engine  # noqa: E402
from _http import make_handler  # noqa: E402


def _live(q):
    now = int(time.time())
    at = int(q.get("at") or now)
    if at > now + 5 or at < now - 120:
        return {"error": "at must be within the last two minutes"}
    return _engine.live(at)


# Deterministic per second, so one cached response serves every viewer.
class handler(make_handler(_live, cache="public, s-maxage=60")):
    pass
