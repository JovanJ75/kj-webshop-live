"""Serves the dashboard pages and static data, behind the site access code."""
import os, sys, mimetypes
from http.server import BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs

sys.path.insert(0, os.path.dirname(__file__))
import _kj  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
ALLOWED = {"index.html", "analitika.html", "kalendar.html", "regioni.html", "assets/regioni.js", "assets/serbia-map.js", "assets/core.js", "assets/dashboard.js", "assets/regions.js", "assets/style.css",
           "data/snapshot.json", "data/woo_daily.json", "data/woo_orders.json", "data/woo_detail.json", "data/woo_products.json",
           "detalji.html", "assets/detalji.js"}
TYPES = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8"}


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        u = urlparse(self.path)
        k = (parse_qs(u.query).get("k") or [""])[0]
        if k and _kj.link_login(self, k, u.path):
            return
        if not _kj.authorized(self.headers):
            return _kj.deny(self)
        p = u.path.lstrip("/") or "index.html"
        if p not in ALLOWED:
            self.send_response(404); self.send_header("Content-Type", "text/plain; charset=utf-8"); self.end_headers()
            self.wfile.write("Nije pronađeno.".encode("utf-8")); return
        with open(os.path.join(ROOT, p), "rb") as f:
            body = f.read()
        self.send_response(200)
        self.send_header("Content-Type", TYPES.get(os.path.splitext(p)[1], "application/octet-stream"))
        self.send_header("Cache-Control", "private, no-cache")
        self.end_headers()
        self.wfile.write(body)
