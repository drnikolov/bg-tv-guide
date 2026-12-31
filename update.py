#!/usr/bin/env python3
"""Сваля ТВ програмата и записва schedule.json. Само стандартна библиотека.
Използване: python3 update.py [--days 7] [--out schedule.json]"""
import argparse, concurrent.futures, gzip, html, http.cookiejar, io, json, re, sys, time
import urllib.parse, urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from html.parser import HTMLParser
from zoneinfo import ZoneInfo

SOFIA = ZoneInfo("Europe/Sofia")
# id, име, група, номер в tv.dir.bg (0 = не се тегли оттам), имена в XMLTV източниците
M, N, F, P, D, K, O = "main", "news", "film", "sport", "doc", "kids", "other"
CHANNELS = [
    ("bnt1", "БНТ 1", M, 57, ["бнт1"]),
    ("btv", "bTV", M, 61, ["btv"]),
    ("nova", "NOVA", M, 60, ["novatv", "нователевизия"]),
    ("btvstory", "bTV Story", M, 74, ["btvstory"]),
    ("diemafamily", "Diema Family", M, 90, ["diemafamily", "диемафемили"]),
    ("axn", "AXN", M, 92, ["axn"]),
    ("star", "STAR Channel", M, 69, ["starchannel"]),
    ("natgeo", "National Geographic", M, 83, ["nationalgeographicchannel"]),
    ("discovery", "Discovery Channel", M, 4, ["discoverychannel"]),
    ("bnt2", "БНТ 2", O, 99, ["бнт2"]),
    ("bnt3", "БНТ 3", P, 82, []),
    ("bnt4", "БНТ 4", O, 64, []),
    ("novanews", "Nova News", N, 85, ["novanews"]),
    ("onair", "Bulgaria ON AIR", N, 100, ["българияонеър"]),
    ("euronews", "Euronews Bulgaria", N, 91, []),
    ("bloomberg", "Bloomberg TV Bulgaria", N, 65, ["bloombergtvbulgaria"]),
    ("kanal3", "Канал 3", N, 13, ["kanal3"]),
    ("skat", "СКАТ", N, 5, ["skattv", "скат"]),
    ("eurocom", "Евроком", N, 66, ["eurocom", "еврокомнктв"]),
    ("tv1", "TV1", N, 71, ["tv1"]),
    ("btvaction", "bTV Action", F, 95, ["btvaction"]),
    ("btvcinema", "bTV Cinema", F, 58, ["btvcinema"]),
    ("btvcomedy", "bTV Comedy", F, 81, ["btvcomedy"]),
    ("diema", "Diema", F, 63, ["diema", "диема"]),
    ("kinonova", "Kino Nova", F, 86, ["kinonova"]),
    ("moviestar", "MovieSTAR", F, 2, ["moviestar"]),
    ("nostalgia", "Nostalgia TV", F, 26, ["nostalgiatv"]),
    ("kanal4", "Канал 4", F, 76, ["kanal4"]),
    ("ring", "RING", P, 59, ["ring"]),
    ("novasport", "Nova Sport", P, 62, ["novasport", "новаспорт"]),
    ("diemasport", "Diema Sport", P, 16, ["diemasport"]),
    ("diemasport2", "Diema Sport 2", P, 31, ["diemasport2"]),
    ("diemasport3", "Diema Sport 3", P, 51, ["diemasport3"]),
    ("max1", "MAX Sport 1", P, 41, ["maxsport1"]),
    ("max2", "MAX Sport 2", P, 56, ["maxsport2"]),
    ("max3", "MAX Sport 3", P, 28, ["maxsport3"]),
    ("max4", "MAX Sport 4", P, 12, ["maxsport4"]),
    ("arena", "Vivacom Arena", O, 44, ["vivacomarena"]),
    ("voice", "The Voice", O, 88, ["thevoice"]),
    ("magic", "Magic TV", O, 75, ["magictv"]),
    ("codefashion", "Code Fashion TV", O, 10, ["codefashiontv"]),
    ("codehealth", "Code Health TV", O, 11, ["codehealthtv"]),
    ("supertoons", "Super Toons", K, 27, ["supertoons"]),
    # чужди канали с програма на български
    ("starlife", "STAR Life", F, 30, ["starlife"]),
    ("starcrime", "STAR Crime", F, 3, ["starcrime"]),
    ("axnblack", "AXN Black", F, 43, ["axnblack"]),
    ("axnwhite", "AXN White", F, 36, ["axnwhite"]),
    ("hbo", "HBO", F, 42, ["hbo"]),
    ("hbo3", "HBO 3", F, 15, ["hbo3"]),
    ("hbocomedy", "HBO Comedy", F, 0, ["hbocomedy"]),
    ("cinemax", "Cinemax", F, 21, ["cinemax"]),
    ("cinemax2", "Cinemax 2", F, 14, ["cinemax2"]),
    ("sky1", "SkyShowtime 1", F, 53, ["skyshowtime1"]),
    ("sky2", "SkyShowtime 2", F, 52, ["skyshowtime2"]),
    ("amc", "AMC", F, 0, ["amc"]),
    ("epicdrama", "Epic Drama", F, 45, ["epicdrama"]),
    ("dizi", "Dizi", F, 20, ["dizi"]),
    ("cinemania", "Cinemania", F, 54, ["cinemania"]),
    ("viasatkino", "Viasat Kino", F, 32, ["viasattv1000"]),
    ("filmbox", "FilmBox", F, 18, ["filmbox"]),
    ("filmboxextra", "FilmBox Extra", F, 34, ["filmboxextra"]),
    ("filmboxstars", "FilmBox Stars", F, 35, ["filmboxstars"]),
    ("cinestar", "CineStar TV", F, 29, ["cinestartv"]),
    ("cinestaraction", "CineStar Action", F, 33, ["cinestartvactionandthriller"]),
    ("pickbox", "Pickbox TV", F, 0, ["pickboxtv"]),
    ("natgeowild", "Nat Geo Wild", D, 8, ["natgeowild"]),
    ("animalplanet", "Animal Planet", D, 23, ["animalplanet"]),
    ("history", "History", D, 38, ["history"]),
    ("history2", "History 2", D, 39, ["thehistorychannel2"]),
    ("viasatexplore", "Viasat Explore", D, 73, ["viasatexplorer"]),
    ("viasathistory", "Viasat History", D, 68, ["viasathistory"]),
    ("viasatnature", "Viasat Nature", D, 77, ["viasatnature"]),
    ("viasatcrime", "Viasat True Crime", D, 89, []),
    ("crimeinv", "Crime & Investigation", D, 48, ["crimeandinvestigation"]),
    ("idisc", "Investigation Discovery", D, 55, ["investigationdiscovery"]),
    ("lovenature", "Love Nature", D, 93, []),
    ("tlc", "TLC", D, 19, ["tlcbalkans"]),
    ("hgtv", "HGTV", D, 22, ["hgtv"]),
    ("food", "Food Network", D, 40, ["foodnetwork"]),
    ("kitchen24", "24Kitchen", D, 96, ["24kitchen"]),
    ("travel", "Travel Channel", D, 72, ["travelchannel"]),
    ("eurosport1", "Eurosport 1", P, 67, ["eurosport"]),
    ("eurosport2", "Eurosport 2", P, 50, ["eurosport2"]),
    ("eurosport4k", "Eurosport 4K", P, 37, ["eurosport4k"]),
    ("fightklub", "Fightklub", P, 24, ["fightklub"]),
    ("cartoonnetwork", "Cartoon Network", K, 84, ["cartoonnetwork"]),
    ("cartoonito", "Cartoonito", K, 80, []),
    ("disney", "Disney Channel", K, 70, ["disneychannel"]),
    ("nickelodeon", "Nickelodeon", K, 78, ["nickelodeon"]),
    ("nickjr", "Nick Jr.", K, 97, ["nickjr"]),
    ("nicktoons", "Nicktoons", K, 94, ["nicktoons"]),
    ("davinci", "Da Vinci", K, 0, ["davincilearning"]),
    ("cnn", "CNN", N, 47, ["cnn"]),
    ("bbcnews", "BBC News", N, 49, ["bbcnews"]),
    ("euronewsint", "Euronews", N, 46, ["euronews"]),
    ("dw", "DW", N, 7, ["dwtv"]),
    ("france24", "France 24", N, 1, ["france24"]),
    ("aljazeera", "Al Jazeera", N, 9, ["aljazeera"]),
    ("rtl", "RTL", O, 6, ["rtl"]),
    ("mtv", "MTV Europe", O, 25, ["mtveurope"]),
]
XMLTV = [("epgshare01.online", "https://epgshare01.online/epgshare01/epg_ripper_BG1.xml.gz"),
         ("iptv-epg.org", "https://iptv-epg.org/files/epg-bg.xml")]

opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
opener.addheaders = [("User-Agent", "Mozilla/5.0 (compatible; tv-programa/1.0)")]


def get(url, data=None, headers=None):
    req = urllib.request.Request(url, data, headers or {})
    with opener.open(req, timeout=60) as r:
        return r.read()


def norm(s):
    return re.sub(r"[^0-9a-zа-я]", "", re.sub(r"(\.bg)+$|\bhd\b", "", s.lower().strip()))


def clean(s):
    return re.sub(r"\s+", " ", html.unescape(s or "")).strip().lstrip("?\ufeff ")


def xt(s):
    m = re.match(r"(\d{12})(\d\d)?\s*([+-]\d{4})?", s or "")
    if not m:
        return None
    d = datetime.strptime(m[1], "%Y%m%d%H%M")
    d = datetime.strptime(m[1] + m[3], "%Y%m%d%H%M%z") if m[3] else d.replace(tzinfo=timezone.utc)
    return int(d.timestamp() // 60)


def split_title(t, d):
    """„Заглавие - дълго описание“ в едно поле се разделя."""
    head, sep, tail = t.partition(" - ")
    return (head, tail) if sep and not d and len(tail) > 40 else (t, d)


def from_xmltv(raw):
    """Връща {канал: [списък за всяко id в източника]}."""
    if raw[:2] == b"\x1f\x8b":
        raw = gzip.decompress(raw)
    want = {n: c[0] for c in CHANNELS for n in c[4]}
    got = {}
    for _, el in ET.iterparse(io.BytesIO(raw)):
        if el.tag == "programme":
            i = el.get("channel") or ""
            s, e, t = xt(el.get("start")), xt(el.get("stop")), clean(el.findtext("title"))
            if norm(i) in want and s and e and e > s and t:
                t, d = split_title(t, clean(el.findtext("desc")))
                got.setdefault(i, []).append([s, e, t, d])
            el.clear()
    out = {}
    for i, ps in got.items():
        out.setdefault(want[norm(i)], []).append(sorted(ps))
    return out


class DirItems(HTMLParser):
    """Вади (колона, час, заглавие) от .broadcast-item."""
    def __init__(self):
        super().__init__()
        self.labels, self.items, self.field, self.depth = [], [], None, 0

    def handle_starttag(self, tag, attrs):
        cls = (dict(attrs).get("class") or "").split()
        if "broadcast-item-name" in cls:
            self.labels.append("")
        if "broadcast-item" in cls:
            self.items.append([len(self.labels) - 1, "", ""])
        f = 3 if "broadcast-item-name" in cls else 1 if "broadcast-time" in cls else 2 if "broadcast-title" in cls else None
        if f and (self.items or f == 3):
            self.field, self.depth = f, 1
        elif self.field and tag not in ("br", "img", "input", "hr"):
            self.depth += 1

    def handle_endtag(self, tag):
        if self.field:
            self.depth -= 1
            if self.depth <= 0:
                self.field = None

    def handle_data(self, d):
        if self.field == 3:
            self.labels[-1] += d
        elif self.field:
            self.items[-1][self.field] += d


def label_day(label, today):
    label = label.strip().lower()
    rel = {"вчера": -1, "днес": 0, "утре": 1}
    if label in rel:
        return today + timedelta(days=rel[label])
    m = re.match(r"(\d\d?)\.(\d\d?)$", label)
    if m:
        for i in range(-10, 15):
            d = today + timedelta(days=i)
            if (d.day, d.month) == (int(m[1]), int(m[2])):
                return d
    return None


def parse_dir(markup, today):
    """Една страница съдържа няколко дни в отделни колони, всяка със свой етикет."""
    p = DirItems()
    p.feed(markup)
    days = [label_day(x, today) for x in p.labels]
    out, prev, last = [], None, None
    for col, tm, title in p.items:
        m = re.search(r"(\d{1,2}):(\d\d)", tm)
        title = re.sub(r"\s+,", ",", clean(title))
        if col < 0 or not days[col] or not m or not title:
            continue
        if col != last:
            prev, last = None, col
        d = days[col]
        at = datetime(d.year, d.month, d.day, int(m[1]), int(m[2]), tzinfo=SOFIA)
        while prev and at < prev:           # след полунощ
            at += timedelta(days=1)
        prev = at
        out.append([int(at.timestamp() // 60), None, title, ""])
    return out


def from_dir(channels, days):
    """Отговорите са по няколко MB, затова се ползва само за канали без друг източник."""
    token = json.loads(get("https://tv.dir.bg/init"))["csrfToken"]
    today = datetime.now(SOFIA).date()

    def one(job):
        cid, num, day = job
        body = urllib.parse.urlencode({"_token": token, "channel": num, "day": day.isoformat()}).encode()
        try:
            r = json.loads(get("https://tv.dir.bg/load/programs", body, {"X-Requested-With": "XMLHttpRequest"}))
            return cid, parse_dir(r.get("html", ""), today) if r.get("status") is True else []
        except Exception as ex:
            print(f"  {cid} {day}: {ex}", file=sys.stderr)
            return cid, []

    jobs = [(c[0], c[3], today + timedelta(days=i)) for c in channels if c[3] for i in range(0, days, 3)]
    found = {}
    with concurrent.futures.ThreadPoolExecutor(3) as ex:    # щадим сайта
        for cid, ps in ex.map(one, jobs):
            found.setdefault(cid, {}).update({p[0]: p for p in ps})
    out = {}
    for cid, by in found.items():
        ps = [by[k] for k in sorted(by)]
        for a, b in zip(ps, ps[1:]):
            a[1] = min(b[0], a[0] + 360)
        if ps:
            ps[-1][1] = ps[-1][0] + 60
            out[cid] = [ps]
    return out


def merge(sources, lo, hi):
    """Първият източник води; следващите само продължават програмата след неговия край."""
    res = []
    for cid, name, group, *_ in CHANNELS:
        rows, used = [], []
        for src, d in sources:
            for ps in sorted(d.get(cid, []), key=lambda x: x[-1][1]):
                end = rows[-1][1] if rows else lo
                n = 0
                for p in ps:
                    if p[1] <= lo or p[0] >= hi or (rows and p[0] < end - 5):
                        continue
                    if rows and p[0] < rows[-1][1]:
                        if p[0] <= rows[-1][0]:
                            continue
                        rows[-1][1] = p[0]
                    rows.append(list(p))
                    n += 1
                if n and src not in used:
                    used.append(src)
        res.append({"id": cid, "name": name, "group": group, "source": used, "programmes": rows})
    return res


def main():
    a = argparse.ArgumentParser()
    a.add_argument("--days", type=int, default=7)
    a.add_argument("--out", default="schedule.json")
    o = a.parse_args()
    sources = []

    def load(name, fn):
        try:
            d = fn()
            print(f"{name}: {len(d)} канала")
            sources.append((name, d))
        except Exception as ex:
            print(f"{name}: неуспех: {ex}", file=sys.stderr)

    for n, u in XMLTV:
        load(n, lambda: from_xmltv(get(u)))
    # липсващи канали и такива, чиято програма свършва до 24 часа
    soon = int(time.time() // 60) + 1440
    missing = [c for c in CHANNELS
               if max((ps[-1][1] for _, d in sources for ps in d.get(c[0], [])), default=0) < soon]
    if missing:
        load("tv.dir.bg", lambda: from_dir(missing, o.days))
    now = datetime.now(SOFIA)
    lo = int(now.replace(hour=0, minute=0).timestamp() // 60) - 1440
    chans = merge(sources, lo, lo + (o.days + 2) * 1440)
    if not any(c["programmes"] for c in chans):
        sys.exit("Няма данни от нито един източник; старият файл остава.")
    for c in chans:
        print(f"  {c['name']:<20} {len(c['programmes']):>4} предавания  {', '.join(c['source']) or 'ЛИПСВА'}")
    with open(o.out, "w", encoding="utf-8") as f:
        f.write('{"updated":%d,"channels":[\n' % int(time.time() // 60))
        f.write(",\n".join(json.dumps(c, ensure_ascii=False, separators=(",", ":")) for c in chans))
        f.write("\n]}\n")


if __name__ == "__main__":
    main()
