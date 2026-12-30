#!/usr/bin/env python3
"""Bay Elit fikstürlerini ve takım istatistiklerini ESPN'in açık verilerinden günceller."""
import argparse
import copy
import gzip
import json
import math
import os
import re
import sys
import tempfile
import time
import unicodedata
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path

LEAGUES = [
    ("tur.1", "Trendyol Süper Lig"),
    ("uefa.champions", "UEFA Şampiyonlar Ligi"),
    ("uefa.europa", "UEFA Avrupa Ligi"),
    ("eng.1", "Premier Lig"),
    ("esp.1", "La Liga"),
    ("ita.1", "Serie A"),
    ("ger.1", "Bundesliga"),
    ("fra.1", "Ligue 1"),
    ("ned.1", "Eredivisie"),
    ("por.1", "Primeira Liga"),
]
TR = timezone(timedelta(hours=3))
ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "spor" / "bay-elit" / "matches.json"
LOOKAHEAD_DAYS = 21
FALLBACK_DAYS = 42
ARCHIVE_LIMIT = 200
SCOREBOARD = "https://site.api.espn.com/apis/site/v2/sports/soccer/{}/scoreboard?dates={}&limit=1000"
STANDINGS = "https://site.api.espn.com/apis/v2/sports/soccer/{}/standings"


def parse_time(value):
    result = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    if result.tzinfo is None:
        raise ValueError("Saat dilimi olmayan tarih")
    return result.astimezone(TR)


def get_json(url):
    last = None
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers={
                "User-Agent": "Mozilla/5.0",
                "Accept": "application/json",
                "Accept-Encoding": "gzip",
            })
            with urllib.request.urlopen(req, timeout=15) as response:
                raw = response.read()
                if response.headers.get("Content-Encoding", "").lower() == "gzip":
                    raw = gzip.decompress(raw)
            data = json.loads(raw)
            if not isinstance(data, dict):
                raise ValueError("Beklenmeyen veri yanıtı")
            return data
        except urllib.error.HTTPError as exc:
            last = exc
            if exc.code not in (429, 500, 502, 503, 504):
                break
            retry = exc.headers.get("Retry-After", "") if exc.headers else ""
            delay = min(int(retry), 10) if retry.isdigit() else 2 ** attempt
        except (urllib.error.URLError, TimeoutError, OSError, ValueError) as exc:
            last = exc
            delay = 2 ** attempt
        if attempt < 2:
            time.sleep(delay)
    raise RuntimeError(f"{url}: {last}")


def months_between(start, end):
    year, month = start.year, start.month
    result = []
    while (year, month) <= (end.year, end.month):
        result.append(f"{year:04d}{month:02d}")
        month += 1
        if month == 13:
            year, month = year + 1, 1
    return result


def integer(value):
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    if not math.isfinite(value) or value < 0 or int(value) != value:
        return None
    return int(value)


def read_standings(node):
    result = {}
    for entry in (node.get("standings") or {}).get("entries") or []:
        team = entry.get("team") or {}
        stats = {s.get("name"): s.get("value") for s in entry.get("stats") or []}
        values = {
            "played": integer(stats.get("gamesPlayed")),
            "gf": integer(stats.get("pointsFor")),
            "ga": integer(stats.get("pointsAgainst")),
            "points": integer(stats.get("points")),
        }
        if team.get("id") is not None:
            result[str(team["id"])] = values if all(v is not None for v in values.values()) else None
    for child in node.get("children") or []:
        result.update(read_standings(child))
    return result


def normalize(value):
    text = unicodedata.normalize("NFKD", str(value).casefold().replace("ı", "i"))
    return re.sub(r"[^a-z0-9]", "", "".join(c for c in text if not unicodedata.combining(c)))


def similar(a, b):
    a, b = normalize(a), normalize(b)
    return a == b or (min(len(a), len(b)) >= 4 and (a in b or b in a))


def load_previous():
    if not OUTPUT.exists():
        return {"schema": 1, "matches": [], "archive": []}
    data = json.loads(OUTPUT.read_text(encoding="utf-8"))
    if data.get("schema") != 1 or not isinstance(data.get("matches"), list):
        raise ValueError("Mevcut matches.json beklenen yapıda değil")
    return data


def event_status(competition, event):
    info = (competition.get("status") or event.get("status") or {}).get("type") or {}
    name = info.get("name", "")
    if name == "STATUS_POSTPONED":
        return "postponed"
    if name in ("STATUS_CANCELED", "STATUS_CANCELLED", "STATUS_ABANDONED"):
        return "cancelled"
    if info.get("completed") is True:
        return "finished"
    if info.get("state") == "pre":
        return "scheduled"
    if info.get("state") == "in":
        return "live"
    return "unknown"


def score(competitor):
    value = competitor.get("score")
    if isinstance(value, dict):
        value = value.get("value")
    if isinstance(value, str) and value.isdigit():
        return int(value)
    return integer(value)


