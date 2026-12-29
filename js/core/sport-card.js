const ggSportAlerts = (() => {
  const key = "gridironGuide.sportAlerts.v1";
  function bellIcon(filled=false){return `<svg viewBox="0 0 24 24" aria-hidden="true" fill="${filled?"currentColor":"none"}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></svg>`;}
  const games = new Map();
  let followed;
  try { followed = JSON.parse(localStorage.getItem(key)) || {}; } catch { followed = {}; }
  function save() { localStorage.setItem(key, JSON.stringify(followed)); }
  function alertNetwork(game) {
    // Event feeds use networks, team schedules use broadcasts or network.
    for (const source of [game.networks, game.broadcasts, game.network]) {
      const names = new Map();
      for (const value of Array.isArray(source) ? source : [source]) {
        if (typeof value !== "string") continue;
        const name = value.trim();
        if (!name || /^(?:TV )?(?:TBD|TBA|Unknown|N\/A)$/i.test(name)) continue;
        if (!names.has(name.toLowerCase())) names.set(name.toLowerCase(), name);
      }
      if (names.size) return [...names.values()].join(" / ");
    }
    return "";
  }
  function paint(button, active) {
    button.classList.toggle("following", active);
    button.setAttribute("aria-pressed", String(active));
    button.setAttribute("aria-label", active ? "Cancel start alert" : "Set start alert");
    button.querySelector("svg").setAttribute("fill", active ? "currentColor" : "none");
  }
  document.addEventListener("click", event => {
    const button = event.target.closest("[data-sport-alert]");
    if (!button) return;
    event.stopPropagation();
    const id = button.dataset.sportAlert;
    const payload = games.get(id);
    if (!payload) return;
    const action = followed[id] ? "unfollow" : "follow";
    if (action === "follow") followed[id] = {time:payload.kickoffEpochMs, network:payload.network};
    else delete followed[id];
    save();
    paint(button, action === "follow");
    window.webkit.messageHandlers.followGame.postMessage({...payload, action});
  }, true);
  if (window.ggSelectedLeague !== "nfl") {
    window.gridironGuideNativeFollowResult = result => {
      if (result.scheduled || !followed[result.gameId]) return;
      delete followed[result.gameId];
      save();
      document.querySelectorAll("[data-sport-alert]").forEach(button => {
        if (button.dataset.sportAlert === result.gameId) paint(button, false);
      });
      window.alert(result.reason === "permissionDenied" ? "Enable notifications for Gridiron Guide in Settings to receive start alerts." : "The start alert could not be scheduled.");
    };
  }
  return function button(game, league, esc) {
    const handler = window.webkit?.messageHandlers?.followGame;
    if (!handler || !game.id) return "";
    const id = league + ":" + game.id;
    const time = Date.parse(game.dateTime);
    if (league === "tennis" || game.status !== "pre" || !/T\d\d:\d\d/.test(game.dateTime) ||
        !Number.isFinite(time) || time <= Date.now() || /TBD|postponed|cancelled|canceled/i.test(game.statusDetail || "")) {
      if (followed[id]) {
        handler.postMessage({action:"unfollow", gameId:id});
        delete followed[id];
        save();
      }
      return "";
    }
    const title = game.eventName || [game.raceName, game.session].filter(Boolean).join(" · ") ||
      [game.awayTeam, game.homeTeam].filter(Boolean).join(" at ");
    const network = alertNetwork(game);
    const payload = {gameId:id, alertTitle:title, kickoffEpochMs:time, network};
    games.set(id, payload);
    // Existing installs saved only the kickoff timestamp.
    const previous = followed[id];
    const previousTime = previous?.time ?? previous;
    if (previous && (previousTime !== time || (previous.network ?? "") !== network)) {
      handler.postMessage({...payload, action:"sync"});
      followed[id] = {time, network};
      save();
    }
    const active = Boolean(followed[id]);
    return '<button type="button" class="follow-icon-button' + (active ? ' following' : '') +
      '" data-sport-alert="' + esc(id) + '" aria-pressed="' + active + '" aria-label="' +
      (active ? 'Cancel start alert' : 'Set start alert') + '">' + bellIcon(active) + '</button>';
  };
})();
/* Multisport card renderer. View state and adapter helpers are supplied by the caller. */
// Expand short nicknames from existing cached NBA schedules.
const ggNbaCardNames = {Wolves:"Timberwolves",Blazers:"Trail Blazers",Cavs:"Cavaliers",Mavs:"Mavericks"};
window.ggRenderSportCard=function(g,{league,regionalSport,broadcastFilter,radioVisible,esc,pill,renderRadio,leaderMarkup,ggCardTime,nbaType}){
function watchMenu(providers){
  const p=providers[0];
  return '<div class="media-actions watch-only"><div class="media-control watch"><a class="media-launch" href="'+esc(p.url)+'" target="_blank" rel="noopener"><span class="media-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 3.5v17l14-8.5z"/></svg></span>'+pill(p,"media-name")+'</a>'+(providers.length>1?''+ggMediaCard.expand({label:"More providers",icon:'<svg class="media-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 9 7 7 7-7"/></svg>'})+'':'')+'</div>'+(providers.length>1?ggMediaCard.panel({content:providers.slice(1).map(x=>'<a class="media-option" href="'+esc(x.url)+'" target="_blank" rel="noopener">'+pill(x)+'<small>↗</small></a>').join("")}):'')+'</div>';
}
function liveClock(g){
  const label=g.statusDetail||g.clock;
  if (/^\s*half[ -]?time\s*$/i.test(label)) return "Halftime";
  return (league==="epl"||league==="mls") && /^\s*HT\s*$/i.test(label) ? "Halftime" : label;
}
function card(g){if(ggEventSport(league))return eventCard(g);if(league==="f1")return raceCard(g);const live=g.status==="in",final=g.status==="post",home=Number(g.homeScore),away=Number(g.awayScore),valid=final&&g.homeScore!=null&&g.awayScore!=null&&Number.isFinite(home)&&Number.isFinite(away),win=valid?(home>away?"home":away>home?"away":""):"";const result=side=>win?(win===side?"winner":"loser"):"";const team=side=>{const full=g[side+"Team"]||g[side+"Abbr"]||"TBD",name=league==="nba"?(ggNbaCardNames[full]||full):full,logo=ggTeamIcon(g,side,league),title=ggTeamCard.label(name);const rec=g[side+"Record"]?'<span class="team-record gg-result-record">'+esc(g[side+"Record"])+'</span>':"";const label=league==="cfb"?'<div class="gg-cfb-team-label">'+(g[side+"Rank"]?'<span class="gg-cfb-rank">#'+esc(g[side+"Rank"])+'</span>':"")+title+'</div>':title;return ggTeamCard.row({side,result:result(side),label,stack:ggTeamCard.stack(logo,rec)})};const names=ggBundles.namesFor(g,league);const providers=ggBundles.extend(regionalSport?ggTeamSportProviders(league,g).sort((a,b)=>broadcastFilter==="all"?0:Number(nbaType(b)===broadcastFilter)-Number(nbaType(a)===broadcastFilter)):ggSoccerProviders({...g,broadcasts:names}),league),p=providers[0];const media=final?"":p?watchMenu(providers):league==="nba"?'<div class="media-actions watch-only"><div class="media-control watch gg-unconfirmed"><span class="media-name">'+(window.ggWatchLogo?.(ggBundles.fallback(names)||"TV TBD")||'')+esc(ggBundles.fallback(names)||"TV TBD")+'</span></div></div>':'<div class="media-actions watch-only"><div class="media-control watch gg-unconfirmed"><span class="media-name">'+(window.ggWatchLogo?.(ggBundles.fallback(names)||"TV TBD")||'')+esc(ggBundles.fallback(names)||"TV TBD")+'</span></div></div>';const radio=!final&&radioVisible?ggTeamSportRadio(league,g):[];const audio=renderRadio(radio);const score=side=>ggTeamCard.score({side,key:league+":"+g.id+":"+side,result:result(side),value:g[side+"Score"]??"–"});return '<article data-gg-card-key="'+esc(league+":"+g.id)+'" class="game-card'+(league==="nhl"?" gg-hockey-card":"")+ (live?' live-game':'')+(final?' results-final-card':'')+'">'+(final?'':'<div class="game-top"><div class="time">'+ggSportAlerts(g,league,esc)+(live?esc(ggCardTime(g)):ggTeamCard.kickoff(esc(ggCardTime(g))))+'</div><div class="game-clock-top">'+(live?esc(liveClock(g)):'')+'</div><div class="badges">'+(live||final?'<span class="badge '+(live?'live':'final')+'" style="'+(live?ggTeamCard.liveTiming(g):'')+'">'+(live?'LIVE':'FT')+'</span>':'')+'</div></div>')+'<div class="teams-row">'+team("away")+(live||final?ggTeamCard.scoreboard(score("away"),score("home"),live):ggTeamCard.scoreboard("",""))+team("home")+'</div>'+ (audio?'<div class="gg-nba-media-pair">'+media+audio+'</div>':media)+leaderMarkup(g)+'</article>'}function eventCard(g){const tennis=league==="tennis",fmt=k=>new Date(k+"T12:00:00").toLocaleDateString([],{month:"short",day:"numeric"}),start=g.startDate||g.dateTime.slice(0,10),range=fmt(start)+(g.endDate&&g.endDate!==start?" – "+fmt(g.endDate):"");const source=tennis&&g.tour==="WTA"?["WTA calendar","https://www.wtatennis.com/tournaments"]:ggEventSources[league],date=new Date(g.dateTime),day=date.toLocaleDateString([], {weekday:"short",month:"short",day:"numeric"}),final=g.status==="post",watchLinks=tennis?{...ggEventWatchLinks,
 "WTA Unlocked":"https://www.wtatennis.com/streaming/125",
 "Tennis Channel App":"https://www.tennischannel.com/",
 "Tennis TV":g.watchUrl==="https://www.tennistv.com/tournaments/next-gen-atp-finals"?g.watchUrl:ggEventWatchLinks["Tennis TV"]
}:ggEventWatchLinks;
const links=g.networks.filter(n=>ggBundles.channel(n)||Object.hasOwn(watchLinks,n));
const options=ggBundles.extend(links.map(label=>ggBundles.channel(label)||{label,url:watchLinks[label]}));
const watch=final?"":options.length?watchMenu(options.map(p=>({...p,label:p.label==="Tennis Channel App"?"TC App":p.label}))):
  ggBundles.fallback(g.networks)?'<div class="media-actions watch-only"><div class="media-control watch gg-unconfirmed"><span class="media-name">'+(window.ggWatchLogo?.(ggBundles.fallback(g.networks))||'')+esc(ggBundles.fallback(g.networks))+'</span></div></div>':"";return '<article data-gg-card-key="'+esc(league+":"+g.id)+'" class="game-card gg-race-card gg-event-card"><div class="game-top"><div class="time">'+ggSportAlerts(g,league,esc)+esc(tennis?range+(g.tour?" · "+g.tour:""):final?"COMPLETED":ggCardTime(g))+'</div></div><div class="gg-race-title"><a class="gg-event-title-link" href="'+esc(source[1])+'" target="_blank" rel="noopener" aria-label="'+esc(g.eventName+" — event information")+'">'+esc(tennis?g.eventName.replace(/ presented by .+$/i,""):g.eventName)+' <svg class="gg-event-link-icon" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 5h6v6M19 5l-9 9M19 13v6H5V5h6"/></svg></a></div><div class="gg-race-session">'+esc([g.venue,g.surface].filter(Boolean).join(" · "))+'</div>'+
    (final?"":ggFavoriteAthletes(league,g).map(name=>'<div class="gg-event-session" style="color:var(--gg-accent)">★ '+esc(name)+'</div>').join(""))+watch+(tennis&&!final&&links.includes("WTA Unlocked")?'<div class="gg-event-source">Select courts · Free account</div>':"")+(!final&&!links.length?'<div class="gg-event-source">'+esc(g.networks.join(" / ")||"Broadcast TBD")+'</div>':"")+leaderMarkup(g)+'</article>'}function raceCard(g){const radio=radioVisible?renderRadio(ggTeamSportRadio("f1",g)):"";const watch=!ggBundles.appleEnabled()?"":'<div class="media-actions watch-only"><div class="media-control watch"><a class="media-launch" href="https://tv.apple.com/" target="_blank" rel="noopener"><span class="media-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 3.5v17l14-8.5z"/></svg></span>'+pill({label:"Apple TV"},"media-name")+'</a></div></div>';return '<article class="game-card gg-race-card"><div class="game-top"><div class="time">'+ggSportAlerts(g,league,esc)+esc(ggCardTime(g))+'</div><div class="badges"><span class="badge">F1</span></div></div><div class="gg-race-title">'+esc(g.raceName)+'</div><div class="gg-race-session">'+esc(g.session)+' · '+esc(g.venue)+'</div>'+(radio?'<div class="gg-nba-media-pair">'+watch+radio+'</div>':watch)+'</article>'}
return card(g);
};
