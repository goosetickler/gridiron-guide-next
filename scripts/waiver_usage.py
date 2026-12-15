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


def team_code(team):
    return {"LA": "LAR", "WSH": "WAS"}.get(team, team)


def game_usage(snap, stats):
    game = {"week": int(snap["week"])}
    pct = snap["offense_pct"]
    if snap["position"] != "K" and pct not in ("", "NA") and 0 <= float(pct) <= 1:
        game["snapPct"] = round(float(pct) * 100)
    if not stats:
        return game
    fields = {
        "QB": "attempts passing_yards passing_tds rushing_yards",
        "RB": "carries targets rushing_yards receiving_yards",
        "WR": "targets receiving_yards", "TE": "targets receiving_yards",
        "K": "fg_made fg_att fg_long pat_made pat_att",
    }
    position = key(snap["player"], snap["team"], snap["position"])[2]
    for field in fields.get(position, "").split() + ["receptions"]:
        if stats[field] not in ("", "NA"):
            game[field] = int(stats[field])
    # Mirror the app's Full PPR baseline. The UI adjusts for the selected mode.
    weights = {"passing_yards": .04, "passing_tds": 4, "passing_interceptions": -2,
               "rushing_yards": .1, "receiving_yards": .1, "rushing_tds": 6,
               "receiving_tds": 6, "receptions": 1, "fg_made": 3, "pat_made": 1}
    if all(stats[k] not in ("", "NA") for k in weights):
        game["points"] = round(sum(int(stats[k])*v for k,v in weights.items()), 2)
    return game


def enrich(data, snaps, stats, schedule):
    season = str(data["season"])
    games, by_id = {}, {}
    for row in snaps:
        if row["season"] == season and row["game_type"] == "REG" and row["gsis_id"].startswith("00-"):
            by_id.setdefault(row["gsis_id"], []).append(row)
            games.setdefault(key(row["player"], row["team"], row["position"]), []).append(row)
    box = {(r["game_id"], r["player_id"]): r for r in stats
           if r["season"] == season and r["season_type"] == "REG"}
    fixtures = {}
    for row in schedule:
        if row["season"] != season or row["game_type"] != "REG":
            continue
        away, home = team_code(row["away_team"]), team_code(row["home_team"])
        w = int(row["week"])
        fixtures[away, w] = "@ " + home
        fixtures[home, w] = "vs " + away
    for week, entry in data["weeks"].items():
        w = int(week)
        for player in entry["players"]:
            player.pop("usage", None)
            player.pop("matchup", None)
            team = team_code(player["team"])
            for upcoming in range(w, 19):
                if (team, upcoming) in fixtures:
                    player["matchup"] = {"week": upcoming, "opponent": fixtures[team, upcoming]}
                    break
            matches = [r for r in games.get(key(player["name"], player["team"], player["position"]), [])
                       if int(r["week"]) < w]
            if len({r["gsis_id"] for r in matches}) != 1:
                continue
            appearances = [r for r in by_id[matches[0]["gsis_id"]] if int(r["week"]) < w]
            recent = sorted(appearances, key=lambda r: int(r["week"]))[-3:]
            history = [game_usage(r, box.get((r["game_id"], r["gsis_id"]))) for r in recent]
            player["usage"] = {**history[-1], "previous": history[:-1]}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("feed", nargs="?")
    parser.add_argument("--snaps")
    parser.add_argument("--stats")
    parser.add_argument("--games")
    parser.add_argument("--embed", action="store_true")
    args = parser.parse_args()
    data = json.loads(Path(args.feed).read_bytes() if args.feed else urlopen(FEED, timeout=30).read())
    season = int(data["season"])
    enrich(data, rows(args.snaps, "snap_counts", f"snap_counts_new_{season}.csv"),
           rows(args.stats, "stats_player", f"stats_player_week_{season}.csv"),
           rows(args.games, "schedules", "games.csv"))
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
