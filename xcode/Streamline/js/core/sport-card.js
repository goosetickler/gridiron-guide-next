const ggNbaFullNames = {
  "Hawks": "Atlanta Hawks",
  "Celtics": "Boston Celtics",
  "Nets": "Brooklyn Nets",
  "Hornets": "Charlotte Hornets",
  "Bulls": "Chicago Bulls",
  "Cavaliers": "Cleveland Cavaliers",
  "Mavericks": "Dallas Mavericks",
  "Nuggets": "Denver Nuggets",
  "Pistons": "Detroit Pistons",
  "Warriors": "Golden State Warriors",
  "Rockets": "Houston Rockets",
  "Pacers": "Indiana Pacers",
  "Clippers": "LA Clippers",
  "Lakers": "Los Angeles Lakers",
  "Grizzlies": "Memphis Grizzlies",
  "Heat": "Miami Heat",
  "Bucks": "Milwaukee Bucks",
  "Timberwolves": "Minnesota Timberwolves",
  "Pelicans": "New Orleans Pelicans",
  "Knicks": "New York Knicks",
  "Thunder": "Oklahoma City Thunder",
  "Magic": "Orlando Magic",
  "76ers": "Philadelphia 76ers",
  "Suns": "Phoenix Suns",
  "Blazers": "Portland Trail Blazers",
  "Kings": "Sacramento Kings",
  "Spurs": "San Antonio Spurs",
  "Raptors": "Toronto Raptors",
  "Jazz": "Utah Jazz",
  "Wizards": "Washington Wizards",
  "Trail Blazers": "Portland Trail Blazers",
  "Wolves": "Minnesota Timberwolves"
};
const ggSportAlerts = (() => {
  const key = "gridironGuide.sportAlerts.v1";
  function bellIcon(filled=false){return `<svg viewBox="0 0 24 24" aria-hidden="true" fill="${filled?"currentColor":"none"}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></svg>`;}
  const games = new Map();
  let followed;
  try { followed = JSON.parse(localStorage.getItem(key)) || {}; } catch { followed = {}; }
  function save() { localStorage.setItem(key, JSON.stringify(followed)); }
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
    if (action === "follow") followed[id] = payload.kickoffEpochMs;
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
    const payload = {gameId:id, alertTitle:title, kickoffEpochMs:time, network:(game.networks || []).filter(x => typeof x === "string").join(" / ")};
    games.set(id, payload);
    if (followed[id] && followed[id] !== time) {
      handler.postMessage({...payload, action:"sync"});
      followed[id] = time;
      save();
    }
    const active = Boolean(followed[id]);
    return '<button type="button" class="follow-icon-button' + (active ? ' following' : '') +
      '" data-sport-alert="' + esc(id) + '" aria-pressed="' + active + '" aria-label="' +
      (active ? 'Cancel start alert' : 'Set start alert') + '">' + bellIcon(active) + '</button>';
  };
})();
/* Multisport card renderer. View state and adapter helpers are supplied by the caller. */
window.ggRenderSportCard=function(g,{league,regionalSport,broadcastFilter,radioVisible,esc,pill,renderRadio,leaderMarkup,ggCardTime,nbaType,ggClubShort}){
function card(g){if(ggEventSport(league))return eventCard(g);if(league==="f1")return raceCard(g);const live=g.status==="in",final=g.status==="post",home=Number(g.homeScore),away=Number(g.awayScore),valid=final&&g.homeScore!=null&&g.awayScore!=null&&Number.isFinite(home)&&Number.isFinite(away),win=valid?(home>away?"home":away>home?"away":""):"";const result=side=>win?(win===side?"winner":"loser"):"";const labelFor=side=>{const full=g[side+"Team"]||g[side+"Abbr"]||"TBD",name=league==="cfb"?ggCfbShort(full,g[side+"Abbr"]):league==="nba"?(ggNbaFullNames[full]||g[side+"DisplayName"]||full):["epl","mls"].includes(league)?(g[side+"DisplayName"]||full):ggClubShort[full]||full;return name};const ctx=ggStackedTeamLabel.context ||= document.createElement("canvas").getContext("2d");ctx.font="italic 900 16px system-ui";const pairWidth=Math.ceil(Math.max(...["away","home"].flatMap(side=>ggLabelLines(labelFor(side)).map(line=>ctx.measureText(line).width))));const team=side=>{const name=labelFor(side);
if (league === "cfb") {
  const rank = g[side+"Rank"], record = g[side+"Record"];
  const subtitle = [rank ? "#"+rank : "", record].filter(Boolean).join(" · ");
  return ggFootballTeamRow(name, ggTeamIcon(g,side,league), subtitle ? '<div class="team-record">'+esc(subtitle)+'</div>' : "", side, result(side));
}
const logo=ggTeamCard.stack(ggTeamIcon(g,side,league)),title=["nba","nhl","mls","epl"].includes(league)?ggStackedTeamLabel(name,side,esc,pairWidth):ggTeamCard.label(name,name.length*.58);const rec=final&&regionalSport&&g[side+"Record"]?'<span class="team-record gg-result-record">'+esc(g[side+"Record"])+'</span>':"";const label=league==="cfb"?'<div class="gg-cfb-team-label">'+(g[side+"Rank"]?'<span class="gg-cfb-rank">#'+esc(g[side+"Rank"])+'</span>':"")+title+'</div>':rec?'<div class="gg-result-team-label">'+title+rec+'</div>':title;return ggTeamCard.row({side,result:result(side),label,stack:logo})};const providers=regionalSport?ggTeamSportProviders(league,g).sort((a,b)=>broadcastFilter==="all"?0:Number(nbaType(b)===broadcastFilter)-Number(nbaType(a)===broadcastFilter)):ggSoccerProviders(g),p=providers[0];const passNote=league==="nba"&&!final&&(providers.some(x=>nbaType(x)==="pass")||providers.some(x=>nbaType(x)==="regional")&&!providers.some(x=>nbaType(x)==="national"))?'<a class="gg-nba-pass-note" href="https://www.nba.com/watch/league-pass" target="_blank" rel="noopener">League Pass <span>· Out of market*</span></a>':"";const media=final?"":p?'<div class="media-actions watch-only"><div class="media-control watch"><a class="media-launch" href="'+esc(p.url)+'" target="_blank" rel="noopener"><span class="media-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 3.5v17l14-8.5z"/></svg></span>'+pill(p,"media-name")+'</a>'+(providers.length>1?''+ggMediaCard.expand({label:"More providers",icon:'<svg class="media-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 9 7 7 7-7"/></svg>'})+'':'')+'</div>'+(providers.length>1?ggMediaCard.panel({content:providers.slice(1).map(x=>'<a class="media-option" href="'+esc(x.url)+'" target="_blank" rel="noopener">'+pill(x)+'<small>↗</small></a>').join("")}):'')+'</div>':league==="nba"?'<div class="media-actions watch-only"><div class="media-control watch gg-unconfirmed"><span class="media-name">TV TBD</span></div></div>':'<div class="media-actions watch-only"><div class="media-control watch gg-unconfirmed"><span class="media-name">TV TBD</span></div></div>';const radio=!final&&radioVisible?ggTeamSportRadio(league,g):[];const audio=renderRadio(radio);const score=side=>ggTeamCard.score({side,key:league+":"+g.id+":"+side,result:result(side),value:live||final?g[side+"Score"]??"–":"0"});return '<article data-gg-card-key="'+esc(league+":"+g.id)+'" class="game-card'+(window.ggIsFavorite(league,g.awayAbbr)||window.ggIsFavorite(league,g.homeAbbr)?' favorite-game':'')+(live?' live-game':'')+(final?' results-final-card':'')+'">'+(final?'':'<div class="game-top"><div class="time">'+ggSportAlerts(g,league,esc)+esc(ggCardTime(g))+'</div><div class="game-clock-top">'+(live?esc(g.statusDetail||g.clock):'')+'</div><div class="badges">'+(live||final?'<span class="badge '+(live?'live':'final')+'">'+(live?'LIVE':'FT')+'</span>':'')+'</div></div>')+'<div class="teams-row">'+team("away")+ggTeamCard.scoreboard(score("away"),score("home"))+team("home")+'</div>'+ (audio?'<div class="gg-nba-media-pair">'+media+audio+'</div>':media)+passNote+leaderMarkup(g)+'</article>'}function eventCard(g){const tennis=league==="tennis",fmt=k=>new Date(k+"T12:00:00").toLocaleDateString([],{month:"short",day:"numeric"}),start=g.startDate||g.dateTime.slice(0,10),range=fmt(start)+(g.endDate&&g.endDate!==start?" – "+fmt(g.endDate):"");const source=tennis&&g.tour==="WTA"?["WTA calendar","https://www.wtatennis.com/tournaments"]:ggEventSources[league],date=new Date(g.dateTime),day=date.toLocaleDateString([], {weekday:"short",month:"short",day:"numeric"}),final=g.status==="post",links=g.networks.filter(n=>ggEventWatchLinks[n]);if(tennis){const priority=["ABC","NBC","CBS","FOX","ESPN","ESPN2","TNT","TBS","Tennis Channel","Tennis TV"];links.sort((a,b)=>(priority.includes(a)?priority.indexOf(a):99)-(priority.includes(b)?priority.indexOf(b):99));links.splice(1);}const watch=final?"":links.map(n=>'<div class="media-actions watch-only gg-event-watch"><div class="media-control watch"><a class="media-launch" href="'+ggEventWatchLinks[n]+'" target="_blank" rel="noopener"><span class="media-icon">▶</span>'+pill({label:n},"media-name")+'</a></div></div>').join("");return '<article data-gg-card-key="'+esc(league+":"+g.id)+'" class="game-card gg-race-card gg-event-card"><div class="game-top"><div class="time">'+ggSportAlerts(g,league,esc)+esc(tennis?range+(g.tour?" · "+g.tour:""):final?"COMPLETED":ggCardTime(g))+'</div></div><div class="gg-race-title"><a class="gg-event-title-link" href="'+esc(source[1])+'" target="_blank" rel="noopener" aria-label="'+esc(g.eventName+" — event information")+'">'+esc(tennis?g.eventName.replace(/ presented by .+$/i,""):g.eventName)+' <svg class="gg-event-link-icon" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 5h6v6M19 5l-9 9M19 13v6H5V5h6"/></svg></a></div><div class="gg-race-session">'+esc([g.venue,g.surface].filter(Boolean).join(" · "))+'</div>'+watch+(!final&&!links.length?'<div class="gg-event-source">'+esc(g.networks.join(" / ")||"Broadcast TBD")+'</div>':"")+leaderMarkup(g)+'</article>'}function raceCard(g){const radio=radioVisible?renderRadio(ggTeamSportRadio("f1",g)):"";const watch='<div class="media-actions watch-only"><div class="media-control watch"><a class="media-launch" href="https://tv.apple.com/us/info/watch-f1" target="_blank" rel="noopener"><span class="media-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 3.5v17l14-8.5z"/></svg></span>'+pill({label:"Apple TV"},"media-name")+'</a></div></div>';return '<article data-gg-card-key="'+esc(g.id)+'" class="game-card gg-race-card gg-event-card"><div class="game-top"><div class="time">'+ggSportAlerts(g,league,esc)+esc(ggCardTime(g))+'</div><div class="badges"><span class="badge">F1</span></div></div><div class="gg-race-title"><a class="gg-event-title-link" href="https://www.formula1.com/en/racing/'+esc(g.date.slice(0,4))+'">'+esc(g.raceName)+' ↗</a></div><div class="gg-race-session">'+esc(g.session)+' · '+esc(g.venue)+'</div>'+(radio?'<div class="gg-nba-media-pair">'+watch+radio+'</div>':watch)+'</article>'}
return card(g);
};

