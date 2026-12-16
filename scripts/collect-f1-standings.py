"""Publish the latest completed F1DB round without touching the last good file on failure."""
import io
import json
import math
import os
import time
from urllib.error import HTTPError, URLError
import zipfile
from pathlib import Path
from urllib.request import Request, urlopen

LATEST = "https://api.github.com/repos/f1db/f1db/releases/latest"
REPO = "https://github.com/f1db/f1db"
DEST = Path("data/f1-standings.json")


def download(url):
    request = Request(url, headers={"User-Agent": "Gridiron-Guide-collector"})
    token = os.getenv("GITHUB_TOKEN")
    if url == LATEST and token:
        # Never forward credentials to redirects or release asset hosts.
        request.add_unredirected_header("Authorization", "Bearer " + token)

    for attempt in range(3):
        delay = 5 * 2**attempt
        try:
            with urlopen(request, timeout=45) as response:
                return response.read()
        except HTTPError as error:
            limited = error.code == 429 or (error.code == 403 and (
                error.headers.get("X-RateLimit-Remaining") == "0"
                or "Retry-After" in error.headers or "rate limit" in str(error.reason).lower()))
            if attempt == 2 or not (limited or 500 <= error.code < 600):
                raise
            retry = error.headers.get("Retry-After", "")
            reset = error.headers.get("X-RateLimit-Reset", "")
            if retry.isdigit():
                delay = max(delay, int(retry))
            elif limited and reset.isdigit() and error.headers.get("X-RateLimit-Remaining") == "0":
                delay = max(delay, int(reset) - int(time.time()) + 1)
            elif limited:
                delay = 60
            if delay > 120:
                raise  # Preserve time for the other sports.
        except (URLError, TimeoutError):
            if attempt == 2:
                raise
        print(f"F1DB request failed; retrying in {delay}s", flush=True)
        time.sleep(delay)


def collect(release, archive):
    def table(name):
        return json.loads(archive.read(f"f1db-{name}.json"))

    def round_key(row):
        return row["year"], row["round"], row["raceId"]

    drivers = table("races-driver-standings")
    constructors = table("races-constructor-standings")
    key = max(map(round_key, drivers))
    if key != max(map(round_key, constructors)):
        raise ValueError("Driver and constructor rounds disagree")
    year, number, race_id = key
    race = next(r for r in table("races") if r["id"] == race_id)
    gp = next(r for r in table("grands-prix") if r["id"] == race["grandPrixId"])

    def standings(rows, entity, names):
        lookup = {r["id"]: r["name"] for r in table(names)}
        selected = sorted((r for r in rows if round_key(r) == key), key=lambda r: r["positionDisplayOrder"])
        ids = [r[entity] for r in selected]
        if len(ids) < 2 or len(set(ids)) != len(ids):
            raise ValueError("Incomplete or duplicate standings")
        result = []
        for row in selected:
            if not math.isfinite(row["points"]):
                raise ValueError("Invalid points")
            result.append(dict(position=row["positionText"], name=lookup[row[entity]], points=row["points"]))
        return result

    driver_names = {r["id"]: r["name"] for r in table("drivers")}
    races = {r["id"]: r for r in table("races") if r["year"] == year}
    gp_names = {r["id"]: r["name"] for r in table("grands-prix")}
    by_round = {}
    for row in sorted(table("races-race-results"), key=lambda r: r["positionDisplayOrder"]):
        if row["year"] != year or row["round"] > number:
            continue
        race_info = races[row["raceId"]]
        weekend = by_round.setdefault(row["round"], dict(round=row["round"], date=race_info["date"],
            name=gp_names[race_info["grandPrixId"]], entries=[]))
        weekend["entries"].append(dict(position=row["positionText"], name=driver_names[row["driverId"]],
                                       points=row["points"] or 0))
    if number not in by_round or any(len(r["entries"]) < 2 for r in by_round.values()):
        raise ValueError("Missing race classifications")
    results = [by_round[n] for n in sorted(by_round, reverse=True)]

    sessions = []
    circuits = {r["id"]: r["name"] for r in table("circuits")}
    for race_info in table("races"):
        if race_info["year"] < year:
            continue
        for field, label in (("freePractice1", "Practice 1"), ("freePractice2", "Practice 2"),
                             ("freePractice3", "Practice 3"), ("sprintQualifying", "Sprint Qualifying"),
                             ("sprintRace", "Sprint"), ("qualifying", "Qualifying"), ("", "Race")):
            date = race_info.get(field + "Date" if field else "date")
            time = race_info.get(field + "Time" if field else "time")
            if date and time:
                sessions.append(dict(id=f"{race_info['year']}-{race_info['round']}-{label}",
                                     dateTime=f"{date}T{time}Z", status="pre", session=label,
                                     raceName=gp_names[race_info["grandPrixId"]] + " Grand Prix",
                                     raceRound=race_info["round"], venue=circuits[race_info["circuitId"]]))
    if not sessions:
        raise ValueError("No timed race sessions")
    return dict(sessions=sessions, results=results, season=year, round=number, grandPrix=gp["name"], release=release["tag_name"],
                updatedAt=release["published_at"], drivers=standings(drivers, "driverId", "drivers"),
                constructors=standings(constructors, "constructorId", "constructors"),
                attribution=dict(credit="F1DB by Marcel Overdijk and contributors", source=release["html_url"],
                                 license="CC BY 4.0", licenseUrl="https://creativecommons.org/licenses/by/4.0/",
                                 changes="Selected scheduled sessions, season race results and latest championship standings, joined names, and reformatted positions and points."))


if __name__ == "__main__":
    release = json.loads(download(LATEST))
    previous = json.loads(DEST.read_text()) if DEST.exists() else {}
    if previous.get("release") != release["tag_name"] or not previous.get("sessions"):
        url = next(a["browser_download_url"] for a in release["assets"] if a["name"] == "f1db-json-splitted.zip")
        with zipfile.ZipFile(io.BytesIO(download(url))) as archive:
            snapshot = collect(release, archive)
        if (snapshot["season"], snapshot["round"]) < (previous.get("season", 0), previous.get("round", 0)):
            raise ValueError("Refusing older standings")
        temporary = DEST.with_suffix(".tmp")
        temporary.write_text(json.dumps(snapshot, indent=2, ensure_ascii=False) + "\n")
        temporary.replace(DEST)
