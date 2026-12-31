#!/usr/bin/env python3
"""Прави site/play/ – вариантът за Google Play: без лога, без описания и без бутон за дарения."""
import json, shutil, sys
from pathlib import Path

site = Path(sys.argv[1] if len(sys.argv) > 1 else "site")
out = site / "play"
shutil.rmtree(out, ignore_errors=True)
(out / "icons").mkdir(parents=True)
for f in (site / "icons").iterdir():
    shutil.copy(f, out / "icons")
for n in ("manifest.webmanifest", "privacy.html"):
    shutil.copy(site / n, out)


def swap(text, pairs):
    for a, b in pairs:
        if text.count(a) != 1:
            sys.exit(f"play.py: очаквах точно едно „{a[:60]}“, има {text.count(a)}")
        text = text.replace(a, b)
    return text


(out / "index.html").write_text(swap((site / "index.html").read_text("utf-8"), [
    ('<img class="lg" src="logos/${encodeURIComponent(c.id)}.png" alt="">', ""),
    ("<p>${p[3]?esc(p[3]):'Няма описание за това предаване.'}</p>", ""),
]), "utf-8")
(out / "sw.js").write_text(swap((site / "sw.js").read_text("utf-8"), [
    ("  const j=await(await c.match('schedule.json')).json();\n  await Promise.allSettled(j.channels.map(x=>c.add(`logos/${x.id}.png`)));\n", ""),
]), "utf-8")
cfg = json.loads((site / "push.json").read_text("utf-8"))
cfg["coffee"] = ""
(out / "push.json").write_text(json.dumps(cfg), "utf-8")
data = json.loads((site / "schedule.json").read_text("utf-8"))
for c in data["channels"]:
    c.pop("source", None)
    for p in c["programmes"]:
        p[3] = ""
(out / "schedule.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), "utf-8")
print("site/play готов:", len(data["channels"]), "канала")
