"""Keramika Jovanović – parser for "Nova porudžbina sa sajta" emails + IMAP fetch.
Shared by the Vercel function (api/data.py) and the daily archive job."""
import email, email.header, email.utils, html, imaplib, os, re, ssl
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

TZ = ZoneInfo("Europe/Belgrade")
CFG = {
    "host": os.environ.get("IMAP_HOST", "mail.keramikajovanovic.rs"),
    "port": int(os.environ.get("IMAP_PORT", "993")),
    "user": os.environ.get("IMAP_USER", "jovan.jovanovic@keramikajovanovic.rs"),
    "subject": "Nova porudžbina sa sajta",
    "folders": ["INBOX", "INBOX.Archive", "Archive"],   # Trash is skipped on purpose
    "exclude": [int(x) for x in (os.environ.get("EXCLUDE_IDS") or "62926").split(",") if x.strip()],
}
PRIVATE = re.compile(r"https?://|Autorizacioni|Transakcija id|Narudžbina broj|Narudžbina id|Kod statusa|Statusni kod|\*{4}|Iznos u valuti|@|\+?\d[\d /-]{7,}\d")

def num(s):
    """'29.524,64' -> 29524.64"""
    s = re.sub(r"[^\d,.\-]", "", s or "")
    if not s:
        return None
    return float(s.replace(".", "").replace(",", "."))


def body_text(msg):
    plain = htm = None
    for part in msg.walk():
        ct = part.get_content_type()
        if part.get_content_maintype() == "multipart":
            continue
        raw = part.get_payload(decode=True)
        if raw is None:
            continue
        txt = raw.decode(part.get_content_charset() or "utf-8", "replace")
        if ct == "text/html" and htm is None:
            htm = txt
        elif ct == "text/plain" and plain is None:
            plain = txt
    if htm:  # HTML is the reliable WooCommerce layout: turn cells/rows into lines
        t = re.sub(r"(?is)<(style|script|head)[^>]*>.*?</\1>", " ", htm)
        t = re.sub(r"(?i)<br\s*/?>|</(p|div|tr|td|th|h\d|li|table|address)>", "\n", t)
        t = re.sub(r"<[^>]+>", " ", t)
        t = html.unescape(t)
    else:
        t = plain or ""
    lines = [re.sub(r"[ \t ]+", " ", l).strip(" *#") .strip() for l in t.splitlines()]
    return [l for l in lines if l]


def after(lines, label):
    """Value for 'Label:' on same line or the next line."""
    for i, l in enumerate(lines):
        if l.lower().startswith(label.lower()):
            rest = l[len(label):].strip(" :")
            if rest:
                return rest
            if i + 1 < len(lines):
                return lines[i + 1]
    return None


