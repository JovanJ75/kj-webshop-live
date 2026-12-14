"""Automated WooCommerce sync (replaces the manual export of the Woo list/report).

Writes, in the exact shapes the site already reads:
  data/woo_orders.json  {"source", "rows":[{id,d,status,total,zip,city,src,pay}]}
  data/woo_daily.json   {"source", "rows":[{d,n,gross,refunds,coupons,net,ship,total}]}

Needs a READ-ONLY WooCommerce REST API key:
  WooCommerce → Settings → Advanced → REST API → Add key (Permissions: Read).
Set as repo secrets WC_KEY and WC_SECRET (+ optional variable WC_URL,
default https://www.keramikajovanovic.rs). With no key it exits without
touching the files, so the manually-exported data keeps working.

Run by .github/workflows/woo-sync.yml (nightly + manual). Pure stdlib.
"""
import base64, json, os, sys, time, urllib.parse, urllib.request
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

TZ = ZoneInfo("Europe/Belgrade")
BASE = (os.environ.get("WC_URL") or "https://www.keramikajovanovic.rs").rstrip("/")
KEY = os.environ.get("WC_KEY") or ""
SECRET = os.environ.get("WC_SECRET") or ""
EXCLUDE = {int(x) for x in (os.environ.get("EXCLUDE_IDS") or "62926").split(",") if x.strip().isdigit()}
DAYS = int(os.environ.get("WC_DAYS") or "460")  # how far back to sync

# WooCommerce status slug -> label used on the site (see STC in assets/dashboard.js)
STATUS = {
    "completed": "Gotovo", "processing": "Obrada", "working": "U obradi",
    "shipping": "Dostavlja se", "on-hold": "Zadržano", "cancelled": "Otkazano",
    "failed": "Neuspešno", "refunded": "Vraćena", "pending": "Na čekanju",
    "checkout-draft": "Nacrt",
}


def label_status(slug):
    s = str(slug or "").replace("wc-", "")
    return STATUS.get(s, s.replace("-", " ").capitalize() or "?")


def pay_label(title, method):
    t = (title or method or "").lower()
    if "kartic" in t or "card" in t or "stripe" in t or "wspay" in t or "intesa" in t:
        return "Kartica"
    if "račun" in t or "racun" in t or "banc" in t or "bank" in t or "bacs" in t or "uplatnic" in t or "pouze" in t or "cod" in t:
        return "Račun"
    return (title or method or "?").strip() or "?"


def meta(order, *keys):
    want = {k.lower() for k in keys}
    for m in order.get("meta_data", []):
        if str(m.get("key", "")).lower() in want and m.get("value") not in (None, ""):
            return str(m.get("value"))
    return ""


def source_str(order):
    """Rebuild the 'Organski: Google' / 'Izvor: Linktree' / 'Direktno' style the site parses."""
    src = meta(order, "_wc_order_attribution_utm_source", "_wc_order_attribution_source")
    typ = meta(order, "_wc_order_attribution_source_type").lower()
    src = (src or "").strip()
    if typ in ("typein", "direct") or (not src and not typ):
        return "Direktno"
    if typ == "organic":
        return "Organski: " + (src or "pretraga")
    if typ in ("utm", "referral", "cpc", "paid") or src:
        return "Izvor: " + (src or typ or "nepoznato")
    return "Direktno"


def api(path, params):
    q = dict(params)
    q.update(consumer_key=KEY, consumer_secret=SECRET)
    url = BASE + path + "?" + urllib.parse.urlencode(q)
    req = urllib.request.Request(url, headers={
        "Accept": "application/json",
        "User-Agent": "kj-webshop-live/woo-sync",
        # also send the key as Basic auth, which HTTPS stores often require:
        "Authorization": "Basic " + base64.b64encode(f"{KEY}:{SECRET}".encode()).decode(),
    })
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=40) as r:
                return json.load(r), r.headers
        except urllib.error.HTTPError as e:
            body = e.read(300).decode("utf-8", "replace")
            server = e.headers.get("Server", "")
            print(f"HTTP {e.code} on {path} (server={server}, cf-ray={e.headers.get('cf-ray','')}): {body!r}", file=sys.stderr)
            if e.code in (429, 403, 502, 503) and attempt < 2:
                time.sleep(20 * (attempt + 1))
                continue
            raise


def paged(path, params, cap=100):
    out, page = [], 1
    while True:
        p = dict(params, per_page=cap, page=page)
        rows, hdr = api(path, p)
        if not isinstance(rows, list):
            rows = rows.get("data", rows) if isinstance(rows, dict) else []
        out.extend(rows)
        total_pages = int(hdr.get("X-WP-TotalPages") or 0)
        if page >= total_pages or not rows or len(rows) < cap:
            break
        page += 1
        time.sleep(0.3)
    return out


