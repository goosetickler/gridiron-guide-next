// Manage only disposable sports records. Never enumerate preferences as eviction candidates.
window.ggSportsCache = (() => {
  const limit = 2 * 1024 * 1024;
  const prefix = "gridironGuide.next.soccer.schedule.v1.";
  const weeks = {nba:2,nhl:2,tennis:2,mls:3,epl:3,cfb:4,mma:4,boxing:4};
  const seasons = new Set(["gridironGuide.seasonSchedule.v1","gg.f1db.feed.v1"]);
  const extra = new Set(["gridironGuide.weeklyCoverage.v2","gridironGuide.streamingRights.v1"]);
  const session = new Map();
  const marker = "gg.sports.cleanup";
  const weekMs = 604800000;
  let keyFor;
  function monday(now) {
    return Date.UTC(now.getFullYear(),now.getMonth(),now.getDate()-(now.getDay()+6)%7);
  }
  function classify(key,now) {
    if (seasons.has(key)) return "season";
    if (extra.has(key)) return "extra";
    if (key.startsWith("gg.leaders.v2.")) return "leader";
    if (/^(gg\.leaders\.v1\.|gridironGuide\.next\.soccer\.schedule\.v0\.)/.test(key)) return "expired";
    if (!key.startsWith(prefix)) return;
    const id = key.slice(prefix.length).split(".")[0], date = key.slice(-10);
    if (!/^\d{4}-\d\d-\d\d$/.test(date) || keyFor(id,date)!==key) return "expired";
    const delta = Date.parse(date)-monday(now);
    if (id==="f1") return +date.slice(0,4)===now.getFullYear() ? "week" : "expired";
    return Math.abs(delta)<=(weeks[id]??4)*weekMs ? "week" : "expired";
  }
  function inventory(validate=false) {
    const now = new Date(), entries=[];
    for (const key of Object.keys(localStorage)) {
      const type=classify(key,now);
      if (!type) continue;
      const raw=localStorage.getItem(key);
      if (!validate && type!=="expired") {
        entries.push({key,type,raw,size:2*(key.length+raw.length)});
        continue;
      }
      let value;
      try { value=JSON.parse(raw); } catch {}
      const at=Number(value?.saved||value?.savedAt||value?.at)||0;
      if (!value || type==="expired" || (type==="week"&&!Array.isArray(value.games)) ||
          (type==="leader" && now-at>=86400000)) {
        localStorage.removeItem(key);
        continue;
      }
      entries.push({key,at,type,size:2*(key.length+raw.length)});
    }
    return entries;
  }
  function trim(protect) {
    let entries=inventory(!protect);
    let size=entries.reduce((sum,e)=>sum+e.size,0);
    if (size<=limit) return;
    if (protect) entries=inventory(true);
    entries.sort((a,b)=>a.at-b.at);
    size=entries.reduce((sum,e)=>sum+e.size,0);
    for (const e of entries) {
      if (size<=limit) break;
      if (e.key===protect || e.type==="season") continue;
      localStorage.removeItem(e.key);
      size-=e.size;
    }
  }
  function clean() {
    try {
      const stamp="1:"+new Date().toDateString()+":"+[...Object.keys(weeks),"f1"].map(id=>keyFor(id,"")).join();
      if (localStorage.getItem(marker)===stamp) return;
      trim();
      localStorage.setItem(marker,stamp);
    } catch {}
  }
  function init(makeKey) {
    keyFor=makeKey;
    clean();
    document.addEventListener("visibilitychange",()=>{if(!document.hidden)clean()});
  }
  function write(key,raw) {
    try {
      const type=classify(key,new Date());
      if (!type || type==="expired" || (type!=="season" && raw.length*2>limit)) return;
      try { localStorage.setItem(key,raw); }
      catch (err) {
        if (err.name!=="QuotaExceededError" || raw.length*2>limit) return;
        // Retry only after freeing disposable data. Keep the previous copy until replacement succeeds.
        const candidates=inventory(true).sort((a,b)=>a.at-b.at).filter(e=>e.key!==key && e.type!=="season");
        if (!candidates.length) return;
        let freed=0;
        for (const e of candidates) {
          localStorage.removeItem(e.key);
          freed+=e.size;
          if (freed>=raw.length*2) break;
        }
        localStorage.setItem(key,raw);
      }
      trim(key);
    } catch {}
  }
  function save(key,value) {
    session.delete(key);
    session.set(key,value);
    if (session.size>48) session.delete(session.keys().next().value);
    write(key,JSON.stringify(value));
  }
  return {init,write,save,session};
})();