def parse(msg):
    subj = str(email.header.make_header(email.header.decode_header(msg.get("Subject", ""))))
    m = re.search(r"#(\d+)", subj)
    if not m or CFG["subject"] not in subj:
        return None
    oid = int(m.group(1))
    L = body_text(msg)

    items = []
    for i, l in enumerate(L):
        s = re.fullmatch(r"\(#(.+?)\)", l)
        if not s:
            continue
        name = L[i - 1] if i else "?"
        qty, amt = 1, None
        for nxt in L[i + 1:i + 5]:
            q = re.match(r"[×x]\s*(\d+)\s*(.*)", nxt)
            if q:
                qty = int(q.group(1))
                if "RSD" in q.group(2):
                    amt = num(q.group(2)); break
                continue
            if "RSD" in nxt:
                amt = num(nxt); break
        items.append({"name": name, "sku": s.group(1).strip(), "qty": qty, "sum": amt or 0.0})

    total = num(after(L, "Ukupno") or "")
    ship_raw = after(L, "Dostava") or ""
    ship = num(re.search(r"[\d.]+,\d{2}", ship_raw).group(0)) if re.search(r"[\d.]+,\d{2}", ship_raw) else 0.0
    pay = (after(L, "Način plaćanja") or "").replace("Plaćanje platnom karticom", "Platna kartica")
    note = None
    for i, l in enumerate(L):
        if l.lower().startswith("korisnička napomena") and i + 1 < len(L):
            note = re.sub(r"\+?\d[\d /-]{7,}\d", "[tel]", L[i + 1])
            note = re.sub(r"\S+@\S+", "[email]", note)
    # delivery city: first "NNNNN City" after "Podaci za dostavu", else after "Podaci o kupcu"
    city = zip_ = None
    for key in ("Podaci za dostavu", "Podaci o kupcu"):
        idx = next((i for i, l in enumerate(L) if l.startswith(key)), None)
        if idx is None:
            continue
        for l in L[idx + 1:idx + 8]:
            c = re.fullmatch(r"(\d{5})\s+(.+)", l)
            if c:
                zip_, city = c.group(1), c.group(2).title(); break
        if city:
            break
    # order time: card transaction time, else the email's Date header
    t = after(L, "Datum transakcije")
    when = None
    if t and re.match(r"\d{8} \d{2}:\d{2}:\d{2}", t):
        when = datetime.strptime(t[:17], "%Y%m%d %H:%M:%S").replace(tzinfo=TZ)
    else:
        d = email.utils.parsedate_to_datetime(msg.get("Date"))
        when = d.astimezone(TZ)
    status = "paid" if re.search(r"Plaćanje je uspešno|Approved", " ".join(L)) else "on-hold"
    cust = after(L, "Primljena je nova porudžbina od") or ""
    parts = cust.split()
    cust = (parts[0] + " " + parts[-1][0] + ".") if len(parts) > 1 else cust
    keep, skip = [], 0
    for l in L:
        if l.startswith("Primljena je nova porudžbina od"):
            continue
        if l.startswith(("Podaci o kupcu", "Podaci za dostavu")):
            keep.append(l.rstrip(":") + ":"); skip = 1; continue
        if skip:
            if re.fullmatch(r"\d{5}\s+.+", l):
                keep.append(l); skip = 0
            continue
        if PRIVATE.search(l):
            continue
        keep.append(l)
        if l.startswith("Čestitamo na prodaji"):
            break
    return {"id": oid, "time": when.strftime("%Y-%m-%dT%H:%M:%S"), "city": city or "?", "zip": zip_,
            "customer": cust, "pay": pay or "?", "status": status, "shipping": ship or 0.0,
            "total": total or round(sum(i["sum"] for i in items) + (ship or 0), 2),
            "note": note, "items": items, "text": "\n".join(keep)}




SKIP = re.compile(r"trash|junk|spam|sent|draft|deleted|otpad|poslat|nacrt|smeće|smece|outbox", re.I)


def folders(box):
    """Every folder in the mailbox except Trash/Spam/Sent/Drafts (order mail may be filed anywhere)."""
    names = []
    typ, data = box.list()
    for line in (data or []):
        if not line:
            continue
        line = line.decode("utf-8", "replace") if isinstance(line, bytes) else str(line)
        if "\\Noselect" in line or "\\NoSelect" in line:
            continue
        m = re.match(r'\((?P<f>[^)]*)\) (?P<d>"[^"]*"|NIL) (?P<n>.+)$', line)
        if not m:
            continue
        n = m.group("n").strip()
        if n.startswith('"') and n.endswith('"'):
            n = n[1:-1]
        if SKIP.search(n) or any(x in m.group("f") for x in ("\\Trash", "\\Junk", "\\Sent", "\\Drafts")):
            continue
        names.append(n)
    return names or CFG["folders"]


# Cancellation subjects: "[Keramika Jovanović]: Porudžbina #12345 je otkazana" (also "Otkazana porudžbina #12345")
CANCEL_RE = re.compile(r"(porud\S*\s*#\s*(\d+)\s*je\s+otkazana)|(otkazana\s+porud\S*\s*#\s*(\d+))", re.I)


def _subject(raw):
    return str(email.header.make_header(email.header.decode_header(email.message_from_bytes(raw).get("Subject", ""))))