def sync_orders(after_iso):
    rows = []
    for o in paged("/wp-json/wc/v3/orders", {
        "after": after_iso, "orderby": "date", "order": "desc",
        "status": "any",
    }):
        oid = int(o.get("id") or 0)
        if oid in EXCLUDE:
            continue
        created = (o.get("date_created") or o.get("date_created_gmt") or "")[:10]
        ship = o.get("shipping") or {}
        bill = o.get("billing") or {}
        rows.append({
            "id": oid,
            "d": created,
            "status": label_status(o.get("status")),
            "total": round(float(o.get("total") or 0), 2),
            "zip": (ship.get("postcode") or bill.get("postcode") or "").strip(),
            "city": (ship.get("city") or bill.get("city") or "").strip(),
            "src": source_str(o),
            "pay": pay_label(o.get("payment_method_title"), o.get("payment_method")),
        })
    rows.sort(key=lambda r: (r["d"], r["id"]), reverse=True)
    return rows


def sync_daily(after_date, before_date):
    """Official daily revenue report via wc-analytics."""
    # The stats endpoint pages its intervals (max 100 a page), so walk every page.
    intervals, page = [], 1
    while True:
        data, hdr = api("/wp-json/wc-analytics/reports/revenue/stats", {
            "interval": "day",
            "after": after_date + "T00:00:00",
            "before": before_date + "T23:59:59",
            "per_page": 100, "page": page, "order": "asc", "orderby": "date",
        })
        chunk = (data or {}).get("intervals", []) if isinstance(data, dict) else []
        intervals.extend(chunk)
        total_pages = int(hdr.get("X-WP-TotalPages") or 0)
        if not chunk or len(chunk) < 100 or page >= total_pages:
            break
        page += 1
        time.sleep(0.3)
    rows = []
    for it in intervals:
        s = it.get("subtotals", {})
        rows.append({
            "d": (it.get("date_start") or it.get("interval") or "")[:10],
            "n": int(s.get("orders_count") or 0),
            "gross": round(float(s.get("gross_sales") or 0), 2),
            "refunds": round(float(s.get("refunds") or 0), 2),
            "coupons": round(float(s.get("coupons") or 0), 2),
            "net": round(float(s.get("net_revenue") or 0), 2),
            "ship": round(float(s.get("shipping") or 0), 2),
            "total": round(float(s.get("total_sales") or 0), 2),
        })
    return rows


def read_rows(name):
    path = os.path.join(os.path.dirname(__file__), "..", "data", name)
    try:
        return json.load(open(path, encoding="utf-8")).get("rows", [])
    except Exception:
        return []


def merge(old, new, key):
    """Fresh rows win; rows outside the synced window are kept so history never shrinks."""
    seen = {r[key] for r in new}
    kept = [r for r in old if r.get(key) not in seen]
    return sorted(kept + new, key=lambda r: (r.get("d") or "", str(r.get(key))), reverse=(key == "id"))


def write(name, payload):
    path = os.path.join(os.path.dirname(__file__), "..", "data", name)
    new = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    old = open(path, encoding="utf-8").read() if os.path.exists(path) else ""
    if new != old:
        open(path, "w", encoding="utf-8").write(new)
        return True
    return False


def main():
    if not (KEY and SECRET):
        print("WC_KEY/WC_SECRET not set – skipping Woo sync (manual export stays in use).")
        return 0
    now = datetime.now(TZ)
    after = (now - timedelta(days=DAYS))
    stamp = now.strftime("%d.%m.%Y %H:%M")
    changed = []
    try:
        orders = sync_orders(after.strftime("%Y-%m-%dT%H:%M:%S"))
        orders = merge(read_rows("woo_orders.json"), orders, "id") if orders else orders
        if orders and write("woo_orders.json", {"source": f"WooCommerce API (auto {stamp})", "rows": orders}):
            changed.append(f"woo_orders.json ({len(orders)})")
        print(f"orders: {len(orders)}")
    except Exception as e:
        print(f"orders sync failed: {type(e).__name__}: {e}", file=sys.stderr)
    try:
        daily = sync_daily(after.strftime("%Y-%m-%d"), now.strftime("%Y-%m-%d"))
        daily = merge(read_rows("woo_daily.json"), daily, "d") if daily else daily
        if daily and write("woo_daily.json", {"source": f"WooCommerce izveštaj prihoda (auto {stamp})", "rows": daily}):
            changed.append(f"woo_daily.json ({len(daily)})")
        print(f"daily rows: {len(daily)}")
    except Exception as e:
        print(f"revenue sync failed: {type(e).__name__}: {e}", file=sys.stderr)
    print("changed: " + (", ".join(changed) if changed else "nothing"))
    return 0


if __name__ == "__main__":
    sys.exit(main())
