"""Run before bundling, or pass a new waivers.json as argument and redirect stdout
to a separate enriched JSON file for weekly publication. No third-party packages.
"""
import argparse
import csv
import io
import json
import re
import unicodedata
from pathlib import Path
from urllib.request import urlopen

FEED = "https://goosetickler.github.io/streamline-/waivers.json"
INDEX = Path(__file__).resolve().parents[1] / "index.html"


def rows(source, tag, filename):
    raw = (Path(source).read_bytes() if source else
           urlopen(f"https://github.com/nflverse/nflverse-data/releases/download/{tag}/{filename}", timeout=60).read())
    return csv.DictReader(io.StringIO(raw.decode("utf-8-sig")))


def key(name, team, position):
    name = unicodedata.normalize("NFKD", name.lower()).encode("ascii", "ignore").decode()
    name = re.sub(r"\s+(jr|sr|ii|iii|iv)\.?$", "", name.strip())
    return re.sub("[^a-z]", "", name), {"LAR": "LA", "WSH": "WAS"}.get(team, team), "RB" if position == "HB" else position


def enrich(data, snaps, stats):
    season = str(data["season"])
    games = {}
    for row in snaps:
        if row["season"] == season and row["game_type"] == "REG" and row["gsis_id"].startswith("00-"):
            games.setdefault(key(row["player"], row["team"], row["position"]), []).append(row)
    targets = {(r["game_id"], r["player_id"]): int(r["targets"]) for r in stats
               if r["season"] == season and r["season_type"] == "REG" and r["targets"].isdigit()}
    for week, entry in data["weeks"].items():
        for player in entry["players"]:
            player.pop("usage", None)
            if player["position"] == "K":
                continue
            matches = [r for r in games.get(key(player["name"], player["team"], player["position"]), [])
                       if int(r["week"]) < int(week)]
            if len({r["gsis_id"] for r in matches}) != 1:
                continue
            game = max(matches, key=lambda r: int(r["week"]))
            usage = {"week": int(game["week"])}
            pct = game["offense_pct"]
            if pct not in ("", "NA") and 0 <= float(pct) <= 1:
                usage["snapPct"] = round(float(pct) * 100)
            count = targets.get((game["game_id"], game["gsis_id"]))
            if count is not None and player["position"] != "QB":
                usage["targets"] = count
            if len(usage) > 1:
                player["usage"] = usage


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("feed", nargs="?")
    parser.add_argument("--snaps")
    parser.add_argument("--stats")
    parser.add_argument("--embed", action="store_true")
    args = parser.parse_args()
    data = json.loads(Path(args.feed).read_bytes() if args.feed else urlopen(FEED, timeout=30).read())
    season = int(data["season"])
    enrich(data, rows(args.snaps, "snap_counts", f"snap_counts_new_{season}.csv"),
           rows(args.stats, "stats_player", f"stats_player_week_{season}.csv"))
    if args.embed:
        html = INDEX.read_text()
        start = html.index(">", html.index('<script id="waiverFallbackData"')) + 1
        end = html.index("</script>", start)
        old = json.loads(html[start:end])
        if season != old["season"] or not old["weeks"].keys() <= data["weeks"].keys():
            raise ValueError("Unexpected season or missing weeks")
        payload = json.dumps(data, separators=(",", ":")).replace("<", r"\u003c")
        INDEX.write_text(html[:start] + payload + html[end:])
    print(json.dumps(data, indent=2, ensure_ascii=False))
