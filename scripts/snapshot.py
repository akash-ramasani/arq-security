"""Write public/snapshot.json, the offline fallback the UI uses if /api is unreachable."""
import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "api"))
import _engine  # noqa: E402

out = os.path.join(os.path.dirname(__file__), "..", "public", "snapshot.json")
with open(out, "w") as f:
    json.dump(_engine.build(), f, separators=(",", ":"))
print("wrote", out)