def find_previous(espn_id, league, home, away, kickoff, previous):
    for old in previous:
        if old.get("espnId") == espn_id or str(old.get("id")) == "espn-" + espn_id:
            return old
    for old in previous:
        if old.get("espnId") or old.get("league") != league:
            continue
        if abs((parse_time(old["kickoff"]) - kickoff).total_seconds()) > 12 * 3600:
            continue
        hs, aw = similar(old["home"], home), similar(old["away"], away)
        if hs and aw:
            return old
    return None


def fetch_league(league, now, previous):
    code, name = league
    today = now.date()
    end = today + timedelta(days=LOOKAHEAD_DAYS)
    old_league = [m for m in previous if m.get("league") == name]

    # ESPN'in günlük/aylık sorguları ABD saatine göre olabileceği için bir önceki günü de al.
    wanted = set(months_between(today - timedelta(days=1), end))
    for old in old_league:
        day = parse_time(old["kickoff"]).date()
        if today - timedelta(days=7) <= day < today and old.get("status") not in ("finished", "cancelled", "postponed"):
            wanted.update(months_between(day - timedelta(days=1), day))

    events = {}
    fetched = set()

    def fetch_month(month):
        if month in fetched:
            return
        data = get_json(SCOREBOARD.format(code, month))
        leagues = data.get("leagues") or []
        if not leagues or leagues[0].get("slug") != code:
            raise ValueError(f"{code}: beklenmeyen lig yanıtı")
        if not isinstance(data.get("events"), list):
            raise ValueError(f"{code}: fikstür listesi bulunamadı")
        for event in data["events"]:
            if event.get("id"):
                events[str(event["id"])] = event
        fetched.add(month)

    for month in sorted(wanted):
        fetch_month(month)

    standings = get_json(STANDINGS.format(code))
    table = read_standings(standings)
    season = (standings.get("season") or {}).get("year")

    parsed = {}

    def parse_events():
        for espn_id, event in events.items():
            competitions = event.get("competitions") or []
            if not competitions:
                continue
            comp = competitions[0]
            sides = {c.get("homeAway"): c for c in comp.get("competitors") or []}
            if "home" not in sides or "away" not in sides:
                continue
            home, away = sides["home"], sides["away"]
            ht, at = home.get("team") or {}, away.get("team") or {}
            hn, an = ht.get("displayName"), at.get("displayName")
            if not hn or not an:
                continue
            if any(n.strip().upper() in ("TBD", "TBA", "TO BE DETERMINED") for n in (hn, an)):
                continue
            if str(ht.get("id")) in ("-1", "-2", "None") or str(at.get("id")) in ("-1", "-2", "None"):
                continue
            kickoff = parse_time(comp.get("date") or event["date"])
            status = event_status(comp, event)
            event_season = (event.get("season") or {}).get("year")
            same_season = season is None or event_season is None or season == event_season
            old = find_previous(espn_id, name, hn, an, kickoff, old_league)
            match = {
                "id": str(old["id"]) if old else "espn-" + espn_id,
                "espnId": espn_id,
                "league": name,
                "kickoff": kickoff.isoformat(),
                "home": hn,
                "away": an,
                "homeStats": copy.deepcopy(table.get(str(ht["id"]))) if same_season else None,
                "awayStats": copy.deepcopy(table.get(str(at["id"]))) if same_season else None,
                "status": status,
            }
            if comp.get("timeValid") is False:
                match["timeValid"] = False
            # Başlamış maçlarda önceden yayımlanan maç öncesi istatistikleri koru.
            if old and (status != "scheduled" or kickoff <= now):
                match["homeStats"] = copy.deepcopy(old.get("homeStats"))
                match["awayStats"] = copy.deepcopy(old.get("awayStats"))
            if old and old.get("note"):
                match["note"] = old["note"]
            if status == "finished":
                hs, aws = score(home), score(away)
                if hs is not None and aws is not None:
                    match["finalScore"] = [hs, aws]
            parsed[espn_id] = match

    def upcoming(m, last_day):
        day = parse_time(m["kickoff"]).date()
        return m["status"] == "scheduled" and today <= day <= last_day and (
            parse_time(m["kickoff"]) > now or (m.get("timeValid") is False and day == today)
        )

    parse_events()
    fallback = False
    if not any(upcoming(m, end) for m in parsed.values()):
        fallback_end = today + timedelta(days=FALLBACK_DAYS)
        for month in months_between(end, fallback_end):
            fetch_month(month)
        parse_events()
        later = sorted(
            (m for m in parsed.values() if upcoming(m, fallback_end)),
            key=lambda m: parse_time(m["kickoff"]),
        )
        fallback = bool(later)
    else:
        later = []

    selected = {}
    for m in parsed.values():
        day = parse_time(m["kickoff"]).date()
        if today <= day <= end and m["status"] in ("scheduled", "live", "finished"):
            selected[m["id"]] = m
    if later:
        first = parse_time(later[0]["kickoff"]).date()
        for m in later:
            if parse_time(m["kickoff"]).date() <= first + timedelta(days=2):
                selected[m["id"]] = m

    by_id = {m["id"]: m for m in parsed.values()}
    archived = {}
    for old in old_league:
        m = by_id.get(str(old["id"]), old)
        mid = str(m["id"])
        if mid in selected:
            continue
        kickoff = parse_time(m["kickoff"])
        if kickoff.date() < today:
            archived[mid] = m
        elif kickoff <= now and m["status"] in ("cancelled", "postponed"):
            archived[mid] = m
    return list(selected.values()), list(archived.values()), fallback


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--auto", action="store_true", help="Aynı gün içinde saatte bir güncelle")
    args = parser.parse_args()
    now = datetime.now(TR).replace(microsecond=0)
    previous = load_previous()
    if args.auto and previous.get("autoUpdated") and previous.get("date") == now.date().isoformat():
        try:
            age = now - parse_time(previous["updated"])
            if timedelta(0) <= age < timedelta(minutes=55):
                print("Bay Elit verisi güncel; bu çalıştırma atlandı.")
                return 0
        except (KeyError, ValueError):
            pass

    old_matches = previous.get("matches") or []
    old_archive = previous.get("archive") or []
    previous_by_id = {}
    for m in [*old_archive, *old_matches]:
        previous_by_id[str(m["id"])] = m
    all_previous = list(previous_by_id.values())

    def worker(league):
        try:
            return league, fetch_league(league, now, all_previous), None
        except Exception as exc:
            return league, None, exc

    with ThreadPoolExecutor(max_workers=4) as pool:
        results = list(pool.map(worker, LEAGUES))

    current, archived = [], []
    errors = 0
    leagues = []
    old_leagues = {l.get("id"): l for l in previous.get("leagues") or [] if isinstance(l, dict)}
    for (code, name), result, error in results:
        if error is None:
            selected, history, fallback = result
            current.extend(selected)
            archived.extend(history)
            count = sum(m["status"] == "scheduled" and parse_time(m["kickoff"]) > now for m in selected)
            leagues.append({"id": code, "name": name, "updated": now.isoformat()})
            print(f"{name}: {count} yaklaşan maç" + (" (sonraki ilk maç haftası)" if fallback else ""))
        else:
            errors += 1
            print(f"HATA {name}: {error}", file=sys.stderr)
            for m in all_previous:
                if m.get("league") != name:
                    continue
                was_archive = all(str(x.get("id")) != str(m["id"]) for x in old_matches)
                day = parse_time(m["kickoff"]).date()
                if was_archive or day < now.date():
                    archived.append(m)
                elif day <= now.date() + timedelta(days=FALLBACK_DAYS):
                    current.append(m)
            leagues.append(old_leagues.get(code) or {"id": code, "name": name})

    if errors == len(LEAGUES):
        print("Hiçbir lig güncellenemedi; mevcut dosya korunuyor.", file=sys.stderr)
        return 1

    known = {name for _, name in LEAGUES}
    for m in all_previous:
        if m.get("league") not in known:
            archived.append(m)

    order = {name: i for i, (_, name) in enumerate(LEAGUES)}
    current.sort(key=lambda m: (parse_time(m["kickoff"]), order.get(m["league"], 99), m["home"]))
    current_ids = {m["id"] for m in current}
    unique_archive = {}
    for m in archived:
        if str(m["id"]) not in current_ids:
            unique_archive[str(m["id"])] = m
    archive = sorted(unique_archive.values(), key=lambda m: parse_time(m["kickoff"]), reverse=True)[:ARCHIVE_LIMIT]

    updated_dates = [l["updated"][:10] for l in leagues if l.get("updated")]
    data = {
        "schema": 1,
        "updated": now.isoformat(),
        "date": now.date().isoformat(),
        "statsDate": min(updated_dates) if updated_dates else now.date().isoformat(),
        "autoUpdated": True,
        "leagues": leagues,
        "sources": [
            {"name": f"ESPN · {name} fikstür ve takım istatistikleri", "url": f"https://www.espn.com/soccer/scoreboard/_/league/{code}"}
            for code, name in LEAGUES
        ],
        "archive": archive,
    }
    # Mevcut alan sırasını koru.
    data = {
        **{k: v for k, v in data.items() if k != "archive"},
        "matches": current,
        "archive": archive,
    }
    temp = None
    try:
        with tempfile.NamedTemporaryFile("w", encoding="utf-8", dir=OUTPUT.parent, prefix=".matches-", suffix=".tmp", delete=False) as f:
            temp = f.name
            json.dump(data, f, ensure_ascii=False, indent=2)
            f.write("\n")
        os.chmod(temp, 0o644)
        os.replace(temp, OUTPUT)
    finally:
        if temp and os.path.exists(temp):
            os.unlink(temp)
    # Kısmi hata durumunda güncel ligleri yayımlamak için uyarı ver; iş akışı bu veriyi kaydeder.
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
