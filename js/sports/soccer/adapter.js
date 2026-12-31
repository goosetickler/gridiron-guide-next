// Soccer scoreboard adapter. No NFL state or provider defaults.
function ggSoccerNormalize(raw,leagueId,includeCfpSlots=false){
  if(!["soccer","basketball","hockey","football"].includes(GG_LEAGUES[leagueId]?.sport))throw Error("Unsupported scoreboard league");
  const seen=new Set(),games=[];
  for(const e of raw?.events||[]){
    const c=e.competitions?.[0],h=c?.competitors?.find(t=>t.homeAway==="home"),a=c?.competitors?.find(t=>t.homeAway==="away");
    if(!e.id||seen.has(String(e.id))||!h?.team||!a?.team)continue;
    const rank=t=>{const n=Number(t.curatedRank?.current);return n>=1&&n<=25?n:null};
    const cfp=leagueId==="cfb"&&typeof ggCfpIds!=="undefined"&&ggCfpIds.has(String(e.id));
    if(cfp){
      if(!includeCfpSlots&&![a,h].every(t=>ggCfpTeams.includes(t.team.abbreviation)))continue;
    }else if(leagueId==="cfb"&&!rank(h)&&!rank(a))continue;
    const status=c.status||e.status||{},type=status.type||{};
    const state=String(type.state||"pre").toLowerCase(),name=String(type.name||"").toUpperCase();
    const cancelled=/CANCEL|ABANDON|NO_CONTEST/.test(name);
    if(cancelled)continue;
    const interrupted=/POSTPON|SUSPEND|DELAY/.test(name);
    const validScore=v=>v!==null&&v!==undefined&&String(v).trim()!==""&&Number.isFinite(Number(v))&&Number(v)>=0;
    const final=state==="post"&&type.completed===true&&!interrupted&&validScore(h.score)&&validScore(a.score)&&Date.parse(e.date||c.date)<=Date.now();
    const normalizedState=final?"post":state==="in"&&!interrupted?"in":"pre";

    const list=x=>Array.isArray(x)?x:[];
    const names=[...list(c.broadcasts).flatMap(b=>list(b?.names).length?b.names:[b?.name||b?.shortName]),...list(c.geoBroadcasts).filter(b=>String(b?.region||b?.market?.type||"").toLowerCase()==="us").map(b=>b.media?.shortName)].filter(x=>typeof x==="string"&&x.trim());
    if(["nba","nhl","cfb"].includes(leagueId)){for(const b of [...list(c.geoBroadcasts),...list(c.geoStreaming),...list(c.broadcasts),...list(e.broadcasts)]){const region=String(b?.region||"").toLowerCase();if(region&& !["us","usa","united states"].includes(region))continue;for(const n of [...list(b?.names),b?.media?.shortName,b?.media?.name,b?.name,b?.shortName])if(typeof n==="string"&&n.trim())names.push(n.trim());}}const broadcasts=[...new Set(names)];
    const record=t=>{const r=list(t.records).find(x=>["total","overall","ytd"].includes(String(x.type||x.name||"").toLowerCase()))||list(t.records).find(x=>String(x.name||"").toLowerCase()==="overall");return typeof r?.summary==="string"&&/^\d+-\d+(?:-\d+)?$/.test(r.summary)?r.summary:""};
    const g=ggNormalizeGame({id:String(e.id),dateTime:e.date||c.date,homeRank:rank(h),awayRank:rank(a),homeDisplayName:h.team.displayName,awayDisplayName:a.team.displayName,homeTeam:leagueId==="cfb"?h.team.location||h.team.shortDisplayName:["nba","nhl"].includes(leagueId)?(h.team.shortDisplayName||h.team.name):h.team.displayName||h.team.name,awayTeam:leagueId==="cfb"?a.team.location||a.team.shortDisplayName:["nba","nhl"].includes(leagueId)?(a.team.shortDisplayName||a.team.name):a.team.displayName||a.team.name,homeAbbr:h.team.abbreviation,awayAbbr:a.team.abbreviation,homeColor:h.team.color,awayColor:a.team.color,homeAltColor:h.team.alternateColor,awayAltColor:a.team.alternateColor,homeRecord:record(h),awayRecord:record(a),homeScore:h.score,awayScore:a.score,homePenaltyScore:h.shootoutScore,awayPenaltyScore:a.shootoutScore,status:normalizedState,completed:final,statusName:type.name||"",statusDetail:type.shortDetail||type.description||"",clock:status.displayClock||"",network:broadcasts[0]||"TBD",broadcasts,venue:c.venue?.fullName||""},leagueId);
    if(g&&cfp)g.kickoffTbd=c.timeValid===false;
    if(g && leagueId==="cfb")g.sourceLinks=normalizeEspnSourceLinks(e,c);
    if(g){seen.add(g.id);games.push(g)}
  }
  return games.sort((a,b)=>new Date(a.dateTime)-new Date(b.dateTime));
}
function ggSoccerDateRange(day){
  const d=new Date(day+"T12:00:00");if(!Number.isFinite(d.getTime()))throw Error("Invalid date");
  const from=new Date(d),to=new Date(d);from.setDate(d.getDate()-1);to.setDate(d.getDate()+1);
  return [from,to].map(x=>ggLocalDateKey(x).replace(/-/g,"")).join("-");
}
async function ggSoccerFetch(leagueId,day,request=fetchJson){
  const league=GG_LEAGUES[leagueId];if(!["soccer","basketball","hockey","football"].includes(league?.sport))throw Error("Unsupported scoreboard league");
  const range=ggSoccerDateRange(day),query="?dates="+range+"&limit=200";
  const urls=[league.scoreboard+query,league.scoreboard.replace("site.api.espn.com","site.web.api.espn.com")+query,league.scoreboard+"?dates="+day.replace(/-/g,"")];
  if(leagueId==="cfb"){const d=new Date(day+"T12:00:00"),next=new Date(d);next.setDate(d.getDate()+1);const dates=[day,ggLocalDateKey(next)];const raw=await Promise.all(dates.map(async x=>{
    const query="?groups=80&limit=500&dates="+x.replace(/-/g,"");
    try{const raw=await request(league.scoreboard+query);if(!Array.isArray(raw?.events))throw Error("Invalid college scoreboard");return raw}
    catch{return request(league.scoreboard.replace("site.api.espn.com","site.web.api.espn.com")+query)}
  }));if(raw.some(r=>!Array.isArray(r?.events)))throw Error("Invalid college scoreboard");return ggSoccerNormalize({events:raw.flatMap(r=>r.events)},leagueId).filter(g=>ggLocalDateKey(g.dateTime)===day);}
  // A range request can fail on both hosts while individual dates still work.
  if(league.scoreboard.includes("site.api.espn.com")){
    urls.push(league.scoreboard.replace("site.api.espn.com","site.web.api.espn.com")+"?dates="+day.replace(/-/g,""));
  }
  const errors=[];
  for(const url of urls){
    try{const raw=await request(url);if(!Array.isArray(raw?.events))throw Error("Invalid ESPN response: missing events");const games=ggSoccerNormalize(raw,leagueId).filter(g=>ggLocalDateKey(g.dateTime)===day);
      return games;}
    catch(e){errors.push(url.split("/")[2]+": "+(e?.message||String(e)));}
  }
  throw Error(errors.join(" | "));
}
function ggSoccerProviders(game){
  const names=game.broadcasts||[],out=new Map();
  for(const name of names){
    const direct=globalThis.ggBundles?.channel?.(name);
    if(direct){out.set(direct.label,direct);continue}
    let p=null;
    // NBC's generic live page can default to the Sports NOW highlights channel.
    if(game.leagueId==="epl" && /peacock/i.test(name)){
      out.set("Peacock",{label:"Peacock",url:"https://www.peacocktv.com/sports/premier-league"});
      continue;
    }
    if(game.leagueId==="epl" && /nbcs|usa net|^usa$|\bnbc\b|universo|telemundo/i.test(name)){
      out.set(name,{label:name,url:"https://www.nbcsports.com/watch/schedule"});
      continue;
    }
    if(game.leagueId==="mls" && /apple\s*tv|mls season pass/i.test(name)){
      out.set("Apple TV",{label:"Apple TV",url:"https://tv.apple.com/us/channel/mls/tvs.sbd.7000"});
      continue;
    }
    if(game.leagueId==="cfb"){
      const n=name.trim();
      if(/^(ESPN[23U+]?|SEC Network|SECN|ACCN|ACC Network|ESPN News|ESPNEWS|SECN\+|ACCNX)$/i.test(n))
        p=[n,"https://www.espn.com/watch/"];
      else if(/^(CBS|CBS Sports Network|CBSSN)$/i.test(n))p=[n,"https://www.cbssports.com/watch/"];
      else if(/^(BTN|Big Ten Network)$/i.test(n))p=[n,"https://www.foxsports.com/live"];
      else if(/^(The )?CW$/i.test(n))p=["CW","https://www.cwtv.com/sports/"];
      else if(/peacock/i.test(n))p=["Peacock","https://www.peacocktv.com/sports"];
      else if(/^(NBC|NBCSN|NBC Sports Network|USA|USA Net|USA Network)$/i.test(n))
        p=[n,"https://www.nbcsports.com/watch/schedule"];
      if(p){out.set(p[0],{label:p[0],url:p[1]});continue;}
    }
    if(/^dazn\b/i.test(name.trim()))continue;
    if(/^mymi$/i.test(name.trim()))continue;
    if(/^suns live$/i.test(name.trim()))p=["Suns Live","https://www.nba.com/suns/sunslive"];
    else if(/^(?:nba\s*)?tv$/i.test(name.trim()))p=["NBA TV","https://www.nba.com/watch"];
    else if(/fan\s*duel sports|\bfdsn\b|\bfds[nw][a-z]*\b/i.test(name))p=[name,"https://www.fanduelsportsnetwork.com/"];
    else if(/spectrum sportsnet/i.test(name))p=[name,"https://spectrumsportsnet.com/"];
    else if(/\bmsg\b|^msgsn/i.test(name))p=[name,"https://www.gothamsports.com/"];
    else if(/yes network|^yes$/i.test(name))p=[name,"https://www.gothamsports.com/"];
    else if(/nbcs|nbc sports/i.test(name))p=[name,"https://www.nbcsports.com/"];
    else if(/amazon|prime video/i.test(name))p=["Prime Video","https://www.primevideo.com/"];
    else if(/league pass/i.test(name))p=["League Pass","https://www.nba.com/watch/league-pass"];
    else if(/^abc$/i.test(name))p=["ABC","https://abc.com/watch-live"];
    else if(/^espn(?:2|3)?$/i.test(name))p=[name,"https://www.espn.com/watch/"];
    else if(/apple tv|mls season pass/i.test(name))p=["Apple TV","https://tv.apple.com/"];
    else if(/peacock/i.test(name))p=["Peacock","https://www.peacocktv.com/"];
    else if(/usa net|^usa$|\bnbc\b|universo|telemundo/i.test(name))p=[name,"https://www.nbc.com/live"];
    else if(/fox|\bfs[12]\b/i.test(name))p=[name,"https://www.foxsports.com/live"];
    else if(/espn\+/i.test(name))p=["ESPN+","https://www.espn.com/watch/"];
    if(p)out.set(p[0],{label:p[0],url:p[1]});
    
  }
  const providers=[...out.values()];
  if(game.leagueId==="cfb" && game.sourceLinks?.length){
    for(const provider of providers){
      const host=new URL(provider.url).hostname.replace(/^www\./,"");
      const watch=ggFootballWatchLink(game.sourceLinks,[host]);
      if(watch)provider.url=watch;
    }
  }
  return providers;
}

// Racing uses session rows, not head-to-head game normalization.

async function ggSoccerWeekFetch(leagueId,day,request){
 const d=new Date(day+"T12:00:00"),a=new Date(d),b=new Date(d);a.setDate(d.getDate()-1);b.setDate(d.getDate()+7);
 const end=new Date(d);end.setDate(d.getDate()+6);
 const range=[a,b].map(x=>ggLocalDateKey(x).replace(/-/g,"")).join("-");
 const limit=500,query="?dates="+range+"&limit="+limit+(leagueId==="cfb"?"&groups=80":"");
 const url=GG_LEAGUES[leagueId].scoreboard;
 for(const base of [url,url.replace("site.api.espn.com","site.web.api.espn.com")]){
  try{const raw=await request(base+query);if(!Array.isArray(raw?.events)||raw.events.length>=limit)throw Error("Incomplete range");return ggSoccerNormalize(raw,leagueId).filter(g=>{const k=ggLocalDateKey(g.dateTime);return k>=day&&k<=ggLocalDateKey(end)});}catch(e){}
 }
 throw Error("Weekly range unavailable");
}