function ggLabelLines(name) {
  const words = String(name).trim().toUpperCase().split(/\s+/);
  if (words.length < 3) return words;
  let best, cost = Infinity;
  for (let i = 1; i < words.length; i++) {
    const lines = [words.slice(0,i).join(" "), words.slice(i).join(" ")];
    const weight = Math.max(...lines.map(line => line.length));
    if (weight < cost) { best = lines; cost = weight; }
  }
  return best;
}
function ggStackedTeamLabel(name, side, escapeHtml, pairWidth) {
  const words = ggLabelLines(name);
  const context = ggStackedTeamLabel.context ||= document.createElement("canvas").getContext("2d");
  context.font = "italic 900 16px system-ui";
  const widths = words.map(word => Math.ceil(context.measureText(word).width));
  const width = Math.max(...widths, pairWidth) + 4;
  const home = side === "home";
  const rows = words.map((word, i) => '<text x="' + (home ? width - 2 : 2) + '" y="' +
    (15 + 17*i) + '" textLength="' + widths[i] + '" lengthAdjust="spacingAndGlyphs">' +
    escapeHtml(word) + '</text>').join("");
  return '<span class="team-name"><svg role="img" aria-label="' + escapeHtml(name) +
    '" width="100%" height="' + (words.length * 14) + '" viewBox="0 0 ' + width + ' ' +
    (words.length * 17) + '" preserveAspectRatio="' + (home ? 'xMaxYMid' : 'xMinYMid') +
    ' meet" style="display:block;fill:currentColor;font:italic 900 16px system-ui;letter-spacing:normal" text-anchor="' +
    (home ? 'end' : 'start') + '">' + rows + '</svg></span>';
}
