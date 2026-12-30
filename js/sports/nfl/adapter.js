// NFL adapter: legacy normalized game shape and schedule semantics preserved.
// Helpers in app.js remain available to classic scripts at invocation time.
    function buildEspnUrls(){
      const season = getSeasonYear();
      const urls = [`${ESPN_BASE}?limit=1000&dates=${season}`];
      for(const type of [1,2,3]){
        const maxWeek = type === 2 ? 18 : 5;
        for(let week = 1; week <= maxWeek; week++){
          urls.push(`${ESPN_BASE}?limit=1000&dates=${season}&seasontype=${type}&week=${week}`);
        }
      }
      return urls;
    }

    function normalizeEspn(raw, seen){
      const events = Array.isArray(raw?.events) ? raw.events : [];
      return events.map(event => {
        const competition = event.competitions?.[0] || {};
        const competitors = competition.competitors || [];
        const home = competitors.find(c => c.homeAway === "home") || {};
        const away = competitors.find(c => c.homeAway === "away") || {};
        const broadcastEntries = Array.isArray(competition.broadcasts) ? competition.broadcasts : [];
        const broadcasts = broadcastEntries.flatMap(entry => {
          const names = Array.isArray(entry?.names) && entry.names.length ? entry.names : [entry?.shortName || entry?.name || ""];
          return names.filter(Boolean).map(name => ({name:String(name),shortName:String(entry?.shortName||""),market:String(entry?.market||entry?.type?.name||""),type:String(entry?.type?.name||"")}));
        });
        const broadcast = broadcasts.find(b=>!nflNetworkPending(b.name))?.name || "TBD";
        const id = event.id || event.uid || `${away.team?.abbreviation}-${home.team?.abbreviation}-${event.date}`;
        if(seen.has(id)) return null;
        const game = ggNormalizeGame({
          id,
          dateTime: event.date || competition.date,
          homeTeam: home.team?.displayName || home.team?.name || "Home Team",
          awayTeam: away.team?.displayName || away.team?.name || "Away Team",
          homeAbbr: home.team?.abbreviation || "HOME",
          awayAbbr: away.team?.abbreviation || "AWAY",
          homeLogo: getLogo(home.team),
          awayLogo: getLogo(away.team),
          homeScore: home.score,
          awayScore: away.score,
          homeRecord:home.records?.[0]?.summary || "",
          awayRecord: away.records?.[0]?.summary || "",
          network: broadcast,
          broadcasts,
          sourceLinks: normalizeEspnSourceLinks(event,competition),
          status: (event.status?.type?.state || event.status?.type?.name || "scheduled").toLowerCase(),
          statusDetail: event.status?.type?.shortDetail || event.status?.type?.detail || "",
          period: event.status?.period || event.status?.type?.period || "",
          clock: event.status?.displayClock || event.status?.clock || "",
          possessionAbbr: getPossessionAbbr(competition, home, away),
          homeTimeouts: getTimeouts(competition, home, "home"),
          awayTimeouts: getTimeouts(competition, away, "away"),
          venue: competition.venue?.fullName || "",
          seasonYear:Number(event.season?.year||raw?.season?.year||getSeasonYear()),
          seasonType:Number(event.season?.type||raw?.season?.type||0),
          weekNumber:Number(event.week?.number||raw?.week?.number||0)
        },"nfl");
        if(game){
          game.kickoffTbd=competition.timeValid===false || /\b(TBD|TBA)\b/i.test(game.statusDetail);
          // The bracket uses slot 5 even when ESPN omits the Pro Bowl.
          if(game.seasonYear===2026 && game.seasonType===3 && game.weekNumber===4)game.weekNumber=5;
          seen.add(id);
        }
        return game;
      }).filter(Boolean);
    }

    function getLogo(team){
      return team?.logos?.[0]?.href || team?.logo || team?.logos?.find?.(l => l.href)?.href || "";
    }
    function getPossessionAbbr(competition, home, away){
      const situation = competition?.situation || {};
      const raw = situation.possession || situation.possessionText || situation.team?.abbreviation || situation.possessionTeam?.abbreviation || situation.lastPlay?.team?.abbreviation || "";
      if(!raw) return "";
      const value = String(raw).toUpperCase();
      if(value === String(home?.team?.id || "").toUpperCase()) return home?.team?.abbreviation || "";
      if(value === String(away?.team?.id || "").toUpperCase()) return away?.team?.abbreviation || "";
      if(value === String(home?.team?.abbreviation || "").toUpperCase()) return home?.team?.abbreviation || "";
      if(value === String(away?.team?.abbreviation || "").toUpperCase()) return away?.team?.abbreviation || "";
      return value.length <= 4 ? value : "";
    }
    function getTimeouts(competition, competitor, side){
      const situation = competition?.situation || {};
      const direct = competitor?.timeouts ?? competitor?.timeout ?? competitor?.timeoutsRemaining;
      const bySide = side === "home"
        ? (situation.homeTimeoutsRemaining ?? situation.homeTimeouts)
        : (situation.awayTimeoutsRemaining ?? situation.awayTimeouts);
      const value = direct ?? bySide;
      const parsed = Number(value);
      return Number.isFinite(parsed) ? Math.max(0, Math.min(3, parsed)) : null;
    }


    function normalizeEspnSourceLinks(event, competition){
      const rows=[...(Array.isArray(event?.links)?event.links:[]),...(Array.isArray(competition?.links)?competition.links:[])];
      const seen=new Set();
      return rows.map(link=>{
        const href=String(link?.href||link?.url||"").trim();
        if(!href||seen.has(href))return null;
        seen.add(href);
        const rel=Array.isArray(link?.rel)?link.rel.map(String):[];
        return {href,text:String(link?.text||link?.shortText||""),rel};
      }).filter(Boolean);
    }


    // Gamecast may have rel=live. It is a scoreboard, not a player.
    function ggFootballWatchLink(links,domains=[]){
      for(const link of links||[]){
        try{
          const url=new URL(link.href);
          if(url.protocol!=="https:" || url.username || url.password ||
            !domains.some(d=>url.hostname===d||url.hostname.endsWith("."+d)))continue;
          if(/highlights|recap|gamecast|preview|\/clip\//i.test(link.text+" "+url.pathname))continue;
          if(/^\/(?:watch\/player\/|watch\/playback\/event\/|detail\/|gp\/video\/detail\/|watch\/\d+)/i.test(url.pathname))return link.href;
          if(url.pathname!=="/" && /\b(watch|stream)\b/i.test([link.text,...(link.rel||[])].join(" ")))return link.href;
        }catch{}
      }
      return "";
    }

    function nflNetworkPending(name){
      return !name || /^(?:TV )?(?:TBD|TBA|UNKNOWN)$/i.test(name.trim());
    }

    // The year and week feeds can publish kickoff and TV assignments separately.
    function keepWeek18Assignments(game,prior){
      if(!prior || game.seasonType!==2 || game.weekNumber!==18 ||
         String(game.id)!==String(prior.id) || game.seasonYear!==prior.seasonYear)return game;
      const keepTime=game.kickoffTbd && prior.kickoffTbd===false && prior.dateTime;
      const keepTV=nflNetworkPending(game.network) && !nflNetworkPending(prior.network);
      if(!keepTime&&!keepTV)return game;
      return {...game,
        ...(keepTime?{dateTime:prior.dateTime,kickoffTbd:false,statusDetail:prior.statusDetail}:{}),
        ...(keepTV?{network:prior.network,broadcasts:prior.broadcasts,sourceLinks:prior.sourceLinks}:{})};
    }

    // Prefer a confirmed bundled kickoff over a cached TBD after a partial fetch.
    function repairNflPlaceholders(games){
      if(typeof buildEmbeddedScheduleFallback!=="function")return games;
      const confirmed=new Map(buildEmbeddedScheduleFallback().filter(g=>!g.kickoffTbd&&g.network!=="TBD").map(g=>[String(g.id),g]));
      return games.map(g=>{
        const row=confirmed.get(String(g.id));
        if(!row || g.seasonYear!==row.seasonYear || g.status==="post")return g;
        const tbd=!g.network||/^(TBD|TBA)$/i.test(g.network);
        if(!g.kickoffTbd&&!tbd)return g;
        return {...g,...(g.kickoffTbd?{dateTime:row.dateTime,kickoffTbd:false,statusDetail:""}:{}),
          ...(tbd?{network:row.network,broadcasts:row.broadcasts}:{})};
      });
    }

    async function fetchEspnSchedule(previous=[], expected=[]){
      const season=getSeasonYear(), urls=buildEspnUrls();
      // ESPN dates=YYYY is a calendar year, not a season.
      const [first,january]=await Promise.allSettled([
        fetchJson(urls[0]),fetchJson(ESPN_BASE+"?limit=1000&dates="+(season+1))
      ]);
      if(first.status==="rejected")throw first.reason;
      const games=new Map();
      const cached=new Map(previous.map(g=>[String(g.id),g]));
      function add(raw){
        for(const game of normalizeEspn(raw,new Set())){
          if(game.seasonYear!==season || new Date(game.dateTime)<new Date(season+"-08-01T00:00:00Z"))continue;
          if(game.seasonType===3 && [game.homeAbbr,game.awayAbbr].some(a=>/^(TBD|HOME|AWAY)$/i.test(a)))continue;
          const id=String(game.id);
          games.set(id,keepWeek18Assignments(game,games.get(id)||cached.get(id)));
        }
      }
      add(first.value);
      if(january.status==="fulfilled")add(january.value);
      const missing=new Set();
      for(const [id,,week] of expected)if(!games.has(String(id)))missing.add(week);
      // A placeholder has an ID, so the missing-game check alone skips it.
      const pending18=[...games.values()].some(g=>g.seasonType===2 && g.weekNumber===18 &&
        (g.kickoffTbd || nflNetworkPending(g.network)));
      if(pending18)missing.add(18);
      const sparse=games.size<40;
      const repairs=urls.slice(1).filter(url=>{
        const [,type,week]=url.match(/seasontype=(\d+)&week=(\d+)/);
        return sparse || (type==="2" && missing.has(+week)) ||
          (type==="3" && january.status==="rejected");
      });
      for(const result of await Promise.allSettled(repairs.map(fetchJson))){
        if(result.status==="fulfilled")add(result.value);
      }
      if(!games.size)return [];
      // If a weekly retry also fails, use cached or bundled rows for the gaps.
      if(expected.some(([id])=>!games.has(String(id))) && typeof buildEmbeddedScheduleFallback==="function"){
        const fallback=buildEmbeddedScheduleFallback();
        previous=[...previous,...fallback];
      }
      // A partial response must not erase games already confirmed on device.
      for(const g of previous)if(g.seasonYear===season && !games.has(String(g.id)))games.set(String(g.id),g);
      return repairNflPlaceholders([...games.values()]).sort((a,b)=>new Date(a.dateTime)-new Date(b.dateTime));
    }
