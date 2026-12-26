// Shared by the calendar, championship tables, and constructor picker.
let ggF1Request;
let ggF1Checked = 0;
async function ggF1Snapshot() {
  const key = "gg.f1db.feed.v1";
  if (ggF1Request && Date.now() - ggF1Checked < 300000) return ggF1Request;
  ggF1Checked = Date.now();
  ggF1Request = (async () => {
    try {
      const response = await fetch("https://raw.githubusercontent.com/goosetickler/gridiron-guide-next/main/data/f1-standings.json", {cache:"no-cache",signal:AbortSignal.timeout(15000)});
      if (!response.ok) throw Error("F1DB feed unavailable");
      const data = await response.json();
      if (![data.sessions,data.constructors,data.drivers,data.results].every(rows => Array.isArray(rows) && rows.length)) throw Error("Incomplete F1DB feed");
      try { (window.ggSportsCache||{write:(k,v)=>localStorage.setItem(k,v)}).write(key, JSON.stringify(data)); } catch {}
      return data;
    } catch (error) {
      let cached;
      try { cached = JSON.parse(localStorage.getItem(key)); } catch {}
      if (cached?.sessions?.length) return cached;
      ggF1Request = null;
      return ggBundledFeeds["f1-standings"];
    }
  })();
  return ggF1Request;
}
async function ggF1Fetch(day) {
  const data = await ggF1Snapshot();
  return data.sessions.filter(session => ggLocalDateKey(session.dateTime) === day);
}
