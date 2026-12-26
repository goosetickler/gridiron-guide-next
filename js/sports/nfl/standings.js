    function ggNflDivisionStandings(allGames,NFL_TEAMS,NFL_DIVISIONS,seasonYear,isFinalGame,hasScore){
      const teams=new Map(NFL_TEAMS.map(t=>[t.id,{...t,overall:[0,0,0],division:[0,0,0],games:0}]));
      const membership=new Map();
      for(const [conf,divisions] of Object.entries(NFL_DIVISIONS))for(const [division,ids] of Object.entries(divisions))for(const id of ids)membership.set(id,conf+" "+division);
      const seen=new Set();
      for(const g of allGames){
        if(Number(g.seasonType)!==2||Number(g.seasonYear||seasonYear)!==seasonYear||!isFinalGame(g)||!hasScore(g))continue;
        const away=teams.get(String(g.awayAbbr||"").toUpperCase());
        const home=teams.get(String(g.homeAbbr||"").toUpperCase());
        if(!away||!home||away.id===home.id||seen.has(String(g.id)))continue;
        const a=Number(g.awayScore),h=Number(g.homeScore);
        if(!Number.isFinite(a)||!Number.isFinite(h))continue;
        seen.add(String(g.id));
        const indexA=a>h?0:a<h?1:2,indexH=h>a?0:h<a?1:2;
        away.overall[indexA]++;home.overall[indexH]++;away.games++;home.games++;
        if(membership.get(away.id)===membership.get(home.id)){
          away.division[indexA]++;home.division[indexH]++;
        }
      }
      const pct=t=>(t.overall[0]+t.overall[2]/2)/Math.max(1,t.games);
      const groups=[];
      for(const [conf,divisions] of Object.entries(NFL_DIVISIONS))for(const [direction,ids] of Object.entries(divisions)){
        const entries=ids.map(id=>teams.get(id)).sort((a,b)=>pct(b)-pct(a)||(b.division[0]+b.division[2]/2)/Math.max(1,b.division.reduce((x,y)=>x+y,0))-(a.division[0]+a.division[2]/2)/Math.max(1,a.division.reduce((x,y)=>x+y,0))||a.name.localeCompare(b.name));
        groups.push({conference:conf,name:conf+" "+direction,entries});
      }
      return {groups,completed:seen.size,seasonGames:allGames.filter(g=>Number(g.seasonType)===2&&Number(g.seasonYear||seasonYear)===seasonYear).length};
    }

// Only verified postseason outcomes belong here. Records alone cannot resolve tiebreakers.
const ggPlayoffPills = (() => {
  const labels = new Map([
    ["clinched","Clinched"], ["wildcard","Wild Card"], ["division","Division"],
    ["topseed","#1 Seed · Bye"], ["eliminated","Eliminated"]
  ]);
  let current, nextCheck = 0, pending = false;
  function read(season, teams, redraw) {
    const key = "gg.nfl.playoffs.v1." + season;
    const valid = data => data?.version === 1 && data.season === season &&
      Number.isFinite(Date.parse(data.updatedAt)) && data.teams &&
      typeof data.teams === "object" && !Array.isArray(data.teams) &&
      Object.entries(data.teams).every(([id,status]) =>
        teams.some(team => team.id === id) && labels.has(status));
    if (current?.season !== season) {
      current = season === 2026
        ? {season, teams:{SF:"division"}, updatedAt:"2026-12-16T04:18:24Z"}
        : {season, teams:{}, updatedAt:"1970-01-01T00:00:00Z"};
      nextCheck = 0;
      try {
        const saved = JSON.parse(localStorage.getItem(key));
        if (valid(saved) && Date.parse(saved.updatedAt) >= Date.parse(current.updatedAt)) current = saved;
      } catch {}
    }
    if (!pending && navigator.onLine !== false && Date.now() >= nextCheck) {
      pending = true;
      fetch("https://raw.githubusercontent.com/goosetickler/gridiron-guide-next/main/data/nfl-playoffs-" +
        season + ".json", {cache:"no-cache", signal:AbortSignal.timeout(5000)})
        .then(response => {
          if (!response.ok) throw Error("Playoff feed unavailable");
          return response.json();
        })
        .then(data => {
          if (!valid(data) || current.season !== season) return;
          nextCheck = Date.now() + 300000;
          if (Date.parse(data.updatedAt) <= Date.parse(current.updatedAt)) return;
          current = data;
          try { localStorage.setItem(key, JSON.stringify(data)); } catch {}
          redraw();
        })
        .catch(() => {}) // Keep the last verified standings offline.
        .finally(() => { pending = false; nextCheck = Math.max(nextCheck, Date.now()+60000); });
    }
    return id => {
      const status = current.teams[id];
      if (!labels.has(status)) return "";
      const detail = status === "topseed" ? ' aria-label="Number one seed, first-round bye and home-field advantage"' : "";
      return `<span class="division-status ${status}"${detail}>${labels.get(status)}</span>`;
    };
  }
  return read;
})();