def fetch(password, days=400, cancel_days=400):
    """Returns (orders, cancelled_ids). Cancelled orders are removed from the dashboard completely."""
    box = imaplib.IMAP4_SSL(CFG["host"], CFG["port"], ssl_context=ssl.create_default_context(), timeout=25)
    box.login(CFG["user"], password)
    since = (datetime.now(TZ) - timedelta(days=days)).strftime("%d-%b-%Y")
    csince = (datetime.now(TZ) - timedelta(days=cancel_days)).strftime("%d-%b-%Y")
    out, seen, cancelled = [], set(), set()
    for folder in folders(box):
        typ, _ = box.select('"%s"' % folder, readonly=True)  # read-only: never marks mail as read
        if typ != "OK":
            continue
        typ, data = box.uid("SEARCH", "SINCE", since, "SUBJECT", '"Nova porud"')
        for uid in (data[0].split() if typ == "OK" and data and data[0] else []):
            typ, d = box.uid("FETCH", uid, "(BODY.PEEK[])")
            if typ == "OK" and d and isinstance(d[0], tuple):
                o = parse(email.message_from_bytes(d[0][1]))
                if o and o["id"] not in seen and o["id"] not in CFG["exclude"]:
                    seen.add(o["id"]); out.append(o)
        # cancellation emails: only the subject line is read
        typ, data = box.uid("SEARCH", "SINCE", csince, "OR", "SUBJECT", '"je otkazana"', "SUBJECT", '"Otkazana porud"')
        uids = data[0].split() if typ == "OK" and data and data[0] else []
        if uids:
            typ, d = box.uid("FETCH", b",".join(uids), "(BODY.PEEK[HEADER.FIELDS (SUBJECT)])")
            for part in (d or []):
                if isinstance(part, tuple):
                    subj = _subject(part[1])
                    m = CANCEL_RE.search(subj)
                    if m:
                        cancelled.add(int(m.group(2) or m.group(4)))
    box.logout()
    return [o for o in out if o["id"] not in cancelled], cancelled


LINK_KEY_SHA256 = "7cf7196631ebfc0cad0bed47ce966bee764d75e3baf8accbd5c31608c4ab22c5"  # hash of the private link key (?k=...); the key itself is not stored here


def _key_ok(k):
    import hashlib, hmac
    return bool(k) and hmac.compare_digest(hashlib.sha256(k.encode()).hexdigest(), LINK_KEY_SHA256)


def cookie_key(headers):
    for part in (headers.get("Cookie") or "").split(";"):
        n, _, v = part.strip().partition("=")
        if n == "kj":
            return v
    return ""


def authorized(headers):
    """Access: private link key (cookie 'kj', set from ?k=...) or optional SITE_PASSWORD via Basic Auth."""
    if _key_ok(cookie_key(headers)):
        return True
    import base64, hmac
    want = (os.environ.get("SITE_PASSWORD") or "").strip()
    h = headers.get("Authorization") or ""
    if not want or not h.startswith("Basic "):
        return False
    try:
        raw = base64.b64decode(h[6:])
        try:
            txt = raw.decode("utf-8")
        except UnicodeDecodeError:
            txt = raw.decode("latin-1")
        pw = txt.split(":", 1)[1].strip()
    except Exception:
        return False
    return hmac.compare_digest(pw.encode(), want.encode())


def link_login(req, query_key, path):
    """?k=KEY → remember it in a cookie for a year and reload without the key in the address bar."""
    if not _key_ok(query_key):
        return False
    req.send_response(302)
    req.send_header("Set-Cookie", f"kj={query_key}; Max-Age=31536000; Path=/; HttpOnly; Secure; SameSite=Lax")
    req.send_header("Location", path or "/")
    req.send_header("Cache-Control", "no-store")
    req.end_headers()
    return True


def deny(req):
    msg = "Pristup je moguć samo preko privatnog linka (ili šifre sajta).".encode("utf-8")
    req.send_response(401)
    if (os.environ.get("SITE_PASSWORD") or "").strip():
        req.send_header("WWW-Authenticate", 'Basic realm="Keramika Jovanovic webshop", charset="UTF-8"')
    req.send_header("Content-Type", "text/plain; charset=utf-8")
    req.send_header("Cache-Control", "no-store")
    req.end_headers()
    req.wfile.write(msg)
