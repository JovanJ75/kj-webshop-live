"""Daily job (GitHub Actions): copy all order emails into data/archive.json,
so orders stay on the site even after the emails are moved or deleted."""
import json, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "api"))
import _kj  # noqa: E402

path = os.path.join(os.path.dirname(__file__), "..", "data", "archive.json")
try:
    archive = {o["id"]: o for o in json.load(open(path, encoding="utf-8"))}
except FileNotFoundError:
    archive = {}
fresh, cancelled = _kj.fetch(os.environ["IMAP_PASSWORD"], days=400)
for o in fresh:
    archive[o["id"]] = o
for x in list(_kj.CFG["exclude"]) + list(cancelled):
    archive.pop(x, None)
data = sorted(archive.values(), key=lambda o: o["time"])
new = json.dumps(data, ensure_ascii=False, indent=0)
old = open(path, encoding="utf-8").read() if os.path.exists(path) else ""
if new != old:
    open(path, "w", encoding="utf-8").write(new)
print(f"{len(fresh)} emails read, {len(data)} orders in archive")
