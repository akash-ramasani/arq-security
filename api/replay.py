"""GET /api/replay?rule=R-101&threshold=12&window=60 -> replay a detection rule against the last 24h."""
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import _engine  # noqa: E402
from _http import make_handler  # noqa: E402

class handler(make_handler(lambda q: _engine.replay(q.get("rule", "R-101"), q.get("threshold"), q.get("window")))):
    pass
