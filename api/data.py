"""GET /api/data – order emails (archive + live IMAP), cached 5 min at Vercel's edge.
Protected by the site access code; results kept 5 min in the warm function instance."""
import json, os, sys, time, traceback
from http.server import BaseHTTPRequestHandler
from datetime import datetime

sys.path.insert(0, os.path.dirname(__file__))
import _kj  # noqa: E402

ROOT = os.path.join(os.path.dirname(__file__), "..")


def load(name, default):
    try:
        with open(os.path.join(ROOT, "data", name), encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return default


_CACHE = {"t": 0, "body": None}


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        if not _kj.authorized(self.headers):
            return _kj.deny(self)
        if _CACHE["body"] and time.time() - _CACHE["t"] < 300:
            return self.send(_CACHE["body"])
        archive = {o["id"]: o for o in load("archive.json", [])}
        err = None
        cancelled = set()
        pw = os.environ.get("IMAP_PASSWORD")
        if pw:
            try:
                last = max([o["time"] for o in archive.values()] or ["2026-01-01"])
                days = max(3, (datetime.now() - datetime.fromisoformat(last[:10])).days + 3)
                fresh, cancelled = _kj.fetch(pw, days=min(days, 400))
                for o in fresh:
                    archive[o["id"]] = o
            except Exception as e:  # keep serving the archive if the mail server is down
                err = f"{type(e).__name__}: {e}"[:300]
                traceback.print_exc()
        else:
            err = "IMAP_PASSWORD nije podešen"
        for x in list(_kj.CFG["exclude"]) + list(cancelled):
            archive.pop(x, None)
        body = json.dumps({
            "updated": datetime.now(_kj.TZ).strftime("%Y-%m-%dT%H:%M:%S"),
            "updated_ms": int(time.time() * 1000),
            "live_error": err,
            "cancelled": sorted(cancelled),  # "Otkazana porudžbina" emails: removed everywhere on the site
            "orders": sorted(archive.values(), key=lambda o: o["time"]),
        }, ensure_ascii=False).encode("utf-8")
        if not err:
            _CACHE.update(t=time.time(), body=body)
        self.send(body)

    def send(self, body):
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "private, no-store")
        self.end_headers()
        self.wfile.write(body)
