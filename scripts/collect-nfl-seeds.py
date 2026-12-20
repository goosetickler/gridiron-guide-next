"""Extract only official NFL conference seeds, preserving the last valid field."""
import json
import re
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

source = "https://www.nfl.com/standings/playoff-picture"
now = datetime.now(timezone.utc)
season = now.year - int(now.month <= 2)
if now.month not in (10, 11, 12, 1):
    sys.exit(0)
page = (Path(sys.argv[1]).read_text() if len(sys.argv)>1 else
        urllib.request.urlopen(source, timeout=20).read().decode())
teams = {"AFC": "BUF MIA NE NYJ BAL CIN CLE PIT HOU IND JAX TEN DEN KC LAC LV",
         "NFC": "DAL NYG PHI WSH CHI DET GB MIN ATL CAR NO TB ARI LAR SF SEA"}
field = {c: [None]*10 for c in teams}
records = {}
aliases = {"AZ":"ARI","WAS":"WSH","LA":"LAR","JAC":"JAX"}
for hit in re.finditer(r'"team":(?=\{")',page.replace('\\"','"')):
    try:
        t,_ = json.JSONDecoder().raw_decode(hit.string, hit.end())
    except ValueError:
        continue
    c = t.get("conferenceAbbr")
    n = (t.get("conference") or {}).get("rank")
    if c not in field or not isinstance(n,int) or not 1<=n<=10:
        continue
    code = aliases.get(t["abbreviation"], t["abbreviation"])
    if code not in teams[c].split() or field[c][n-1] not in (None,code):
        raise ValueError("Unexpected NFL seed")
    field[c][n-1] = code
    record = t.get("teamRecordCopy","").split(" ")[0]
    if re.fullmatch(r"\d+-\d+(-\d+)?",record):
        records[code] = record
if any(None in ids or len(set(ids))!=10 for ids in field.values()):
    raise ValueError("Incomplete NFL rankings")
path = Path(f"data/nfl-seeds-{season}.json")
previous = json.loads(path.read_text()) if path.exists() else {}
if previous.get("records") != records or previous.get("field") != field or previous.get("checked","")[:10] != now.date().isoformat():
    path.write_text(json.dumps(dict(season=season,checked=now.isoformat(timespec="minutes"),
                                    source=source,field=field,records=records),indent=2)+"\n")
