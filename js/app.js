
    const DEVICE = detectDevice();


    // ------------------------------------------------------------
    // DATA SOURCE OVERVIEW
    // ------------------------------------------------------------
    // This page is intentionally backend-free: all schedule data is pulled directly
    // from the user's browser with fetch(). No server, API key, or database is used.
    //
    // Primary data source:
    // ESPN's public NFL scoreboard JSON endpoint. It usually includes game date,
    // teams, logos, score, status, clock, possession, timeouts, venue, and the
    // broadcast network string exposed in competition.broadcasts.
    //
    // IMPORTANT LIMITATION:
    // ESPN generally tells us the TV/network owner, not every streaming service
    // carrying that game. The streaming buttons below are a best-effort mapping
    // from network -> likely service options, and they are still subject to local
    // market availability, blackout rules, active subscription, and provider login.
    //
    // Endpoint pattern used by this app:
    // https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?limit=1000&dates=YYYY&seasontype=TYPE&week=WEEK
    const ESPN_BASE = GG_ACTIVE_LEAGUE.scoreboard;
    const ESPN_SUMMARY_BASE = GG_ACTIVE_LEAGUE.summary;
    const MAX_GAMES_TO_SHOW = 18;
    const PROVIDER_PREF_KEY = "gridironGuide.enabledProviders.settings.v5";
    const APP_DATA_VERSION = 21;
    const APP_DATA_VERSION_KEY = "gridironGuide.appDataVersion";
    const SEASON_CACHE_KEY=ggLeagueCacheKey(GG_ACTIVE_LEAGUE.id,"gridironGuide.seasonSchedule.v1");
    const SEASON_CACHE_TTL_MS=30*60*1000;
    const PREGAME_REFRESH_MS=5*60*1000;
    const LIVE_REFRESH_MS=30*1000;
    const STARTUP_BACKGROUND_DELAY_MS=350;
    const RESUME_REFRESH_COOLDOWN_MS=2*60*1000;
    const PREFERRED_PROVIDER_KEY = "gridironGuide.preferredProvider.v1";
    const DIRECTV_ZIP_KEY="gridironGuide.directv.zip.v3";
    const DIRECTV_MARKET_KEY="gridironGuide.directv.market.v1";
    const DIRECTV_MARKET_SOURCE_KEY="gridironGuide.directv.marketSource.v1";
    const DIRECTV_NFL_PACKAGE_KEY="gridironGuide.directv.nflPackage.v1";
    const SUNDAY_TICKET_KEY="gridironGuide.sundayTicket.v1";
    const FAVORITE_TEAMS_KEY="gridironGuide.favoriteTeams.v1";
    const FOLLOWED_GAMES_KEY="gridironGuide.followedGames.v1";
    const NFL_TEAMS = Object.freeze([
      ["ARI","Arizona Cardinals"],["ATL","Atlanta Falcons"],["BAL","Baltimore Ravens"],["BUF","Buffalo Bills"],
      ["CAR","Carolina Panthers"],["CHI","Chicago Bears"],["CIN","Cincinnati Bengals"],["CLE","Cleveland Browns"],
      ["DAL","Dallas Cowboys"],["DEN","Denver Broncos"],["DET","Detroit Lions"],["GB","Green Bay Packers"],
      ["HOU","Houston Texans"],["IND","Indianapolis Colts"],["JAX","Jacksonville Jaguars"],["KC","Kansas City Chiefs"],
      ["LV","Las Vegas Raiders"],["LAC","Los Angeles Chargers"],["LAR","Los Angeles Rams"],["MIA","Miami Dolphins"],
      ["MIN","Minnesota Vikings"],["NE","New England Patriots"],["NO","New Orleans Saints"],["NYG","New York Giants"],
      ["NYJ","New York Jets"],["PHI","Philadelphia Eagles"],["PIT","Pittsburgh Steelers"],["SEA","Seattle Seahawks"],
      ["SF","San Francisco 49ers"],["TB","Tampa Bay Buccaneers"],["TEN","Tennessee Titans"],["WSH","Washington Commanders"]
    ].map(([id,name])=>Object.freeze({league:"NFL",id,name})));
    const WEEKLY_COVERAGE_CACHE_KEY=ggLeagueCacheKey(GG_ACTIVE_LEAGUE.id,"gridironGuide.weeklyCoverage.v2");
    const WEEKLY_COVERAGE_CACHE_TTL_MS=5*60*1000;
    const WEEKLY_COVERAGE_FEED_URL="https://raw.githubusercontent.com/goosetickler/gridiron-guide-next/main/local-coverage-2026.json";
    // v4/v6 invalidate early-game snapshots incorrectly retained after a game ended.
    const FANTASY_CACHE_PREFIX = ggLeagueCacheKey(GG_ACTIVE_LEAGUE.id,"gridironGuide.realFantasy.v5.");
    const LIVE_FANTASY_CACHE_TTL_MS = 90*1000;
    const RECENT_FINAL_FANTASY_CACHE_TTL_MS = 10*60*1000;
    const OLD_FINAL_FANTASY_CACHE_TTL_MS = 6*60*60*1000;
    const fantasyLeaderRequests = new Map();
    const WEEKLY_FANTASY_CACHE_PREFIX=ggLeagueCacheKey(GG_ACTIVE_LEAGUE.id,"gridironGuide.weeklyFantasyAll.v6.");
    const weeklyFantasyRequests=new Map();
    let resultsSubview=localStorage.getItem("gridironGuide.resultsSubview.v1")==="fantasy"?"fantasy":"games";
    let resultsDivisionView=localStorage.getItem("gridironGuide.resultsDivisionView.v1")==="divisions"?"divisions":"weekly";
    let resultsConferenceView="ALL";
    let divisionStandingsCache=null;
    let divisionStandingsFetchedAt=0;
    let weeklyFantasyPosition="ALL";
    const fantasyModeKey="gridironGuide.weeklyFantasyMode.v1";
    let weeklyFantasyMode=localStorage.getItem(fantasyModeKey)==="waivers"?"waivers":"leaders";
    function selectFantasyMode(mode){
      weeklyFantasyMode=mode==="waivers"?"waivers":"leaders";
      localStorage.setItem(fantasyModeKey,weeklyFantasyMode);
    }
    const WAIVER_JSON_URL="https://goosetickler.github.io/streamline-/waivers.json";
    const WAIVER_FALLBACK=JSON.parse(document.getElementById("waiverFallbackData")?.textContent||"{}");
    let waiverData=WAIVER_FALLBACK;
    let waiverLoadPromise=null;
    let waiverLoadAttempted=false;
    let waiverFeedError=false;
    // Waiver recommendations are specific to a REGULAR-SEASON week. The JSON
    // holds only published weeks, beginning with Week 10 in 2026. New weeks can
    // be appended without copying old recommendations or changing this HTML.
    function selectedWaiverWeek(){return ggNflWaiverWeek(selectedScheduleWeek);}
    async function loadWaivers({force=false}={}){
      if(waiverLoadPromise&&!force)return waiverLoadPromise;
      const load=(async()=>{
        try{
          const separator=WAIVER_JSON_URL.includes("?")?"&":"?";
          const response=await fetch(WAIVER_JSON_URL+separator+"v="+Date.now(),{cache:"no-store"});
          if(!response.ok)throw new Error("Waiver file unavailable");
          const payload=await response.json();
          if(!validWaiverPayload(payload))throw new Error("Invalid waiver payload");
          waiverData=payload;
          waiverFeedError=false;
        }catch(_err){
          // Offline/native loads retain the embedded snapshot without claiming
          // a published week is missing if the remote request failed.
          waiverFeedError=true;
        }
        waiverLoadAttempted=true;
        if(weeklyFantasyMode==="waivers")renderWeeklyFantasyPlayers();
        return waiverData;
      })();
      waiverLoadPromise=load;
      try{return await load;}finally{if(waiverLoadPromise===load)waiverLoadPromise=null;}
    }
    // Transitional compatibility for last week's JSON format.
    function rosteredTier(p){
      if(["Low","Medium","High"].includes(p.rostered))return p.rostered;
      return ({High:"Low",Medium:"Medium",Low:"High"})[p.availability]||"Medium";
    }
    function waiverUsageHtml(player,week){
      const bundled=WAIVER_FALLBACK.weeks?.[week]?.players?.find(p=>
        p.name===player.name&&p.team===player.team&&p.position===player.position);
      const u=player.usage??bundled?.usage;
      const match=player.matchup??bundled?.matchup;
      const valid=g=>Number.isInteger(g?.week)&&g.week>0&&g.week<week;
      const num=Number.isFinite;
      const next=Number.isInteger(match?.week)&&match.week>=week&&match.week<=18&&
        /^(?:@|vs) [A-Z]{2,3}$/.test(match.opponent)
        ?`<span>${match.week>week?"Bye · ":""}Wk ${match.week} <b>${escapeHtml(match.opponent)}</b></span>`:"";
      const team=player.team ? `<span class="fantasy-team">${escapeHtml(player.team)}</span>` : "";
      if(!valid(u)&&!next)return team;
      const rows=valid(u)?(Array.isArray(u.previous)?u.previous.filter(g=>valid(g)&&g.week<u.week).slice(-2):[]).concat(u):[];
      const definitions={
        WR:[["Targets","targets"],["Rec","receptions"],["Rec yds","receiving_yards"],["Snaps","snapPct"]],
        RB:[["Carries","carries"],["Targets","targets"],["Total yds","total"],["Snaps","snapPct"]],
        QB:[["Pass yds","passing_yards"],["Pass TD","passing_tds"],["Rush yds","rushing_yards"],["Snaps","snapPct"]],
        K:[["FG","fg_made"],["Long","fg_long"],["XP","pat_made"]]
      };
      const fields=definitions[player.position]||definitions.WR;
      function value(g,k){
        if(k==="total")return num(g.rushing_yards)&&num(g.receiving_yards)?g.rushing_yards+g.receiving_yards:null;
        if(k==="snapPct"&&!(g[k]>=0&&g[k]<=100))return null;
        return num(g[k])?g[k]:null;
      }
      const stats=fields.map(([label,k])=>{
        const v=valid(u)?value(u,k):null;
        if(v===null)return "";
        const att=k==="fg_made"?u.fg_att:k==="pat_made"?u.pat_att:null;
        return `<span><b>${v}${num(att)?"/"+att:k==="snapPct"?"%":""}</b>${label}</span>`;
      }).join("");
      const trendFields={QB:[["Pass att","attempts"],["Snaps","snapPct"]],K:[["FG att","fg_att"],["XP att","pat_att"]],
        RB:[["Carries","carries"],["Targets","targets"],["Snaps","snapPct"]]};
      const metrics=(trendFields[player.position]||[fields[0],fields[3]]).filter(([,k])=>rows.some(g=>value(g,k)!==null));
      const trend=rows.length>1&&metrics.length?`<table class="waiver-trends"><thead><tr><th>Usage</th>${rows.map(g=>`<th>Wk ${g.week}</th>`).join("")}</tr></thead>
        <tbody>${metrics.map(([label,k])=>`<tr><th>${label}</th>${rows.map((g,i)=>{
          const v=value(g,k),prev=i?value(rows[i-1],k):null;
          const delta=i===rows.length-1&&v!==null&&prev!==null?v-prev:0;
          return `<td class="${delta>0?"gain":delta<0?"loss":""}">${v===null?"—":v+(k==="snapPct"?"%":"")}${delta>0?" ↑":delta<0?" ↓":""}</td>`;
        }).join("")}</tr>`).join("")}</tbody></table>`:"";
      const pts=valid(u)&&num(u.points)&&num(u.receptions)?
        `<b>${weeklyFantasyScore(u).toFixed(1)} ${({ppr:"PPR",half:"½ PPR",standard:"STD"})[weeklyScoringMode]} pts</b>`:"";
      return `<div class="waiver-usage">${valid(u)?`<div class="waiver-game"><span>${team} Wk ${u.week}</span>${pts}</div>`:team}
        ${stats?`<div class="waiver-stats">${stats}</div>`:""}${trend}
        ${next?`<div class="waiver-game"><span>Next</span>${next}</div>`:""}</div>`;
    }
    function renderWaivers(){
      const content=document.querySelector("#weeklyFantasyContent");
      if(!content||sortMode!=="final"||resultsSubview!=="fantasy")return;
      const panel=content.closest("#weeklyFantasy");
      document.getElementById("waiverCredits")?.remove();
      const week=selectedWaiverWeek();
      const entry=week!==null&&validWaiverPayload(waiverData)?waiverData.weeks[String(week)]:null;
      if(!entry){
        const message=week===null?"Waiver picks are available for regular-season weeks only."
          :week<10?"Waiver Wire starts in Week 10."
          :!waiverLoadAttempted?`Checking for Week ${week} waiver picks…`
          :waiverFeedError?"Unable to load the latest waiver list. Check your connection and tap Refresh."
          :`No waiver picks published for Week ${week} yet.`;
        content.innerHTML=`<div class="waiver-empty-state">${escapeHtml(message)}</div>`;
        return;
      }
      const players=entry.players.filter(p=>weeklyFantasyPosition==="ALL"||p.position===weeklyFantasyPosition)
        .slice().sort((a,b)=>Number(a.rank||999)-Number(b.rank||999)).slice(0,10);
      const expanded=new Set([...content.querySelectorAll("details[open][data-waiver-key]")].map(el=>el.dataset.waiverKey));
      content.innerHTML=players.length?players.map((p,index)=>{
        const rank=Number(p.rank)||index+1;
        const key=[week,p.name,p.team,p.position].join("|");
        return `<details data-waiver-key="${escapeHtml(key)}" ${expanded.has(key)?"open":""} class="waiver-entry" data-waiver-rank="${rank}">
          <summary class="weekly-player waiver-player" aria-label="${escapeHtml(p.name)}. Show waiver details.">
            <span class="weekly-rank">${index+1}</span>
            ${weeklyPlayerInfo(p)}
            <span class="waiver-trailing"><span class="waiver-expand-chevron" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="m3.5 6 4.5 4 4.5-4"/></svg></span></span>
          </summary>
          <div class="waiver-quick-take">
            ${waiverUsageHtml(p,week)}
            <div class="waiver-game waiver-rostered"><span>Rostered</span><span class="weekly-player-points" data-rostered="${escapeHtml(rosteredTier(p))}" title="Estimated rostered level (not a measured percentage)">${escapeHtml(rosteredTier(p).toUpperCase())}</span></div>
            <p class="waiver-quick-copy">${escapeHtml(p.summary||"Player scouting note not yet published for this week.")}</p>
          </div>
        </details>`;
      }).join(""):`<p class="weekly-progress">No ${escapeHtml(weeklyFantasyPosition)} picks in Week ${week}'s Top 10.</p>`;
      if(content.querySelector(".waiver-usage")){
        panel.insertAdjacentHTML("afterend",'<details id="waiverCredits" class="data-credits"><summary>Data credits</summary><small>Stats and schedules via <a href="https://nflverse.nflverse.com/">nflverse</a> and <a href="https://www.nflfastr.com/">nflfastR</a>. Offensive snaps from <a href="https://www.pro-football-reference.com/">Pro Football Reference</a>.</small></details>');
      }
    }

    const WEEKLY_SCORING_MODES=[{key:"ppr",label:"Full PPR",bonus:1},{key:"half",label:"Half PPR",bonus:0.5},{key:"standard",label:"Standard",bonus:0}];
    let weeklyScoringMode=localStorage.getItem("gridironGuide.weeklyScoring.v1")||"ppr";
    if(!WEEKLY_SCORING_MODES.some(mode=>mode.key===weeklyScoringMode))weeklyScoringMode="ppr";
    let weeklyFantasyPlayers=[];
    let weeklyFantasyLoaded=0;
    let weeklyFantasyExpected=0;
    let weeklyFantasyRenderToken=0;
    const DEFAULT_ENABLED_PROVIDERS = ["youtubetv","hulu","paramount","directv","peacock","netflix","fox","espn","prime","nflplus","fubo","sling","apple","hbomax"];

    // Deep link notes:
    // - Mobile launches are native-app-first; HTTPS is fallback only.
    // - iOS tries the provider custom scheme, then its Universal Link/web URL.
    // - Android uses an explicit package + native scheme intent with browser fallback.
    // - Third-party providers control their schemes/app-link associations and may change them.
    //
    // Provider launch targets. These are SERVICE destinations, not broadcaster identities.
    // Existing `label` values are retained for UI/backward compatibility.
    // Each provider has:
    // - label: readable button/title text
    // - web: reliable browser fallback
    // - ios: optional custom URL scheme. These can change and are not guaranteed.
    // - androidPackage: app package used to build Android intent links with fallback.
    const PROVIDER_LINKS = {
      ...Object.fromEntries(Object.entries(ggBundles.channels).map(([key,[label,web]])=>[key,{label,web,iosUniversal:web,androidWeb:web}])),
      ...ggBundles.services,
      prime: {
        label:"Prime Video",
        web:"https://www.primevideo.com/sports",
        iosUniversal:"https://www.primevideo.com/sports",
        ios:"aiv://",
        androidScheme:"aiv",
        androidPackage:"com.amazon.avod.thirdpartyclient"
      },
      peacock: {
        label:"Peacock",
        web:"https://www.peacocktv.com/",
        iosUniversal:"https://www.peacocktv.com/deeplink",
        ios:"peacocktv://",
        androidScheme:"peacocktv",
        androidWeb:"https://www.peacocktv.com/deeplink",androidPackage:"com.peacocktv.peacockandroid"
      },
      espn: {
        label:"ESPN",
        web:"https://www.espn.com/",
        iosUniversal:"https://www.espn.com/watch/",
        ios:"espn://",
        androidScheme:"espn",
        androidWeb:"https://www.espn.com/watch/",androidPackage:"com.espn.score_center"
      },
      paramount: {
        // Opens Paramount+ sports. Game availability can depend on the user's
        // local CBS station, subscription tier, device, and market.
        label:"CBS / Paramount+",
        web:"https://www.paramountplus.com/shows/nfl-on-cbs/",
        iosUniversal:"https://www.paramountplus.com/shows/nfl-on-cbs/",
        ios:"paramountplus://",
        androidScheme:"paramountplus",
        androidPackage:"com.cbs.ca"
      },
      fox: {
        label:"FOX",
        web:"https://www.foxsports.com/live",
        iosUniversal:"https://www.foxsports.com/live",
        ios:"foxsports://",
        androidScheme:"foxsports",
        androidPackage:"com.foxsports.android"
      },
      hulu: {
        label:"Hulu + Live TV",
        web:"https://www.hulu.com/",
        iosUniversal:"https://www.hulu.com/nfl",
        ios:"hulu://",
        androidScheme:"hulu",
        androidPackage:"com.hulu.plus"
      },
      nflnetwork: {
        label:"NFL Network",
        web:"https://www.nfl.com/network/",
        iosUniversal:"https://www.nfl.com/network/",
        ios:"nfl://",
        androidScheme:"nfl",
        androidWeb:"https://www.nfl.com/",androidPackage:"com.gotv.nflgamecenter.us.lite"
      },
      nflplus: {
        label:"NFL+",
        web:"https://www.nfl.com/plus/",
        iosUniversal:"https://www.nfl.com/plus/",
        ios:"nfl://",
        androidScheme:"nfl",
        androidWeb:"https://www.nfl.com/plus/",androidPackage:"com.gotv.nflgamecenter.us.lite"
      },
      directv: {label:"DIRECTV",web:"https://www.directv.com/stream/",iosUniversal:"https://stream.directv.com/",ios:"directv://",androidScheme:"directv",androidPackage:"com.att.tv"},
      netflix:{label:"Netflix",web:"https://www.netflix.com/",iosUniversal:"https://www.netflix.com/",ios:"nflx://",androidScheme:"nflx",androidPackage:"com.netflix.mediaclient"},
      youtubetv: {
        label:"YouTube TV",
        web:"https://tv.youtube.com/",
        iosUniversal:"https://tv.youtube.com/",
        ios:"youtubetv://",
        androidScheme:"youtubetv",
        androidPackage:"com.google.android.apps.youtube.unplugged"
      },
      sundayticket: {
        label:"NFL Sunday Ticket",
        web:"https://tv.youtube.com/",
        iosUniversal:"https://tv.youtube.com/",
        ios:"youtubetv://",
        androidScheme:"youtubetv",
        androidPackage:"com.google.android.apps.youtube.unplugged"
      }
    };

    // Single-provider fallback used by the large WATCH button.
    // Multi-provider icons are handled by NETWORK_STREAM_MAP below.
    const NETWORK_TO_PROVIDER = {
      "prime video":"prime", "prime":"prime", "amazon":"prime",
      "nbc":"peacock", "peacock":"peacock",
      "espn":"espn", "abc":"abc",
      "cbs":"paramount", "paramount":"paramount",
      "fox":"fox",
      "hulu":"hulu",
      "nfl network":"nflnetwork", "nfln":"nflnetwork",
      "youtube":"youtubetv"
    };
    // Multi-provider mapping.
    // This does NOT prove a user can watch a specific game. It adds useful launch
    // choices based on published provider/network relationships:
    // - YouTube TV and Hulu + Live TV can carry local/national broadcast networks,
    //   but local affiliate availability depends on ZIP code and blackout rules.
    // - Paramount+ maps to NFL on CBS games.
    // - FOX maps to games televised on FOX via FOX Sports / FOX One.
    // - NFL+ is included as a mobile/local/primetime fallback where eligible.
    // Release 1 provider distribution rules.
    // NFL+ is intentionally limited to live local/primetime windows and NFL Network;
    // it is NOT a general live option for Sunday-afternoon CBS/FOX games.
    // Paramount+ is included as an inferred option for CBS, subject to the user's
    // local CBS market availability.
    const NETWORK_DISTRIBUTION = Object.freeze({
      CBS: ["paramount","youtubetv","hulu"],
      NBC: ["youtubetv","hulu","nflplus"],
      FOX_NATIONAL: ["fox","youtubetv","hulu"],
      FOX_REGIONAL: ["fox","youtubetv","hulu"],
      FOX_LOCAL: ["youtubetv","hulu"],
      ESPN: ["espn","youtubetv","hulu","nflplus"],
      ABC: ["abc","youtubetv","hulu","nflplus"],
      NFL_NETWORK: ["nflplus","youtubetv","hulu"],
      PRIME: ["prime","nflplus"],
      NETFLIX: ["netflix","nflplus"],
      PEACOCK_EXCLUSIVE: ["peacock","nflplus"]
    });

    // Release 4.11: canonical broadcaster/provider metadata.
    //
    // IMPORTANT: this is intentionally a DATA-MODEL cleanup, not a filtering change.
    // NETWORK_DISTRIBUTION above remains the single source of truth for which provider
    // keys are initially associated with each classified broadcast window.
    //
    // "Broadcaster/network" describes the rights/window ESPN reports.
    // "Provider/service" describes an app or subscription destination the user can open.
    const BROADCAST_NETWORKS = Object.freeze({
      CBS: Object.freeze({id:"CBS",label:"CBS",kind:"broadcast"}),
      NBC: Object.freeze({id:"NBC",label:"NBC",kind:"broadcast"}),
      FOX_NATIONAL: Object.freeze({id:"FOX_NATIONAL",label:"FOX",kind:"broadcast"}),
      FOX_REGIONAL: Object.freeze({id:"FOX_REGIONAL",label:"FOX",kind:"broadcast"}),
      FOX_LOCAL: Object.freeze({id:"FOX_LOCAL",label:"FOX",kind:"broadcast"}),
      ESPN: Object.freeze({id:"ESPN",label:"ESPN",kind:"cable"}),
      ABC: Object.freeze({id:"ABC",label:"ABC",kind:"broadcast"}),
      NFL_NETWORK: Object.freeze({id:"NFL_NETWORK",label:"NFL Network",kind:"cable"}),
      PRIME: Object.freeze({id:"PRIME",label:"Prime Video",kind:"streaming-exclusive"}),
      NETFLIX: Object.freeze({id:"NETFLIX",label:"Netflix",kind:"streaming-exclusive"}),
      PEACOCK_EXCLUSIVE: Object.freeze({id:"PEACOCK_EXCLUSIVE",label:"Peacock",kind:"streaming-exclusive"}),
      UNKNOWN: Object.freeze({id:"UNKNOWN",label:"Unknown",kind:"unknown"})
    });

    function getBroadcastNetworkMeta(networkClass){
      return BROADCAST_NETWORKS[networkClass] || BROADCAST_NETWORKS.UNKNOWN;
    }

    function getBroadcastContext(game){
      const networkClass=classifyBroadcastNetwork(game);
      const network=getBroadcastNetworkMeta(networkClass);
      return {
        networkClass,
        network,
        broadcasterLabel:network.label,
        // Clone the existing array so callers cannot mutate the distribution table.
        providers:[...(NETWORK_DISTRIBUTION[networkClass]||[])]
      };
    }

    // Release 3.5: expanded static CBS/FOX affiliate directory for nationwide market recognition.
    // CBS callsigns are cross-checked against CBS News' affiliate directory (updated Mar. 25, 2026).
    // FOX callsigns are seeded from the maintained usa-local-epg local-affiliate list and are used
    // only as market/affiliate evidence; weekly NFL station selection still must be proven separately.
    const NATIONAL_LOCAL_AFFILIATES = [
      {parent:'CBS',state:'AK',city:'Anchorage',callsign:'KYES'},
      {parent:'CBS',state:'AK',city:'Fairbanks',callsign:'KXDF'},
      {parent:'CBS',state:'AL',city:'Birmingham',callsign:'WIAT'},
      {parent:'CBS',state:'AL',city:'Dothan',callsign:'WTVY'},
      {parent:'CBS',state:'AL',city:'Huntsville',callsign:'WHNT'},
      {parent:'CBS',state:'AL',city:'Mobile',callsign:'WKRG'},
      {parent:'CBS',state:'AL',city:'Montgomery',callsign:'WAKA'},
      {parent:'CBS',state:'AR',city:'Fort Smith',callsign:'KFSM'},
      {parent:'CBS',state:'AR',city:'Little Rock',callsign:'KTHV'},
      {parent:'CBS',state:'AZ',city:'Phoenix',callsign:'KPHO'},
      {parent:'CBS',state:'AZ',city:'Tucson',callsign:'KOLD'},
      {parent:'CBS',state:'AZ',city:'Yuma',callsign:'KYMA'},
      {parent:'CBS',state:'CA',city:'Bakersfield',callsign:'KBAK'},
      {parent:'CBS',state:'CA',city:'Chico',callsign:'KHSL'},
      {parent:'CBS',state:'CA',city:'Eureka',callsign:'KVIQ'},
      {parent:'CBS',state:'CA',city:'Fresno',callsign:'KGPE'},
      {parent:'CBS',state:'CA',city:'Los Angeles',callsign:'KCBS'},
      {parent:'CBS',state:'CA',city:'Monterey',callsign:'KION'},
      {parent:'CBS',state:'CA',city:'Palm Springs',callsign:'KPSP'},
      {parent:'CBS',state:'CA',city:'Sacramento',callsign:'KOVR'},
      {parent:'CBS',state:'CA',city:'San Diego',callsign:'KFMB'},
      {parent:'CBS',state:'CA',city:'San Francisco',callsign:'KPIX'},
      {parent:'CBS',state:'CA',city:'Santa Barbara',callsign:'KEYT'},
      {parent:'CBS',state:'CO',city:'Colorado Springs',callsign:'KKTV'},
      {parent:'CBS',state:'CO',city:'Denver',callsign:'KCNC'},
      {parent:'CBS',state:'CO',city:'Grand Junction',callsign:'KREX'},
      {parent:'CBS',state:'CT',city:'Hartford',callsign:'WFSB'},
      {parent:'CBS',state:'DC',city:'Washington',callsign:'WUSA'},
      {parent:'CBS',state:'FL',city:'Fort Myers',callsign:'WINK'},
      {parent:'CBS',state:'FL',city:'Gainesville',callsign:'WGFL'},
      {parent:'CBS',state:'FL',city:'Jacksonville',callsign:'WJAX'},
      {parent:'CBS',state:'FL',city:'Miami',callsign:'WFOR'},
      {parent:'CBS',state:'FL',city:'Orlando',callsign:'WKMG'},
      {parent:'CBS',state:'FL',city:'Panama City',callsign:'WECP'},
      {parent:'CBS',state:'FL',city:'Tallahassee',callsign:'WCTV'},
      {parent:'CBS',state:'FL',city:'Tampa',callsign:'WTSP'},
      {parent:'CBS',state:'FL',city:'West Palm Beach',callsign:'WPEC'},
      {parent:'CBS',state:'GA',city:'Albany',callsign:'WSWG'},
      {parent:'CBS',state:'GA',city:'Atlanta',callsign:'WUPA'},
      {parent:'CBS',state:'GA',city:'Augusta',callsign:'WRDW'},
      {parent:'CBS',state:'GA',city:'Columbus',callsign:'WRBL'},
      {parent:'CBS',state:'GA',city:'Macon',callsign:'WMAZ'},
      {parent:'CBS',state:'GA',city:'Savannah',callsign:'WTOC'},
      {parent:'CBS',state:'HI',city:'Honolulu',callsign:'KGMB'},
      {parent:'CBS',state:'IA',city:'Cedar Rapids',callsign:'KGAN'},
      {parent:'CBS',state:'IA',city:'Davenport',callsign:'WHBF'},
      {parent:'CBS',state:'IA',city:'Des Moines',callsign:'KCCI'},
      {parent:'CBS',state:'IA',city:'Ottumwa',callsign:'KTVO'},
      {parent:'CBS',state:'IA',city:'Sioux City',callsign:'KPTH'},
      {parent:'CBS',state:'ID',city:'Boise',callsign:'KBOI'},
      {parent:'CBS',state:'ID',city:'Idaho Falls',callsign:'KIFI'},
      {parent:'CBS',state:'ID',city:'Lewiston',callsign:'KLEW'},
      {parent:'CBS',state:'ID',city:'Twin Falls',callsign:'KMVT'},
      {parent:'CBS',state:'IL',city:'Champaign',callsign:'WCIA'},
      {parent:'CBS',state:'IL',city:'Chicago',callsign:'WBBM'},
      {parent:'CBS',state:'IL',city:'Peoria',callsign:'WMBD'},
      {parent:'CBS',state:'IL',city:'Quincy',callsign:'KHQA'},
      {parent:'CBS',state:'IL',city:'Rockford',callsign:'WIFR'},
      {parent:'CBS',state:'IN',city:'Evansville',callsign:'WEVV'},
      {parent:'CBS',state:'IN',city:'Fort Wayne',callsign:'WANE'},
      {parent:'CBS',state:'IN',city:'Indianapolis',callsign:'WTTV'},
      {parent:'CBS',state:'IN',city:'Lafayette',callsign:'WLFI'},
      {parent:'CBS',state:'IN',city:'South Bend',callsign:'WSBT'},
      {parent:'CBS',state:'IN',city:'Terre Haute',callsign:'WTHI'},
      {parent:'CBS',state:'KS',city:'Topeka',callsign:'WIBW'},
      {parent:'CBS',state:'KS',city:'Wichita',callsign:'KWCH'},
      {parent:'CBS',state:'KY',city:'Bowling Green',callsign:'WNKY'},
      {parent:'CBS',state:'KY',city:'Lexington',callsign:'WKYT'},
      {parent:'CBS',state:'KY',city:'Louisville',callsign:'WLKY'},
      {parent:'CBS',state:'LA',city:'Baton Rouge',callsign:'WAFB'},
      {parent:'CBS',state:'LA',city:'Lafayette',callsign:'KLFY'},
      {parent:'CBS',state:'LA',city:'Monroe',callsign:'KNOE'},
      {parent:'CBS',state:'LA',city:'New Orleans',callsign:'WWL'},
      {parent:'CBS',state:'LA',city:'Shreveport',callsign:'KSLA'},
      {parent:'CBS',state:'MA',city:'Boston',callsign:'WBZ'},
      {parent:'CBS',state:'MA',city:'Springfield',callsign:'WSHM'},
      {parent:'CBS',state:'MD',city:'Baltimore',callsign:'WJZ'},
      {parent:'CBS',state:'MD',city:'Salisbury',callsign:'WBOC'},
      {parent:'CBS',state:'ME',city:'Bangor',callsign:'WABI'},
      {parent:'CBS',state:'ME',city:'Portland',callsign:'WGME'},
      {parent:'CBS',state:'ME',city:'Presque Isle',callsign:'WAGM'},
      {parent:'CBS',state:'MI',city:'Alpena',callsign:'WBKB'},
      {parent:'CBS',state:'MI',city:'Detroit',callsign:'WWJ'},
      {parent:'CBS',state:'MI',city:'Grand Rapids',callsign:'WWMT'},
      {parent:'CBS',state:'MI',city:'Lansing',callsign:'WLNS'},
      {parent:'CBS',state:'MI',city:'Marquette',callsign:'WZMQ'},
      {parent:'CBS',state:'MI',city:'Traverse City',callsign:'WWTV'},
      {parent:'CBS',state:'MN',city:'Duluth',callsign:'KBJR'},
      {parent:'CBS',state:'MN',city:'Mankato',callsign:'KEYC'},
      {parent:'CBS',state:'MN',city:'Minneapolis',callsign:'WCCO'},
      {parent:'CBS',state:'MN',city:'Rochester',callsign:'KIMT'},
      {parent:'CBS',state:'MO',city:'Columbia',callsign:'KRCG'},
      {parent:'CBS',state:'MO',city:'Joplin',callsign:'KOAM'},
      {parent:'CBS',state:'MO',city:'Kansas City',callsign:'KCTV'},
      {parent:'CBS',state:'MO',city:'Springfield',callsign:'KOLR'},
      {parent:'CBS',state:'MO',city:'St Joseph',callsign:'KCJO'},
      {parent:'CBS',state:'MO',city:'St Louis',callsign:'KMOV'},
      {parent:'CBS',state:'MS',city:'Biloxi',callsign:'WLOX'},
      {parent:'CBS',state:'MS',city:'Columbus',callsign:'WCBI'},
      {parent:'CBS',state:'MS',city:'Greenwood',callsign:'WXVT'},
      {parent:'CBS',state:'MS',city:'Hattiesburg',callsign:'WHLT'},
      {parent:'CBS',state:'MS',city:'Jackson',callsign:'WJTV'},
      {parent:'CBS',state:'MS',city:'Meridian',callsign:'WMDN'},
      {parent:'CBS',state:'MT',city:'Billings',callsign:'KTVQ'},
      {parent:'CBS',state:'MT',city:'Butte',callsign:'KXLF'},
      {parent:'CBS',state:'MT',city:'Great Falls',callsign:'KRTV'},
      {parent:'CBS',state:'MT',city:'Helena',callsign:'KXLH'},
      {parent:'CBS',state:'MT',city:'Missoula',callsign:'KPAX'},
      {parent:'CBS',state:'NC',city:'Charlotte',callsign:'WBTV'},
      {parent:'CBS',state:'NC',city:'Greensboro',callsign:'WFMY'},
      {parent:'CBS',state:'NC',city:'Greenville',callsign:'WNCT'},
      {parent:'CBS',state:'NC',city:'Raleigh',callsign:'WNCN'},
      {parent:'CBS',state:'NC',city:'Wilmington',callsign:'WWAY'},
      {parent:'CBS',state:'ND',city:'Fargo',callsign:'KXJB'},
      {parent:'CBS',state:'ND',city:'Minot',callsign:'KXMC'},
      {parent:'CBS',state:'NE',city:'Lincoln',callsign:'KOLN'},
      {parent:'CBS',state:'NE',city:'North Platte',callsign:'KNPL'},
      {parent:'CBS',state:'NE',city:'Omaha',callsign:'KMTV'},
      {parent:'CBS',state:'NM',city:'Albuquerque',callsign:'KRQE'},
      {parent:'CBS',state:'NV',city:'Las Vegas',callsign:'KLAS'},
      {parent:'CBS',state:'NV',city:'Reno',callsign:'KTVN'},
      {parent:'CBS',state:'NY',city:'Albany',callsign:'WRGB'},
      {parent:'CBS',state:'NY',city:'Binghamton',callsign:'WBNG'},
      {parent:'CBS',state:'NY',city:'Buffalo',callsign:'WIVB'},
      {parent:'CBS',state:'NY',city:'Elmira',callsign:'WENY'},
      {parent:'CBS',state:'NY',city:'New York',callsign:'WCBS'},
      {parent:'CBS',state:'NY',city:'Rochester',callsign:'WROC'},
      {parent:'CBS',state:'NY',city:'Syracuse',callsign:'WKOF'},
      {parent:'CBS',state:'NY',city:'Utica',callsign:'WKTV'},
      {parent:'CBS',state:'NY',city:'Watertown',callsign:'WWNY'},
      {parent:'CBS',state:'OH',city:'Cincinnati',callsign:'WKRC'},
      {parent:'CBS',state:'OH',city:'Cleveland',callsign:'WOIO'},
      {parent:'CBS',state:'OH',city:'Columbus',callsign:'WBNS'},
      {parent:'CBS',state:'OH',city:'Dayton',callsign:'WHIO'},
      {parent:'CBS',state:'OH',city:'Lima',callsign:'WOHL'},
      {parent:'CBS',state:'OH',city:'Toledo',callsign:'WTOL'},
      {parent:'CBS',state:'OH',city:'Youngstown',callsign:'WKBN'},
      {parent:'CBS',state:'OK',city:'Oklahoma City',callsign:'KWTV'},
      {parent:'CBS',state:'OK',city:'Tulsa',callsign:'KOTV'},
      {parent:'CBS',state:'OR',city:'Bend',callsign:'KBNZ'},
      {parent:'CBS',state:'OR',city:'Eugene',callsign:'KVAL'},
      {parent:'CBS',state:'OR',city:'Medford',callsign:'KTVL'},
      {parent:'CBS',state:'OR',city:'Portland',callsign:'KOIN'},
      {parent:'CBS',state:'PA',city:'Erie',callsign:'WSEE'},
      {parent:'CBS',state:'PA',city:'Harrisburg',callsign:'WHP'},
      {parent:'CBS',state:'PA',city:'Johnstown',callsign:'WTAJ'},
      {parent:'CBS',state:'PA',city:'Philadelphia',callsign:'KYW'},
      {parent:'CBS',state:'PA',city:'Pittsburgh',callsign:'KDKA'},
      {parent:'CBS',state:'PA',city:'Wilkes Barre',callsign:'WYOU'},
      {parent:'CBS',state:'RI',city:'Providence',callsign:'WPRI'},
      {parent:'CBS',state:'SC',city:'Charleston',callsign:'WCSC'},
      {parent:'CBS',state:'SC',city:'Columbia',callsign:'WLTX'},
      {parent:'CBS',state:'SC',city:'Greenville',callsign:'WSPA'},
      {parent:'CBS',state:'SC',city:'Myrtle Beach',callsign:'WBTW'},
      {parent:'CBS',state:'SD',city:'Rapid City',callsign:'KCLO'},
      {parent:'CBS',state:'SD',city:'Sioux Falls',callsign:'KELO'},
      {parent:'CBS',state:'TN',city:'Chattanooga',callsign:'WDEF'},
      {parent:'CBS',state:'TN',city:'Knoxville',callsign:'WVLT'},
      {parent:'CBS',state:'TN',city:'Memphis',callsign:'WREG'},
      {parent:'CBS',state:'TN',city:'Nashville',callsign:'WTVF'},
      {parent:'CBS',state:'TN',city:'Tri Cities',callsign:'WJHL'},
      {parent:'CBS',state:'TX',city:'Abilene',callsign:'KTAB'},
      {parent:'CBS',state:'TX',city:'Amarillo',callsign:'KFDA'},
      {parent:'CBS',state:'TX',city:'Austin',callsign:'KEYE'},
      {parent:'CBS',state:'TX',city:'Beaumont',callsign:'KFDM'},
      {parent:'CBS',state:'TX',city:'Corpus Christi',callsign:'KZTV'},
      {parent:'CBS',state:'TX',city:'Dallas',callsign:'KTVT'},
      {parent:'CBS',state:'TX',city:'El Paso',callsign:'KDBC'},
      {parent:'CBS',state:'TX',city:'Harlingen',callsign:'KVEO'},
      {parent:'CBS',state:'TX',city:'Houston',callsign:'KHOU'},
      {parent:'CBS',state:'TX',city:'Lubbock',callsign:'KLBK'},
      {parent:'CBS',state:'TX',city:'Odessa',callsign:'KOSA'},
      {parent:'CBS',state:'TX',city:'San Angelo',callsign:'KLST'},
      {parent:'CBS',state:'TX',city:'San Antonio',callsign:'KENS'},
      {parent:'CBS',state:'TX',city:'Sherman',callsign:'KXII'},
      {parent:'CBS',state:'TX',city:'Tyler',callsign:'KYTX'},
      {parent:'CBS',state:'TX',city:'Waco',callsign:'KWTX'},
      {parent:'CBS',state:'TX',city:'Wichita Falls',callsign:'KAUZ'},
      {parent:'CBS',state:'UT',city:'Salt Lake City',callsign:'KUTV'},
      {parent:'CBS',state:'VT',city:'Burlington',callsign:'WCAX'},
      {parent:'CBS',state:'VA',city:'Charlottesville',callsign:'WCAV'},
      {parent:'CBS',state:'VA',city:'Norfolk',callsign:'WTKR'},
      {parent:'CBS',state:'VA',city:'Richmond',callsign:'WTVR'},
      {parent:'CBS',state:'VA',city:'Roanoke',callsign:'WDBJ'},
      {parent:'CBS',state:'WA',city:'Seattle',callsign:'KIRO'},
      {parent:'CBS',state:'WA',city:'Spokane',callsign:'KREM'},
      {parent:'CBS',state:'WA',city:'Yakima',callsign:'KIMA'},
      {parent:'CBS',state:'WI',city:'Green Bay',callsign:'WFRV'},
      {parent:'CBS',state:'WI',city:'La Crosse',callsign:'WKBT'},
      {parent:'CBS',state:'WI',city:'Madison',callsign:'WISC'},
      {parent:'CBS',state:'WI',city:'Milwaukee',callsign:'WDJT'},
      {parent:'CBS',state:'WI',city:'Wausau',callsign:'WSAW'},
      {parent:'CBS',state:'WV',city:'Charleston',callsign:'WOWK'},
      {parent:'CBS',state:'WV',city:'Clarksburg',callsign:'WDTV'},
      {parent:'CBS',state:'WV',city:'Wheeling',callsign:'WTRF'},
      {parent:'CBS',state:'WY',city:'Cheyenne',callsign:'KGWN'},
      {parent:'FOX_LOCAL',state:'AK',city:'Anchorage',callsign:'KTBY'},
      {parent:'FOX_LOCAL',state:'AK',city:'Fairbanks',callsign:'KATN'},
      {parent:'FOX_LOCAL',state:'AL',city:'Birmingham',callsign:'WBRC'},
      {parent:'FOX_LOCAL',state:'AL',city:'Dothan',callsign:'WDFX'},
      {parent:'FOX_LOCAL',state:'AL',city:'Huntsville',callsign:'WZDX'},
      {parent:'FOX_LOCAL',state:'AL',city:'Mobile',callsign:'WALA'},
      {parent:'FOX_LOCAL',state:'AL',city:'Montgomery',callsign:'WCOV'},
      {parent:'FOX_LOCAL',state:'AR',city:'Fort Smith',callsign:'KFTA'},
      {parent:'FOX_LOCAL',state:'AR',city:'Jonesboro',callsign:'KJNB'},
      {parent:'FOX_LOCAL',state:'AR',city:'Little Rock',callsign:'KLRT'},
      {parent:'FOX_LOCAL',state:'AZ',city:'Phoenix',callsign:'KSAZ'},
      {parent:'FOX_LOCAL',state:'AZ',city:'Tucson',callsign:'KMSB'},
      {parent:'FOX_LOCAL',state:'AZ',city:'Yuma',callsign:'KECY'},
      {parent:'FOX_LOCAL',state:'CA',city:'Bakersfield',callsign:'KBFX'},
      {parent:'FOX_LOCAL',state:'CA',city:'Chico',callsign:'KCVU'},
      {parent:'FOX_LOCAL',state:'CA',city:'Eureka',callsign:'KBVU'},
      {parent:'FOX_LOCAL',state:'CA',city:'Fresno',callsign:'KMPH'},
      {parent:'FOX_LOCAL',state:'CA',city:'Los Angeles',callsign:'KTTV'},
      {parent:'FOX_LOCAL',state:'CA',city:'Monterey',callsign:'KCBA'},
      {parent:'FOX_LOCAL',state:'CA',city:'Palm Springs',callsign:'KDFX'},
      {parent:'FOX_LOCAL',state:'CA',city:'Sacramento',callsign:'KTXL'},
      {parent:'FOX_LOCAL',state:'CA',city:'San Diego',callsign:'KSWB'},
      {parent:'FOX_LOCAL',state:'CA',city:'San Francisco',callsign:'KTVU'},
      {parent:'FOX_LOCAL',state:'CA',city:'Santa Barbara',callsign:'KKFX'},
      {parent:'FOX_LOCAL',state:'CO',city:'Colorado Springs',callsign:'KXRM'},
      {parent:'FOX_LOCAL',state:'CO',city:'Denver',callsign:'KDVR'},
      {parent:'FOX_LOCAL',state:'CO',city:'Grand Junction',callsign:'KFQX'},
      {parent:'FOX_LOCAL',state:'CT',city:'Hartford',callsign:'WTIC'},
      {parent:'FOX_LOCAL',state:'DC',city:'Washington',callsign:'WTTG'},
      {parent:'FOX_LOCAL',state:'FL',city:'Fort Myers',callsign:'WFTX'},
      {parent:'FOX_LOCAL',state:'FL',city:'Gainesville',callsign:'WOGX'},
      {parent:'FOX_LOCAL',state:'FL',city:'Jacksonville',callsign:'WFOX'},
      {parent:'FOX_LOCAL',state:'FL',city:'Miami',callsign:'WSVN'},
      {parent:'FOX_LOCAL',state:'FL',city:'Orlando',callsign:'WOFL'},
      {parent:'FOX_LOCAL',state:'FL',city:'Panama City',callsign:'WPGX'},
      {parent:'FOX_LOCAL',state:'FL',city:'Tallahassee',callsign:'WTWC'},
      {parent:'FOX_LOCAL',state:'FL',city:'Tampa',callsign:'WTVT'},
      {parent:'FOX_LOCAL',state:'FL',city:'West Palm Beach',callsign:'WFLX'},
      {parent:'FOX_LOCAL',state:'GA',city:'Albany',callsign:'WFXL'},
      {parent:'FOX_LOCAL',state:'GA',city:'Atlanta',callsign:'WAGA'},
      {parent:'FOX_LOCAL',state:'GA',city:'Augusta',callsign:'WFXG'},
      {parent:'FOX_LOCAL',state:'GA',city:'Columbus',callsign:'WXTX'},
      {parent:'FOX_LOCAL',state:'GA',city:'Macon',callsign:'WGXA'},
      {parent:'FOX_LOCAL',state:'GA',city:'Savannah',callsign:'WTGS'},
      {parent:'FOX_LOCAL',state:'HI',city:'Honolulu',callsign:'KHON'},
      {parent:'FOX_LOCAL',state:'IA',city:'Cedar Rapids',callsign:'KFXA'},
      {parent:'FOX_LOCAL',state:'IA',city:'Davenport',callsign:'KLJB'},
      {parent:'FOX_LOCAL',state:'IA',city:'Des Moines',callsign:'KDSM'},
      {parent:'FOX_LOCAL',state:'IA',city:'Ottumwa',callsign:'KYOU'},
      {parent:'FOX_LOCAL',state:'IA',city:'Sioux City',callsign:'KPTH'},
      {parent:'FOX_LOCAL',state:'ID',city:'Boise',callsign:'KNIN'},
      {parent:'FOX_LOCAL',state:'ID',city:'Idaho Falls',callsign:'KXPI'},
      {parent:'FOX_LOCAL',state:'ID',city:'Twin Falls',callsign:'KSVT'},
      {parent:'FOX_LOCAL',state:'IL',city:'Champaign',callsign:'WCCU'},
      {parent:'FOX_LOCAL',state:'IL',city:'Chicago',callsign:'WFLD'},
      {parent:'FOX_LOCAL',state:'IL',city:'Peoria',callsign:'WYZZ'},
      {parent:'FOX_LOCAL',state:'IL',city:'Quincy',callsign:'WGEM'},
      {parent:'FOX_LOCAL',state:'IL',city:'Rockford',callsign:'WQRF'},
      {parent:'FOX_LOCAL',state:'IL',city:'Springfield',callsign:'WRSP'},
      {parent:'FOX_LOCAL',state:'IN',city:'Evansville',callsign:'WEVV'},
      {parent:'FOX_LOCAL',state:'IN',city:'Fort Wayne',callsign:'WFFT'},
      {parent:'FOX_LOCAL',state:'IN',city:'Indianapolis',callsign:'WXIN'},
      {parent:'FOX_LOCAL',state:'IN',city:'Lafayette',callsign:'WPBI'},
      {parent:'FOX_LOCAL',state:'IN',city:'South Bend',callsign:'WSBT'},
      {parent:'FOX_LOCAL',state:'IN',city:'Terre Haute',callsign:'WTHI'},
      {parent:'FOX_LOCAL',state:'KS',city:'Topeka',callsign:'KTMJ'},
      {parent:'FOX_LOCAL',state:'KS',city:'Wichita',callsign:'KSAS'},
      {parent:'FOX_LOCAL',state:'KY',city:'Bowling Green',callsign:'WBKO'},
      {parent:'FOX_LOCAL',state:'KY',city:'Lexington',callsign:'WDKY'},
      {parent:'FOX_LOCAL',state:'KY',city:'Louisville',callsign:'WDRB'},
      {parent:'FOX_LOCAL',state:'LA',city:'Baton Rouge',callsign:'WGMB'},
      {parent:'FOX_LOCAL',state:'LA',city:'Lafayette',callsign:'KADN'},
      {parent:'FOX_LOCAL',state:'LA',city:'Monroe',callsign:'KARD'},
      {parent:'FOX_LOCAL',state:'LA',city:'New Orleans',callsign:'WVUE'},
      {parent:'FOX_LOCAL',state:'LA',city:'Shreveport',callsign:'KMSS'},
      {parent:'FOX_LOCAL',state:'MA',city:'Boston',callsign:'WFXT'},
      {parent:'FOX_LOCAL',state:'MA',city:'Springfield',callsign:'WGGB'},
      {parent:'FOX_LOCAL',state:'MD',city:'Baltimore',callsign:'WBFF'},
      {parent:'FOX_LOCAL',state:'MD',city:'Salisbury',callsign:'WBOC'},
      {parent:'FOX_LOCAL',state:'ME',city:'Bangor',callsign:'WFVX'},
      {parent:'FOX_LOCAL',state:'ME',city:'Portland',callsign:'WPFO'},
      {parent:'FOX_LOCAL',state:'ME',city:'Presque Isle',callsign:'WAGM'},
      {parent:'FOX_LOCAL',state:'MI',city:'Alpena',callsign:'WBKB'},
      {parent:'FOX_LOCAL',state:'MI',city:'Detroit',callsign:'WJBK'},
      {parent:'FOX_LOCAL',state:'MI',city:'Flint',callsign:'WSMH'},
      {parent:'FOX_LOCAL',state:'MI',city:'Grand Rapids',callsign:'WXMI'},
      {parent:'FOX_LOCAL',state:'MI',city:'Lansing',callsign:'WSYM'},
      {parent:'FOX_LOCAL',state:'MI',city:'Marquette',callsign:'WLUC'},
      {parent:'FOX_LOCAL',state:'MI',city:'Traverse City',callsign:'WFQX'},
      {parent:'FOX_LOCAL',state:'MN',city:'Duluth',callsign:'KQDS'},
      {parent:'FOX_LOCAL',state:'MN',city:'Mankato',callsign:'KEYC'},
      {parent:'FOX_LOCAL',state:'MN',city:'Minneapolis',callsign:'KMSP'},
      {parent:'FOX_LOCAL',state:'MN',city:'Rochester',callsign:'KXLT'},
      {parent:'FOX_LOCAL',state:'MO',city:'Columbia',callsign:'KQFX'},
      {parent:'FOX_LOCAL',state:'MO',city:'Joplin',callsign:'KFJX'},
      {parent:'FOX_LOCAL',state:'MO',city:'Kansas City',callsign:'WDAF'},
      {parent:'FOX_LOCAL',state:'MO',city:'Springfield',callsign:'KRBK'},
      {parent:'FOX_LOCAL',state:'MO',city:'St Joseph',callsign:'KNPN'},
      {parent:'FOX_LOCAL',state:'MO',city:'St Louis',callsign:'KTVI'},
      {parent:'FOX_LOCAL',state:'MS',city:'Biloxi',callsign:'WXXV'},
      {parent:'FOX_LOCAL',state:'MS',city:'Columbus',callsign:'WLOV'},
      {parent:'FOX_LOCAL',state:'MS',city:'Greenwood',callsign:'WABG'},
      {parent:'FOX_LOCAL',state:'MS',city:'Hattiesburg',callsign:'WHPM'},
      {parent:'FOX_LOCAL',state:'MS',city:'Jackson',callsign:'WDBD'},
      {parent:'FOX_LOCAL',state:'MS',city:'Meridian',callsign:'WGBC'},
      {parent:'FOX_LOCAL',state:'MT',city:'Billings',callsign:'KHMT'},
      {parent:'FOX_LOCAL',state:'MT',city:'Butte',callsign:'KWYB'},
      {parent:'FOX_LOCAL',state:'MT',city:'Great Falls',callsign:'KFBB'},
      {parent:'FOX_LOCAL',state:'MT',city:'Helena',callsign:'KHBB'},
      {parent:'FOX_LOCAL',state:'MT',city:'Missoula',callsign:'KTMF'},
      {parent:'FOX_LOCAL',state:'NC',city:'Charlotte',callsign:'WJZY'},
      {parent:'FOX_LOCAL',state:'NC',city:'Greensboro',callsign:'WGHP'},
      {parent:'FOX_LOCAL',state:'NC',city:'Greenville',callsign:'WYDO'},
      {parent:'FOX_LOCAL',state:'NC',city:'Raleigh',callsign:'WRAZ'},
      {parent:'FOX_LOCAL',state:'NC',city:'Wilmington',callsign:'WSFX'},
      {parent:'FOX_LOCAL',state:'ND',city:'Fargo',callsign:'KVRR'},
      {parent:'FOX_LOCAL',state:'ND',city:'Minot',callsign:'KFYR'},
      {parent:'FOX_LOCAL',state:'NE',city:'Lincoln',callsign:'KFXL'},
      {parent:'FOX_LOCAL',state:'NE',city:'North Platte',callsign:'KIIT'},
      {parent:'FOX_LOCAL',state:'NE',city:'Omaha',callsign:'KPTM'},
      {parent:'FOX_LOCAL',state:'NM',city:'Albuquerque',callsign:'KRQE'},
      {parent:'FOX_LOCAL',state:'NV',city:'Las Vegas',callsign:'KVVU'},
      {parent:'FOX_LOCAL',state:'NV',city:'Reno',callsign:'KRXI'},
      {parent:'FOX_LOCAL',state:'NY',city:'Albany',callsign:'WXXA'},
      {parent:'FOX_LOCAL',state:'NY',city:'Binghamton',callsign:'WICZ'},
      {parent:'FOX_LOCAL',state:'NY',city:'Buffalo',callsign:'WUTV'},
      {parent:'FOX_LOCAL',state:'NY',city:'Elmira',callsign:'WYDC'},
      {parent:'FOX_LOCAL',state:'NY',city:'New York',callsign:'WNYW'},
      {parent:'FOX_LOCAL',state:'NY',city:'Rochester',callsign:'WUHF'},
      {parent:'FOX_LOCAL',state:'NY',city:'Syracuse',callsign:'WSYT'},
      {parent:'FOX_LOCAL',state:'NY',city:'Utica',callsign:'WFXV'},
      {parent:'FOX_LOCAL',state:'NY',city:'Watertown',callsign:'WNYF'},
      {parent:'FOX_LOCAL',state:'OH',city:'Cincinnati',callsign:'WXIX'},
      {parent:'FOX_LOCAL',state:'OH',city:'Cleveland',callsign:'WJW'},
      {parent:'FOX_LOCAL',state:'OH',city:'Columbus',callsign:'WTTE'},
      {parent:'FOX_LOCAL',state:'OH',city:'Dayton',callsign:'WRGT'},
      {parent:'FOX_LOCAL',state:'OH',city:'Lima',callsign:'WLIO'},
      {parent:'FOX_LOCAL',state:'OH',city:'Toledo',callsign:'WUPW'},
      {parent:'FOX_LOCAL',state:'OH',city:'Youngstown',callsign:'WYFX'},
      {parent:'FOX_LOCAL',state:'OK',city:'Oklahoma City',callsign:'KOKH'},
      {parent:'FOX_LOCAL',state:'OK',city:'Tulsa',callsign:'KOKI'},
      {parent:'FOX_LOCAL',state:'OR',city:'Bend',callsign:'KFXO'},
      {parent:'FOX_LOCAL',state:'OR',city:'Eugene',callsign:'KLSR'},
      {parent:'FOX_LOCAL',state:'OR',city:'Medford',callsign:'KMVU'},
      {parent:'FOX_LOCAL',state:'OR',city:'Portland',callsign:'KPTV'},
      {parent:'FOX_LOCAL',state:'PA',city:'Erie',callsign:'WFXP'},
      {parent:'FOX_LOCAL',state:'PA',city:'Harrisburg',callsign:'WPMT'},
      {parent:'FOX_LOCAL',state:'PA',city:'Johnstown',callsign:'WWCP'},
      {parent:'FOX_LOCAL',state:'PA',city:'Philadelphia',callsign:'WTXF'},
      {parent:'FOX_LOCAL',state:'PA',city:'Pittsburgh',callsign:'WPGH'},
      {parent:'FOX_LOCAL',state:'PA',city:'Wilkes Barre',callsign:'WOLF'},
      {parent:'FOX_LOCAL',state:'RI',city:'Providence',callsign:'WNAC'},
      {parent:'FOX_LOCAL',state:'SC',city:'Charleston',callsign:'WTAT'},
      {parent:'FOX_LOCAL',state:'SC',city:'Columbia',callsign:'WACH'},
      {parent:'FOX_LOCAL',state:'SC',city:'Greenville',callsign:'WHNS'},
      {parent:'FOX_LOCAL',state:'SC',city:'Myrtle Beach',callsign:'WFXB'},
      {parent:'FOX_LOCAL',state:'SD',city:'Rapid City',callsign:'KEVN'},
      {parent:'FOX_LOCAL',state:'SD',city:'Sioux Falls',callsign:'KDLT'},
      {parent:'FOX_LOCAL',state:'TN',city:'Chattanooga',callsign:'WTVC'},
      {parent:'FOX_LOCAL',state:'TN',city:'Knoxville',callsign:'WTNZ'},
      {parent:'FOX_LOCAL',state:'TN',city:'Memphis',callsign:'WHBQ'},
      {parent:'FOX_LOCAL',state:'TN',city:'Nashville',callsign:'WZTV'},
      {parent:'FOX_LOCAL',state:'TN',city:'Tri Cities',callsign:'WEMT'},
      {parent:'FOX_LOCAL',state:'TX',city:'Abilene',callsign:'KXVA'},
      {parent:'FOX_LOCAL',state:'TX',city:'Amarillo',callsign:'KCIT'},
      {parent:'FOX_LOCAL',state:'TX',city:'Austin',callsign:'KTBC'},
      {parent:'FOX_LOCAL',state:'TX',city:'Beaumont',callsign:'KBTV'},
      {parent:'FOX_LOCAL',state:'TX',city:'Corpus Christi',callsign:'KSCC'},
      {parent:'FOX_LOCAL',state:'TX',city:'Dallas',callsign:'KDFW'},
      {parent:'FOX_LOCAL',state:'TX',city:'El Paso',callsign:'KFOX'},
      {parent:'FOX_LOCAL',state:'TX',city:'Harlingen',callsign:'KFXV'},
      {parent:'FOX_LOCAL',state:'TX',city:'Houston',callsign:'KRIV'},
      {parent:'FOX_LOCAL',state:'TX',city:'Laredo',callsign:'KXOF'},
      {parent:'FOX_LOCAL',state:'TX',city:'Lubbock',callsign:'KJTV'},
      {parent:'FOX_LOCAL',state:'TX',city:'Odessa',callsign:'KPEJ'},
      {parent:'FOX_LOCAL',state:'TX',city:'San Angelo',callsign:'KIDY'},
      {parent:'FOX_LOCAL',state:'TX',city:'San Antonio',callsign:'KABB'},
      {parent:'FOX_LOCAL',state:'TX',city:'Sherman',callsign:'KXII'},
      {parent:'FOX_LOCAL',state:'TX',city:'Tyler',callsign:'KFXK'},
      {parent:'FOX_LOCAL',state:'TX',city:'Waco',callsign:'KWKT'},
      {parent:'FOX_LOCAL',state:'TX',city:'Wichita Falls',callsign:'KJTL'},
      {parent:'FOX_LOCAL',state:'UT',city:'Salt Lake City',callsign:'KSTU'},
      {parent:'FOX_LOCAL',state:'VA',city:'Charlottesville',callsign:'WCAV'},
      {parent:'FOX_LOCAL',state:'VA',city:'Harrisonburg',callsign:'WSVF'},
      {parent:'FOX_LOCAL',state:'VA',city:'Norfolk',callsign:'WVBT'},
      {parent:'FOX_LOCAL',state:'VA',city:'Richmond',callsign:'WRLH'},
      {parent:'FOX_LOCAL',state:'VA',city:'Roanoke',callsign:'WFXR'},
      {parent:'FOX_LOCAL',state:'VT',city:'Burlington',callsign:'WFFF'},
      {parent:'FOX_LOCAL',state:'WA',city:'Seattle',callsign:'KCPQ'},
      {parent:'FOX_LOCAL',state:'WA',city:'Spokane',callsign:'KAYU'},
      {parent:'FOX_LOCAL',state:'WA',city:'Yakima',callsign:'KFFX'},
      {parent:'FOX_LOCAL',state:'WI',city:'Green Bay',callsign:'WLUK'},
      {parent:'FOX_LOCAL',state:'WI',city:'La Crosse',callsign:'WLAX'},
      {parent:'FOX_LOCAL',state:'WI',city:'Madison',callsign:'WMSN'},
      {parent:'FOX_LOCAL',state:'WI',city:'Milwaukee',callsign:'WITI'},
      {parent:'FOX_LOCAL',state:'WI',city:'Wausau',callsign:'WZAW'},
      {parent:'FOX_LOCAL',state:'WV',city:'Charleston',callsign:'WVAH'},
      {parent:'FOX_LOCAL',state:'WV',city:'Clarksburg',callsign:'WVFX'},
      {parent:'FOX_LOCAL',state:'WV',city:'Wheeling',callsign:'WTOV'},
      {parent:'FOX_LOCAL',state:'WY',city:'Cheyenne',callsign:'KLWY'}
    ];

    function affiliatePattern(callsign){
      return new RegExp(`\\b${String(callsign||"").replace(/[.*+?^${}()|[\\]\\]/g,"\\$&")}(?:-TV|-DT)?\\b`,"i");
    }
    const LOCAL_AFFILIATE_PARENT_RULES = NATIONAL_LOCAL_AFFILIATES.map(row=>({...row,market:row.city,pattern:affiliatePattern(row.callsign)}));

    function normalizeMarketCompare(value){
      return String(normalizeMarketName(value)||"").toLowerCase().replace(/\bst\.?\b/g,"saint").replace(/ft\.?/g,"fort").replace(/[^a-z0-9]+/g," " ).trim();
    }
    function affiliateCityMatchesMarket(city,market){
      const c=normalizeMarketCompare(city),m=normalizeMarketCompare(market);
      if(!c||!m)return false;
      if(c===m||m.includes(c)||c.includes(m))return true;
      const cWords=c.split(/\s+/).filter(w=>w.length>2),mWords=new Set(m.split(/\s+/));
      return cWords.length>0&&cWords.every(w=>mWords.has(w));
    }
    function classifyLocalAffiliate(names){
      const joined=names.join(" | "),hit=LOCAL_AFFILIATE_PARENT_RULES.find(rule=>rule.pattern.test(joined));
      return hit?.parent||"";
    }
    function getLocalAffiliateMarket(names){
      const joined=names.join(" | "),hit=LOCAL_AFFILIATE_PARENT_RULES.find(rule=>rule.pattern.test(joined));
      return hit?.market||"";
    }
    function getLocalAffiliateCallsign(names){
      const joined=names.join(" | "),hit=LOCAL_AFFILIATE_PARENT_RULES.find(rule=>rule.pattern.test(joined));
      return hit?.callsign||"";
    }
    // Release 3.2: nationwide ZIP-first TV-market estimate with persistent local caching.
    // Nielsen defines 210 U.S. DMA regions, but the exact ZIP/boundary dataset is
    // licensed. Gridiron Guide therefore uses public market-center coordinates as an
    // approximation for auto-detection and labels the result accordingly. A user
    // can always override the estimate by saving a ZIP.
    const US_TV_MARKET_GIST_API="https://api.github.com/gists/9ee4abc14dd5590434fe273f59cdf07f";
    const US_TV_MARKET_CENTERS_URL="https://gist.githubusercontent.com/perrydc/9ee4abc14dd5590434fe273f59cdf07f/raw/a9a61694e1612455e4c2c96c7039378757fed21e/dma.json";
    const US_ZIP_COORDS_URL="https://cdn.jsdelivr.net/npm/zipcodes-us@1.1.3/data/US.txt";
    const US_TV_MARKET_CACHE_KEY="gridironGuide.tvMarketCenters.v2";
    const ZIP_MARKET_CACHE_KEY="gridironGuide.zipMarketCache.v1";
    const ZIP_COORD_CACHE_KEY="gridironGuide.zipCoordCache.v1";
    // Release 3.7: compact embedded metro ZIP-prefix centroids. These are a fast
    // offline hint, not an official ZIP→DMA table. Exact cached ZIPs win; unknown
    // prefixes still fall back to the full public ZIP centroid source.
    const EMBEDDED_ZIP_PREFIX_HINTS=Object.freeze({
      "100":[40.7128,-74.0060,"New York","NY"],"101":[40.7128,-74.0060,"New York","NY"],"102":[40.7128,-74.0060,"New York","NY"],
      "191":[39.9526,-75.1652,"Philadelphia","PA"],"200":[38.9072,-77.0369,"Washington","DC"],"201":[38.9072,-77.0369,"Washington","DC"],
      "212":[39.2904,-76.6122,"Baltimore","MD"],"303":[33.7490,-84.3880,"Atlanta","GA"],"331":[25.7617,-80.1918,"Miami","FL"],
      "336":[27.9506,-82.4572,"Tampa-St. Petersburg","FL"],"372":[36.1627,-86.7816,"Nashville","TN"],"282":[35.2271,-80.8431,"Charlotte","NC"],
      "322":[30.3322,-81.6557,"Jacksonville","FL"],"452":[39.1031,-84.5120,"Cincinnati","OH"],"441":[41.4993,-81.6944,"Cleveland","OH"],
      "462":[39.7684,-86.1581,"Indianapolis","IN"],"482":[42.3314,-83.0458,"Detroit","MI"],"606":[41.8781,-87.6298,"Chicago","IL"],
      "532":[43.0389,-87.9065,"Milwaukee","WI"],"551":[44.9537,-93.0900,"Minneapolis-St. Paul","MN"],"554":[44.9778,-93.2650,"Minneapolis-St. Paul","MN"],
      "641":[39.0997,-94.5786,"Kansas City","MO"],"661":[39.1142,-94.6275,"Kansas City","KS"],"752":[32.7767,-96.7970,"Dallas-Fort Worth","TX"],
      "761":[32.7555,-97.3308,"Dallas-Fort Worth","TX"],"770":[29.7604,-95.3698,"Houston","TX"],"802":[39.7392,-104.9903,"Denver","CO"],
      "850":[33.4484,-112.0740,"Phoenix","AZ"],"891":[36.1699,-115.1398,"Las Vegas","NV"],"900":[34.0522,-118.2437,"Los Angeles","CA"],
      "901":[34.0522,-118.2437,"Los Angeles","CA"],"902":[34.0522,-118.2437,"Los Angeles","CA"],"904":[34.0195,-118.4912,"Los Angeles","CA"],
      "921":[32.7157,-117.1611,"San Diego","CA"],"920":[32.7157,-117.1611,"San Diego","CA"],"941":[37.7749,-122.4194,"San Francisco","CA"],
      "940":[37.7749,-122.4194,"San Francisco","CA"],"981":[47.6062,-122.3321,"Seattle-Tacoma","WA"],"980":[47.6062,-122.3321,"Seattle-Tacoma","WA"],
      "021":[42.3601,-71.0589,"Boston","MA"],"022":[42.3601,-71.0589,"Boston","MA"],"142":[42.8864,-78.8784,"Buffalo","NY"],
      "152":[40.4406,-79.9959,"Pittsburgh","PA"],"701":[29.9511,-90.0715,"New Orleans","LA"],"543":[44.5133,-88.0133,"Green Bay","WI"]
    });
    const MARKET_NAME_ALIASES=Object.freeze({
      "Dallas-Ft. Worth":"Dallas-Fort Worth",
      "San Francisco-Oak-San Jose":"San Francisco",
      "Washington, DC (Hagrstwn)":"Washington",
      "Boston (Manchester)":"Boston",
      "Tampa-St. Pete (Sarasota)":"Tampa-St. Petersburg",
      "Phoenix (Prescott)":"Phoenix",
      "Miami-Ft. Lauderdale":"Miami",
      "Cleveland-Akron (Canton)":"Cleveland",
      "Green Bay-Appleton":"Green Bay"
    });
    const NFL_HOME_MARKETS = Object.freeze([
      {market:"Phoenix",lat:33.4484,lon:-112.0740,teams:["ARI"]},
      {market:"Atlanta",lat:33.7490,lon:-84.3880,teams:["ATL"]},
      {market:"Baltimore",lat:39.2904,lon:-76.6122,teams:["BAL"]},
      {market:"Buffalo",lat:42.8864,lon:-78.8784,teams:["BUF"]},
      {market:"Charlotte",lat:35.2271,lon:-80.8431,teams:["CAR"]},
      {market:"Chicago",lat:41.8781,lon:-87.6298,teams:["CHI"]},
      {market:"Cincinnati",lat:39.1031,lon:-84.5120,teams:["CIN"]},
      {market:"Cleveland",lat:41.4993,lon:-81.6944,teams:["CLE"]},
      {market:"Dallas-Fort Worth",lat:32.7767,lon:-96.7970,teams:["DAL"]},
      {market:"Denver",lat:39.7392,lon:-104.9903,teams:["DEN"]},
      {market:"Detroit",lat:42.3314,lon:-83.0458,teams:["DET"]},
      {market:"Green Bay",lat:44.5133,lon:-88.0133,teams:["GB"]},
      {market:"Houston",lat:29.7604,lon:-95.3698,teams:["HOU"]},
      {market:"Indianapolis",lat:39.7684,lon:-86.1581,teams:["IND"]},
      {market:"Jacksonville",lat:30.3322,lon:-81.6557,teams:["JAX"]},
      {market:"Kansas City",lat:39.0997,lon:-94.5786,teams:["KC"]},
      {market:"Las Vegas",lat:36.1699,lon:-115.1398,teams:["LV"]},
      {market:"Los Angeles",lat:34.0522,lon:-118.2437,teams:["LAC","LAR"]},
      {market:"Miami",lat:25.7617,lon:-80.1918,teams:["MIA"]},
      {market:"Minneapolis-St. Paul",lat:44.9537,lon:-93.0900,teams:["MIN"]},
      {market:"Boston",lat:42.3601,lon:-71.0589,teams:["NE"]},
      {market:"New Orleans",lat:29.9511,lon:-90.0715,teams:["NO"]},
      {market:"New York",lat:40.7128,lon:-74.0060,teams:["NYG","NYJ"]},
      {market:"Philadelphia",lat:39.9526,lon:-75.1652,teams:["PHI"]},
      {market:"Pittsburgh",lat:40.4406,lon:-79.9959,teams:["PIT"]},
      {market:"San Francisco",lat:37.7749,lon:-122.4194,teams:["SF"]},
      {market:"Seattle-Tacoma",lat:47.6062,lon:-122.3321,teams:["SEA"]},
      {market:"Tampa-St. Petersburg",lat:27.9506,lon:-82.4572,teams:["TB"]},
      {market:"Nashville",lat:36.1627,lon:-86.7816,teams:["TEN"]},
      {market:"Washington",lat:38.9072,lon:-77.0369,teams:["WSH"]}
    ]);

    function haversineMiles(aLat,aLon,bLat,bLon){
      const r=3958.8,toRad=x=>x*Math.PI/180;
      const dLat=toRad(bLat-aLat),dLon=toRad(bLon-aLon);
      const q=Math.sin(dLat/2)**2+Math.cos(toRad(aLat))*Math.cos(toRad(bLat))*Math.sin(dLon/2)**2;
      return 2*r*Math.asin(Math.sqrt(q));
    }
    function normalizeMarketName(name){return MARKET_NAME_ALIASES[String(name||"").trim()]||String(name||"").trim();}
    // Match weekly coverage market labels to ZIP-resolved DMA names.
    // Example: "San Diego, CA" in JSON versus "San Diego" from ZIP lookup.
    function marketsEquivalent(a,b){
      const normalize=value=>normalizeMarketName(String(value||""))
        .normalize("NFKD").replace(/[\u0300-\u036f]/g,"")
        .toLowerCase().replace(/\([^)]*\)/g," ")
        .replace(/,\s*(?:[a-z]{2}|california|new york|washington|texas)\s*$/,"")
        .replace(/[^a-z0-9]+/g," ").trim();
      const left=normalize(a),right=normalize(b);
      return !!left&&!!right&&(left===right||left.startsWith(right+" ")||right.startsWith(left+" "));
    }
    function validMarketCenters(rows){
      return Array.isArray(rows)&&rows.length>=180&&rows.every(r=>r&&typeof r.dma==="string"&&Number.isFinite(Number(r.lat))&&Number.isFinite(Number(r.lon)));
    }
    async function loadNationalMarketCenters(){
      try{
        const cached=JSON.parse(localStorage.getItem(US_TV_MARKET_CACHE_KEY)||"null");
        if(validMarketCenters(cached))return cached;
      }catch{}
      let rows=null;
      try{
        const response=await fetch(US_TV_MARKET_GIST_API,{cache:"force-cache",headers:{Accept:"application/vnd.github+json"}});
        if(response.ok){
          const payload=await response.json();
          rows=JSON.parse(payload?.files?.["dma.json"]?.content||"null");
        }
      }catch{}
      if(!validMarketCenters(rows)){
        const response=await fetch(US_TV_MARKET_CENTERS_URL,{cache:"force-cache"});
        if(!response.ok)throw new Error(`market data ${response.status}`);
        rows=await response.json();
      }
      if(!validMarketCenters(rows))throw new Error("market data invalid");
      try{localStorage.setItem(US_TV_MARKET_CACHE_KEY,JSON.stringify(rows));}catch{}
      return rows;
    }

    function readJsonCache(key){try{return JSON.parse(localStorage.getItem(key)||"{}")}catch{return {}}}
    function writeJsonCache(key,value){try{localStorage.setItem(key,JSON.stringify(value))}catch{}}

    async function lookupZipCoordinates(zip){
      const z=String(zip||"").trim();
      if(!/^\d{5}$/.test(z))return null;
      const cache=readJsonCache(ZIP_COORD_CACHE_KEY);
      if(cache[z]&&Number.isFinite(cache[z].lat)&&Number.isFinite(cache[z].lon))return cache[z];
      const hint=EMBEDDED_ZIP_PREFIX_HINTS[z.slice(0,3)];
      if(hint){
        const compact={zip:z,city:hint[2],state:hint[3],lat:hint[0],lon:hint[1],source:"embedded ZIP prefix"};
        cache[z]=compact;writeJsonCache(ZIP_COORD_CACHE_KEY,cache);return compact;
      }
      const response=await fetch(US_ZIP_COORDS_URL,{cache:"force-cache"});
      if(!response.ok)throw new Error(`ZIP data ${response.status}`);
      const text=await response.text();
      let hit=null;
      for(const line of text.split(/\r?\n/)){
        if(!line)continue;
        const cols=line.split("\t");
        if(cols[1]!==z)continue;
        const lat=Number(cols[9]),lon=Number(cols[10]);
        if(Number.isFinite(lat)&&Number.isFinite(lon)){hit={zip:z,city:cols[2]||"",state:cols[4]||"",lat,lon};break;}
      }
      if(hit){cache[z]=hit;writeJsonCache(ZIP_COORD_CACHE_KEY,cache);}
      return hit;
    }
    async function resolveMarketFromZip(zip){
      const z=String(zip||"").trim();
      if(!/^\d{5}$/.test(z))return null;
      const marketCache=readJsonCache(ZIP_MARKET_CACHE_KEY);
      if(marketCache[z]?.market)return marketCache[z];
      const coord=await lookupZipCoordinates(z);
      if(!coord)return null;
      const hit=nearestMarketFromRows(coord.lat,coord.lon,await loadNationalMarketCenters());
      if(!hit)return null;
      const resolved={zip:z,city:coord.city,state:coord.state,market:hit.market,miles:Math.round(hit.miles*10)/10,confidence:hit.confidence||"",source:"ZIP estimate"};
      marketCache[z]=resolved;writeJsonCache(ZIP_MARKET_CACHE_KEY,marketCache);
      return resolved;
    }
    function nearestMarketFromRows(lat,lon,rows){
      let best=null,second=null;
      rows.forEach(r=>{
        const miles=haversineMiles(lat,lon,Number(r.lat),Number(r.lon));
        const hit={market:normalizeMarketName(r.dma),rawMarket:r.dma,lat:Number(r.lat),lon:Number(r.lon),miles};
        if(!best||miles<best.miles){second=best;best=hit;}else if(!second||miles<second.miles)second=hit;
      });
      if(!best)return null;
      const separation=second?second.miles-best.miles:999;
      return {...best,secondMiles:second?.miles??null,confidence:separation>=25?"high":separation>=10?"medium":"low"};
    }
    async function estimateUsTvMarket(lat,lon){
      try{return nearestMarketFromRows(lat,lon,await loadNationalMarketCenters());}
      catch{
        // Offline/fetch fallback keeps the prior conservative NFL-home-market
        // behavior only when the user is actually nearby. It must never turn a
        // distant city into the nearest NFL market.
        const fallback=nearestMarketFromRows(lat,lon,NFL_HOME_MARKETS.map(m=>({dma:m.market,lat:m.lat,lon:m.lon})));
        return fallback&&fallback.miles<=70?{...fallback,confidence:"fallback"}:null;
      }
    }
    function marketTeams(market){return NFL_HOME_MARKETS.find(m=>m.market===market)?.teams||[];}
    function gameMatchesMarketTeam(game,market){
      const teams=marketTeams(market);
      return teams.includes(String(game.awayAbbr||"").toUpperCase())||teams.includes(String(game.homeAbbr||"").toUpperCase());
    }

    const STREAMING_RIGHTS_SCHEMA=1;
    const STREAMING_RIGHTS_CACHE_KEY=ggLeagueCacheKey(GG_ACTIVE_LEAGUE.id,"gridironGuide.streamingRights.v1");
    const STREAMING_RIGHTS_2026={
      prime:[
        ["2026-08-27","NE","CLE"],["2026-09-17","DET","BUF"],["2026-09-24","ATL","GB"],["2026-10-01","PIT","CLE"],["2026-10-08","TB","DAL"],["2026-10-15","SEA","DEN"],["2026-10-22","NE","CHI"],["2026-10-29","CAR","GB"],["2026-11-05","JAX","BAL"],["2026-11-12","WSH","NYG"],["2026-11-19","IND","HOU"],["2026-11-27","DEN","PIT"],["2026-12-03","KC","LAR"],["2026-12-10","MIN","NE"],["2026-12-17","SF","LAC"],["2026-12-24","HOU","PHI"],["2026-12-31","BAL","CIN"]
      ],
      netflix:[
        ["2026-09-10","LAR","SF"],["2026-11-25","GB","LAR"],
        ["2026-12-25","GB","CHI"],["2026-12-25","BUF","DEN"]
        // Netflix also owns one Week 18 game; matchup is TBD and is intentionally
        // not assigned until ESPN/NFL publish the selected game.
      ],
      peacock:[
        ["2026-09-09","NE","SEA"],["2026-09-13","DAL","NYG"],["2026-09-20","IND","KC"],["2026-09-27","LAR","DEN"],["2026-10-04","DET","CAR"],["2026-10-11","BAL","ATL"],["2026-10-18","DAL","GB"],["2026-10-25","KC","SEA"],["2026-11-01","PHI","WSH"],["2026-11-08","TB","CHI"],["2026-11-15","PIT","CIN"],["2026-11-22","MIN","SF"],["2026-11-26","KC","BUF"],["2026-11-29","NE","LAC"],["2026-12-06","HOU","PIT"],["2026-12-13","BUF","GB"],["2026-12-20","DET","MIN"],["2026-12-27","JAX","DAL"],["2027-01-03","PHI","SF"]
      ]
    };
    function rightsKey(date,away,home){return `${date}|${String(away).toUpperCase()}|${String(home).toUpperCase()}`;}
    function currentRightsSeason(){return Number(getSeasonYear?.()||new Date().getFullYear());}
    function buildSeasonalStreamingRights(season){
      const out={season,schema:STREAMING_RIGHTS_SCHEMA,generatedAt:Date.now(),games:{}};
      const add=(date,a,h,p,source,confidence="VERIFIED")=>{
        const k=rightsKey(date,a,h);out.games[k]||={};out.games[k][p]={value:true,source,confidence};
      };
      if(season===2026)Object.entries(STREAMING_RIGHTS_2026).forEach(([p,rows])=>rows.forEach(r=>add(...r,p,`2026 ${p} first-party schedule`)));
      allGames.forEach(g=>{
        const names=getBroadcastNames(g).join(" | "),date=localGameDate(g),cls=classifyBroadcastNetwork(g);
        if(/\bprime(?: video)?\b/i.test(names))add(date,g.awayAbbr,g.homeAbbr,"prime","ESPN explicit Prime");
        if(/\bnetflix\b/i.test(names))add(date,g.awayAbbr,g.homeAbbr,"netflix","ESPN explicit Netflix");
        if(/\bpeacock\b/i.test(names))add(date,g.awayAbbr,g.homeAbbr,"peacock","ESPN explicit Peacock");
        if(/\bparamount\s*\+?\b/i.test(names))add(date,g.awayAbbr,g.homeAbbr,"paramount","ESPN explicit Paramount+");
        if(["FOX_NATIONAL","FOX_REGIONAL"].includes(cls))add(date,g.awayAbbr,g.homeAbbr,"fox",cls==="FOX_REGIONAL"?"ESPN regional FOX":"ESPN explicit national FOX","STRONG");
      });
      return out;
    }
    function ensureSeasonalStreamingRights({force=false}={}){
      const season=currentRightsSeason();
      try{
        if(!force){
          const c=JSON.parse(localStorage.getItem(STREAMING_RIGHTS_CACHE_KEY)||"null");
          if(c?.season===season&&c?.schema===STREAMING_RIGHTS_SCHEMA){
            providerValidation={savedAt:c.generatedAt||Date.now(),games:c.games||{}};
            return;
          }
        }
      }catch(_){}
      const b=buildSeasonalStreamingRights(season);
      providerValidation={savedAt:b.generatedAt,games:b.games};
      try{(window.ggSportsCache||{write:(k,v)=>localStorage.setItem(k,v)}).write(STREAMING_RIGHTS_CACHE_KEY,JSON.stringify(b));}catch(_){}
    }
    let providerValidation={savedAt:0,games:{}};

    function providerValidationKey(game){
      return `${localGameDate(game)}|${String(game.awayAbbr||"").toUpperCase()}|${String(game.homeAbbr||"").toUpperCase()}`;
    }

    function providerValidationAllows(game,key){return providerValidation.games?.[providerValidationKey(game)]?.[key]?.value===true;}

    let allGames = [];
    let sortMode = localStorage.getItem("gridironGuide.sortMode") || "kickoff";
    const SAVED_GAMES_SUBVIEW=localStorage.getItem("gridironGuide.gamesSubview.v1");
    const scopeKey="gridironGuide.nflScope.v1";
    let nflScope=(localStorage.getItem(scopeKey)||SAVED_GAMES_SUBVIEW)==="local"?"local":"all";
    function saveScope(scope){
      if(scope!=="all"&&scope!=="local")return;
      nflScope=scope;
      localStorage.setItem(scopeKey,scope);
    }
    if(SAVED_GAMES_SUBVIEW==="local"&&!localStorage.getItem(scopeKey))saveScope("local");
    let gamesSubview=["all","live","local","favorites"].includes(SAVED_GAMES_SUBVIEW)?SAVED_GAMES_SUBVIEW:"all";
    if(sortMode==="live")sortMode="kickoff";
    if(window.ggSelectedLeague==="nfl"&&!window.ggToday&&ggInitialFilter){
      sortMode=ggInitialFilter==="results"?"final":"kickoff";
      gamesSubview=ggInitialFilter==="results"?"all":ggInitialFilter;
      if(sortMode==="final")resultsSubview="games";
    }
    if(gamesSubview==="all"||gamesSubview==="local")gamesSubview=nflScope;
    let selectedScheduleWeek = null;
    let scheduleWeeks = [];
    migrateAppData();
    let enabledProviders = readEnabledProviders();
    let preferredProvider = localStorage.getItem(PREFERRED_PROVIDER_KEY) || "auto";
let directvZip=localStorage.getItem(DIRECTV_ZIP_KEY)||"";
    let directvMarket=localStorage.getItem(DIRECTV_MARKET_KEY)||"";
    let directvMarketSource=localStorage.getItem(DIRECTV_MARKET_SOURCE_KEY)||"";
    let directvNflPackageEnabled=localStorage.getItem(DIRECTV_NFL_PACKAGE_KEY)==="true";
    let sundayTicketEnabled=localStorage.getItem(SUNDAY_TICKET_KEY)==="true";
    let showRadioBroadcasts=localStorage.getItem("gridironGuide.showRadioBroadcasts.v1")!=="false";
    let favoriteTeams=readFavoriteTeams();
    let followedGameIds=readFollowedGameIds();
    let lastNativeFollowSyncFingerprint="";
    let lastNativeWidgetSyncFingerprint="";
    let pendingNativeWidgetGameId="";
    let weeklyCoverageData=readWeeklyCoverageCache();
    const scheduleEl = document.querySelector("#schedule");
    const weekTimelineEl = document.querySelector("#weekTimeline");
    const weekPrevBtnEl = document.querySelector("#weekPrevBtn");
    const weekNextBtnEl = document.querySelector("#weekNextBtn");
    const toastEl = document.querySelector("#toast");
    const settingsOverlayEl = document.querySelector("#settingsOverlay");
    const settingsBtnEl = document.querySelector("#settingsBtn");
    const settingsCloseBtnEl = document.querySelector("#settingsCloseBtn");

    function detectDevice(){
      const ua = navigator.userAgent || navigator.vendor || window.opera || "";
      const platform = navigator.platform || "";
      const isIPadOS = platform === "MacIntel" && navigator.maxTouchPoints > 1;
      const isIOS = /iPad|iPhone|iPod/.test(ua) || isIPadOS;
      const isAndroid = /Android/i.test(ua);
      const isStandalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
      const isSafari = /^((?!chrome|android).)*safari/i.test(ua);
      return { isIOS, isAndroid, isSafari, isStandalone, isMobile: isIOS || isAndroid };
    }

    function updatePlatformUi(){
      if(DEVICE.isIOS){
        document.body.classList.add("ios");
      } else if(DEVICE.isAndroid){
        document.body.classList.add("android");
      }
    }
    

    function showToast(message){
      toastEl.textContent = message;
      toastEl.classList.add("show");
      clearTimeout(showToast.timer);
      showToast.timer = setTimeout(() => toastEl.classList.remove("show"), 2600);
    }

    function getSeasonYear(){
      const now = new Date();
      const year = now.getFullYear();
      return now.getMonth() <= 1 ? year - 1 : year;
    }

    // Builds a broad list of ESPN URLs for the current NFL season.
    // First URL asks ESPN for the whole season. If that result is sparse,
    // fetchEspnSchedule() fans out by season type and week below.
    // Pulls ESPN data and normalizes it into this app's simple game model.
    // Starts with the season-level request, then falls back to week-by-week
    // requests if not enough playable games are returned.
    function readSeasonScheduleCache(){
      try{
        const saved=JSON.parse(localStorage.getItem(SEASON_CACHE_KEY)||"null");
        if(!saved?.games?.length)return null;
        return {
          games:saved.games,
          savedAt:Number(saved.savedAt||0),
          fresh:saved.crossYear===true && Date.now()-Number(saved.savedAt||0)<SEASON_CACHE_TTL_MS
        };
      }catch(_){return null}
    }

    function writeSeasonScheduleCache(games,savedAt=Date.now()){
      try{
        (window.ggSportsCache||{write:(k,v)=>localStorage.setItem(k,v)}).write(SEASON_CACHE_KEY,JSON.stringify({
          crossYear:true,
          savedAt,
          games
        }));
      }catch(_){}
    }

    // Bundled regular-season safety net. This is intentionally used only when
    // there is no device cache and ESPN cannot return a season schedule.
    // Row shape: [event id, kickoff UTC (blank when officially TBD), week,
    // away abbreviation, home abbreviation, primary network].
    const EMBEDDED_2026_SCHEDULE=[["401872656","2026-09-10T00:20:00Z",1,"NE","SEA","NBC"],["401872657","2026-09-11T00:35:00Z",1,"SF","LAR","Netflix"],["401872658","2026-09-13T17:00:00Z",1,"ATL","PIT","FOX"],["401872659","2026-09-13T17:00:00Z",1,"BAL","IND","CBS"],["401872660","2026-09-13T17:00:00Z",1,"BUF","HOU","CBS"],["401872661","2026-09-13T17:00:00Z",1,"CHI","CAR","FOX"],["401872922","2026-09-13T17:00:00Z",1,"CLE","JAX","CBS"],["401872923","2026-09-13T17:00:00Z",1,"NO","DET","FOX"],["401872924","2026-09-13T17:00:00Z",1,"NYJ","TEN","CBS"],["401872925","2026-09-13T17:00:00Z",1,"TB","CIN","FOX"],["401872926","2026-09-13T20:25:00Z",1,"ARI","LAC","CBS"],["401872927","2026-09-13T20:25:00Z",1,"GB","MIN","CBS"],["401872928","2026-09-13T20:25:00Z",1,"MIA","LV","FOX"],["401872929","2026-09-13T20:25:00Z",1,"WSH","PHI","FOX"],["401872930","2026-09-14T00:20:00Z",1,"DAL","NYG","NBC"],["401872931","2026-09-15T00:15:00Z",1,"DEN","KC","ESPN/ABC"],["401872932","2026-09-18T00:15:00Z",2,"DET","BUF","Prime Video"],["401872933","2026-09-20T17:00:00Z",2,"CAR","ATL","FOX"],["401872934","2026-09-20T17:00:00Z",2,"CIN","HOU","CBS"],["401872935","2026-09-20T17:00:00Z",2,"CLE","TB","CBS"],["401872936","2026-09-20T17:00:00Z",2,"GB","NYJ","FOX"],["401872937","2026-09-20T17:00:00Z",2,"MIN","CHI","FOX"],["401872938","2026-09-20T17:00:00Z",2,"NO","BAL","CBS"],["401872939","2026-09-20T17:00:00Z",2,"PHI","TEN","FOX"],["401872946","2026-09-20T17:00:00Z",2,"PIT","NE","CBS"],["401872940","2026-09-20T20:05:00Z",2,"JAX","DEN","CBS"],["401872941","2026-09-20T20:05:00Z",2,"LV","LAC","CBS"],["401872942","2026-09-20T20:25:00Z",2,"MIA","SF","FOX"],["401872943","2026-09-20T20:25:00Z",2,"SEA","ARI","FOX"],["401872944","2026-09-20T20:25:00Z",2,"WSH","DAL","FOX"],["401872945","2026-09-21T00:20:00Z",2,"IND","KC","NBC"],["401872947","2026-09-22T00:15:00Z",2,"NYG","LAR","ESPN/ABC"],["401872948","2026-09-25T00:15:00Z",3,"ATL","GB","Prime Video"],["401872949","2026-09-27T17:00:00Z",3,"CAR","CLE","FOX"],["401872950","2026-09-27T17:00:00Z",3,"CIN","PIT","CBS"],["401872951","2026-09-27T17:00:00Z",3,"HOU","IND","CBS"],["401872952","2026-09-27T17:00:00Z",3,"KC","MIA","CBS"],["401872953","2026-09-27T17:00:00Z",3,"LAC","BUF","FOX"],["401872954","2026-09-27T17:00:00Z",3,"NYJ","DET","FOX"],["401872955","2026-09-27T17:00:00Z",3,"SEA","WSH","FOX"],["401872956","2026-09-27T17:00:00Z",3,"TEN","NYG","CBS"],["401872957","2026-09-27T17:00:00Z",3,"NE","JAX","CBS"],["401872958","2026-09-27T20:05:00Z",3,"ARI","SF","FOX"],["401872959","2026-09-27T20:05:00Z",3,"MIN","TB","FOX"],["401872960","2026-09-27T20:25:00Z",3,"BAL","DAL","CBS"],["401872961","2026-09-27T20:25:00Z",3,"LV","NO","CBS"],["401872962","2026-09-28T00:20:00Z",3,"LAR","DEN","NBC"],["401872963","2026-09-29T00:15:00Z",3,"PHI","CHI","ESPN/ABC"],["401872964","2026-10-02T00:15:00Z",4,"PIT","CLE","Prime Video"],["401872965","2026-10-04T13:30:00Z",4,"IND","WSH","NFL Net"],["401872966","2026-10-04T17:00:00Z",4,"ARI","NYG","CBS"],["401872967","2026-10-04T17:00:00Z",4,"DAL","HOU","FOX"],["401872968","2026-10-04T17:00:00Z",4,"GB","TB","FOX"],["401872969","2026-10-04T17:00:00Z",4,"JAX","CIN","CBS"],["401872970","2026-10-04T17:00:00Z",4,"LAR","PHI","FOX"],["401872971","2026-10-04T17:00:00Z",4,"NE","BUF","CBS"],["401872972","2026-10-04T17:00:00Z",4,"NYJ","CHI","FOX"],["401872973","2026-10-04T17:00:00Z",4,"TEN","BAL","CBS"],["401872974","2026-10-04T20:05:00Z",4,"MIA","MIN","FOX"],["401872975","2026-10-04T20:25:00Z",4,"DEN","SF","CBS"],["401872976","2026-10-04T20:25:00Z",4,"KC","LV","CBS"],["401872977","2026-10-04T20:25:00Z",4,"LAC","SEA","CBS"],["401872978","2026-10-05T00:20:00Z",4,"DET","CAR","NBC"],["401872979","2026-10-06T00:15:00Z",4,"ATL","NO","ESPN"],["401872980","2026-10-09T00:15:00Z",5,"TB","DAL","Prime Video"],["401872981","2026-10-11T13:30:00Z",5,"PHI","JAX","NFL Net"],["401872982","2026-10-11T17:00:00Z",5,"CIN","MIA","FOX"],["401872983","2026-10-11T17:00:00Z",5,"CLE","NYJ","CBS"],["401872984","2026-10-11T17:00:00Z",5,"HOU","TEN","CBS"],["401872985","2026-10-11T17:00:00Z",5,"IND","PIT","CBS"],["401872986","2026-10-11T17:00:00Z",5,"LV","NE","CBS"],["401872987","2026-10-11T17:00:00Z",5,"MIN","NO","FOX"],["401872988","2026-10-11T17:00:00Z",5,"NYG","WSH","FOX"],["401872989","2026-10-11T20:05:00Z",5,"DEN","LAC","CBS"],["401872990","2026-10-11T20:25:00Z",5,"CHI","GB","FOX"],["401872991","2026-10-11T20:25:00Z",5,"DET","ARI","FOX"],["401872992","2026-10-11T20:25:00Z",5,"SF","SEA","FOX"],["401872993","2026-10-12T00:20:00Z",5,"BAL","ATL","NBC"],["401872994","2026-10-13T00:15:00Z",5,"BUF","LAR","ESPN/ABC"],["401872995","2026-10-16T00:15:00Z",6,"SEA","DEN","Prime Video"],["401872996","2026-10-18T13:30:00Z",6,"HOU","JAX","NFL Net"],["401872997","2026-10-18T17:00:00Z",6,"BAL","CLE","FOX"],["401872998","2026-10-18T17:00:00Z",6,"CAR","PHI","CBS"],["401872999","2026-10-18T17:00:00Z",6,"CHI","ATL","FOX"],["401873000","2026-10-18T17:00:00Z",6,"NO","NYG","FOX"],["401873001","2026-10-18T17:00:00Z",6,"NYJ","NE","CBS"],["401873002","2026-10-18T17:00:00Z",6,"PIT","TB","CBS"],["401873003","2026-10-18T17:00:00Z",6,"TEN","IND","FOX"],["401873004","2026-10-18T20:05:00Z",6,"ARI","LAR","FOX"],["401873005","2026-10-18T20:25:00Z",6,"BUF","LV","CBS"],["401873006","2026-10-18T20:25:00Z",6,"LAC","KC","CBS"],["401873007","2026-10-19T00:20:00Z",6,"DAL","GB","NBC"],["401873008","2026-10-20T00:15:00Z",6,"WSH","SF","ESPN/ABC"],["401873010","2026-10-23T00:15:00Z",7,"NE","CHI","Prime Video"],["401873011","2026-10-25T13:30:00Z",7,"PIT","NO","NFL Net"],["401873012","2026-10-25T17:00:00Z",7,"CIN","BAL","CBS"],["401873013","2026-10-25T17:00:00Z",7,"CLE","TEN","CBS"],["401873014","2026-10-25T17:00:00Z",7,"IND","MIN","CBS"],["401873015","2026-10-25T17:00:00Z",7,"MIA","NYJ","CBS"],["401873016","2026-10-25T17:00:00Z",7,"NYG","HOU","FOX"],["401873017","2026-10-25T17:00:00Z",7,"SF","ATL","FOX"],["401873018","2026-10-25T17:00:00Z",7,"TB","CAR","FOX"],["401873019","2026-10-25T20:05:00Z",7,"DEN","ARI","CBS"],["401873020","2026-10-25T20:25:00Z",7,"GB","DET","FOX"],["401873021","2026-10-25T20:25:00Z",7,"LAR","LV","FOX"],["401873022","2026-10-26T00:20:00Z",7,"KC","SEA","NBC"],["401873009","2026-10-27T00:15:00Z",7,"DAL","PHI","ESPN/ABC"],["401873023","2026-10-30T00:15:00Z",8,"CAR","GB","Prime Video"],["401873024","2026-11-01T18:00:00Z",8,"ARI","DAL","FOX"],["401873025","2026-11-01T18:00:00Z",8,"ATL","TB","FOX"],["401873026","2026-11-01T18:00:00Z",8,"BAL","BUF","CBS"],["401873027","2026-11-01T18:00:00Z",8,"CLE","PIT","CBS"],["401873028","2026-11-01T18:00:00Z",8,"IND","JAX","CBS"],["401873029","2026-11-01T18:00:00Z",8,"LV","NYJ","FOX"],["401873030","2026-11-01T18:00:00Z",8,"MIN","DET","FOX"],["401873031","2026-11-01T18:00:00Z",8,"TEN","CIN","CBS"],["401873032","2026-11-01T21:05:00Z",8,"LAC","LAR","FOX"],["401873033","2026-11-01T21:25:00Z",8,"KC","DEN","CBS"],["401873034","2026-11-01T21:25:00Z",8,"NE","MIA","CBS"],["401873035","2026-11-02T01:20:00Z",8,"PHI","WSH","NBC"],["401873036","2026-11-03T01:15:00Z",8,"CHI","SEA","ESPN"],["401873037","2026-11-06T01:15:00Z",9,"JAX","BAL","Prime Video"],["401873038","2026-11-08T14:30:00Z",9,"CIN","ATL","NFL Net"],["401873039","2026-11-08T18:00:00Z",9,"CLE","NO","CBS"],["401873040","2026-11-08T18:00:00Z",9,"DAL","IND","FOX"],["401873041","2026-11-08T18:00:00Z",9,"DEN","CAR","CBS"],["401873042","2026-11-08T18:00:00Z",9,"DET","MIA","FOX"],["401873043","2026-11-08T18:00:00Z",9,"LAR","WSH","FOX"],["401873044","2026-11-08T18:00:00Z",9,"NYG","PHI","FOX"],["401873045","2026-11-08T18:00:00Z",9,"NYJ","KC","CBS"],["401873046","2026-11-08T21:05:00Z",9,"HOU","LAC","CBS"],["401873047","2026-11-08T21:05:00Z",9,"LV","SF","CBS"],["401873048","2026-11-08T21:25:00Z",9,"ARI","SEA","FOX"],["401873049","2026-11-08T21:25:00Z",9,"GB","NE","FOX"],["401873050","2026-11-09T01:20:00Z",9,"TB","CHI","NBC"],["401873051","2026-11-10T01:15:00Z",9,"BUF","MIN","ESPN/ABC"],["401873052","2026-11-13T01:15:00Z",10,"WSH","NYG","Prime Video"],["401873053","2026-11-15T14:30:00Z",10,"NE","DET","FOX"],["401873054","2026-11-15T18:00:00Z",10,"BUF","NYJ","CBS"],["401873055","2026-11-15T18:00:00Z",10,"CAR","NO","FOX"],["401873056","2026-11-15T18:00:00Z",10,"HOU","CLE","FOX"],["401873057","2026-11-15T18:00:00Z",10,"JAX","TEN","FOX"],["401873058","2026-11-15T18:00:00Z",10,"KC","ATL","CBS"],["401873059","2026-11-15T18:00:00Z",10,"MIA","IND","CBS"],["401873060","2026-11-15T18:00:00Z",10,"MIN","GB","FOX"],["401873061","2026-11-15T21:05:00Z",10,"LAR","ARI","CBS"],["401873062","2026-11-15T21:05:00Z",10,"SEA","LV","CBS"],["401873063","2026-11-15T21:25:00Z",10,"SF","DAL","FOX"],["401873064","2026-11-16T01:20:00Z",10,"PIT","CIN","NBC"],["401873065","2026-11-17T01:15:00Z",10,"LAC","BAL","ESPN"],["401873066","2026-11-20T01:15:00Z",11,"IND","HOU","Prime Video"],["401873067","2026-11-22T18:00:00Z",11,"ARI","KC","CBS"],["401873068","2026-11-22T18:00:00Z",11,"BAL","CAR","FOX"],["401873069","2026-11-22T18:00:00Z",11,"JAX","NYG","CBS"],["401873070","2026-11-22T18:00:00Z",11,"MIA","BUF","FOX"],["401873071","2026-11-22T18:00:00Z",11,"NO","CHI","FOX"],["401873072","2026-11-22T18:00:00Z",11,"TB","DET","CBS"],["401873073","2026-11-22T18:00:00Z",11,"TEN","DAL","FOX"],["401873074","2026-11-22T21:05:00Z",11,"NYJ","LAC","FOX"],["401873075","2026-11-22T21:25:00Z",11,"LV","DEN","CBS"],["401873076","2026-11-22T21:25:00Z",11,"PIT","PHI","CBS"],["401873077","2026-11-23T01:20:00Z",11,"MIN","SF","NBC"],["401873078","2026-11-24T01:15:00Z",11,"CIN","WSH","ESPN"],["401873079","2026-11-26T01:00:00Z",12,"GB","LAR","Netflix"],["401873081","2026-11-26T18:00:00Z",12,"CHI","DET","CBS"],["401873080","2026-11-26T21:30:00Z",12,"PHI","DAL","FOX"],["401873082","2026-11-27T01:20:00Z",12,"KC","BUF","NBC"],["401873083","2026-11-27T20:00:00Z",12,"DEN","PIT","Prime Video"],["401873084","2026-11-29T18:00:00Z",12,"ATL","MIN","FOX"],["401873085","2026-11-29T18:00:00Z",12,"BAL","HOU","CBS"],["401873086","2026-11-29T18:00:00Z",12,"LV","CLE","FOX"],["401873087","2026-11-29T18:00:00Z",12,"NO","CIN","CBS"],["401873088","2026-11-29T18:00:00Z",12,"NYG","IND","FOX"],["401873089","2026-11-29T18:00:00Z",12,"NYJ","MIA","CBS"],["401873090","2026-11-29T21:05:00Z",12,"TEN","JAX","CBS"],["401873091","2026-11-29T21:25:00Z",12,"SEA","SF","FOX"],["401873092","2026-11-29T21:25:00Z",12,"WSH","ARI","FOX"],["401873093","2026-11-30T01:20:00Z",12,"NE","LAC","NBC"],["401873094","2026-12-01T01:15:00Z",12,"CAR","TB","ESPN"],["401873096","2026-12-04T01:15:00Z",13,"KC","LAR","Prime Video"],["401873095","2026-12-06T18:00:00Z",13,"SF","NYG","FOX"],["401873097","2026-12-06T18:00:00Z",13,"CIN","CLE","CBS"],["401873098","2026-12-06T18:00:00Z",13,"DET","ATL","CBS"],["401873099","2026-12-06T18:00:00Z",13,"GB","NO","FOX"],["401873100","2026-12-06T18:00:00Z",13,"JAX","CHI","FOX"],["401873101","2026-12-06T18:00:00Z",13,"LAC","TB","CBS"],["401873102","2026-12-06T18:00:00Z",13,"WSH","TEN","CBS"],["401873103","2026-12-06T21:05:00Z",13,"MIA","DEN","FOX"],["401873104","2026-12-06T21:05:00Z",13,"PHI","ARI","FOX"],["401873105","2026-12-06T21:25:00Z",13,"BUF","NE","CBS"],["401873106","2026-12-06T21:25:00Z",13,"CAR","MIN","CBS"],["401873107","2026-12-07T01:20:00Z",13,"HOU","PIT","NBC"],["401873108","2026-12-08T01:15:00Z",13,"DAL","SEA","ESPN/ABC"],["401873109","2026-12-11T01:15:00Z",14,"MIN","NE","Prime Video"],["401873110","2026-12-13T18:00:00Z",14,"ATL","CLE","CBS"],["401873111","2026-12-13T18:00:00Z",14,"CHI","MIA","CBS"],["401873112","2026-12-13T18:00:00Z",14,"DEN","NYJ","CBS"],["401873113","2026-12-13T18:00:00Z",14,"HOU","WSH","CBS"],["401873114","2026-12-13T18:00:00Z",14,"IND","PHI","FOX"],["401873115","2026-12-13T18:00:00Z",14,"NO","CAR","CBS"],["401873116","2026-12-13T18:00:00Z",14,"TB","BAL","FOX"],["401873117","2026-12-13T18:00:00Z",14,"TEN","DET","FOX"],["401873118","2026-12-13T21:05:00Z",14,"LAC","LV","CBS"],["401873119","2026-12-13T21:25:00Z",14,"KC","CIN","FOX"],["401873120","2026-12-13T21:25:00Z",14,"LAR","SF","FOX"],["401873121","2026-12-13T21:25:00Z",14,"NYG","SEA","FOX"],["401873122","2026-12-14T01:20:00Z",14,"BUF","GB","NBC"],["401873123","2026-12-15T01:15:00Z",14,"PIT","JAX","ESPN"],["401873124","2026-12-18T01:15:00Z",15,"SF","LAC","Prime Video"],["401873125","2026-12-19T22:00:00Z",15,"SEA","PHI","FOX"],["401873126","2026-12-20T01:20:00Z",15,"CHI","BUF","CBS"],["401873127","2026-12-20T18:00:00Z",15,"ATL","WSH","FOX"],["401873128","2026-12-20T18:00:00Z",15,"BAL","PIT","CBS"],["401873129","2026-12-20T18:00:00Z",15,"CIN","CAR","FOX"],["401873130","2026-12-20T18:00:00Z",15,"CLE","NYG","CBS"],["401873131","2026-12-20T18:00:00Z",15,"IND","TEN","CBS"],["401873132","2026-12-20T18:00:00Z",15,"JAX","HOU","CBS"],["401873133","2026-12-20T18:00:00Z",15,"MIA","GB","FOX"],["401873134","2026-12-20T18:00:00Z",15,"NO","TB","FOX"],["401873135","2026-12-20T21:05:00Z",15,"NYJ","ARI","FOX"],["401873136","2026-12-20T21:25:00Z",15,"DAL","LAR","CBS"],["401873137","2026-12-20T21:25:00Z",15,"DEN","LV","CBS"],["401873138","2026-12-21T01:20:00Z",15,"DET","MIN","NBC"],["401873139","2026-12-22T01:15:00Z",15,"NE","KC","ESPN/ABC"],["401873140","2026-12-25T01:15:00Z",16,"HOU","PHI","Prime Video"],["401873141","2026-12-25T18:00:00Z",16,"GB","CHI","Netflix"],["401873142","2026-12-25T21:30:00Z",16,"BUF","DEN","Netflix"],["401873143","2026-12-26T01:15:00Z",16,"LAR","SEA","FOX"],["401873144","",16,"CAR","PIT",""],["401873145","",16,"CIN","IND",""],["401873146","",16,"TB","ATL",""],["401873147","",16,"WSH","MIN",""],["401873148","2026-12-27T18:00:00Z",16,"ARI","NO","FOX"],["401873149","2026-12-27T18:00:00Z",16,"CLE","BAL","CBS"],["401873150","2026-12-27T18:00:00Z",16,"LAC","MIA","FOX"],["401873151","2026-12-27T18:00:00Z",16,"NE","NYJ","CBS"],["401873152","2026-12-27T21:05:00Z",16,"TEN","LV","FOX"],["401873153","2026-12-27T21:25:00Z",16,"SF","KC","CBS"],["401873154","2026-12-28T01:20:00Z",16,"JAX","DAL","NBC"],["401873155","2026-12-29T01:15:00Z",16,"NYG","DET","ESPN"],["401873156","2027-01-01T01:15:00Z",17,"BAL","CIN","Prime Video"],["401873157","2027-01-04T01:20:00Z",17,"DEN","NE","NBC"],["401873158","2027-01-03T01:00:00Z",17,"KC","LAC","Peacock"],["401873159","2027-01-03T18:00:00Z",17,"LAR","TB","FOX"],["401873160","2027-01-02T21:30:00Z",17,"WSH","JAX","NBC"],["401873161","2027-01-03T18:00:00Z",17,"BUF","MIA","CBS"],["401873162","2027-01-03T18:00:00Z",17,"IND","CLE","FOX"],["401873163","2027-01-03T18:00:00Z",17,"MIN","NYJ","CBS"],["401873164","2027-01-03T18:00:00Z",17,"NO","ATL","FOX"],["401873165","2027-01-03T18:00:00Z",17,"NYG","DAL","FOX"],["401873166","2027-01-03T18:00:00Z",17,"PIT","TEN","CBS"],["401873167","2027-01-03T18:00:00Z",17,"SEA","CAR","CBS"],["401873168","2027-01-03T21:05:00Z",17,"LV","ARI","CBS"],["401873169","2027-01-03T21:25:00Z",17,"DET","CHI","FOX"],["401873170","2027-01-03T21:25:00Z",17,"PHI","SF","FOX"],["401873171","2027-01-05T01:15:00Z",17,"HOU","GB","ESPN"],["401873172","",18,"ATL","CAR",""],["401873173","",18,"CHI","MIN",""],["401873174","",18,"CLE","CIN",""],["401873175","",18,"DAL","WSH",""],["401873176","",18,"DET","GB",""],["401873177","",18,"JAX","IND",""],["401873178","",18,"LV","KC",""],["401873179","",18,"LAC","DEN",""],["401873180","",18,"MIA","NE",""],["401873181","",18,"NYJ","BUF",""],["401873182","",18,"PHI","NYG",""],["401873183","",18,"PIT","BAL",""],["401873184","",18,"SF","ARI",""],["401873185","",18,"SEA","LAR",""],["401873186","",18,"TB","NO",""],["401873187","",18,"TEN","HOU",""]];
    const FALLBACK_TEAM_NAMES={
      ARI:"Arizona Cardinals",ATL:"Atlanta Falcons",BAL:"Baltimore Ravens",BUF:"Buffalo Bills",
      CAR:"Carolina Panthers",CHI:"Chicago Bears",CIN:"Cincinnati Bengals",CLE:"Cleveland Browns",
      DAL:"Dallas Cowboys",DEN:"Denver Broncos",DET:"Detroit Lions",GB:"Green Bay Packers",
      HOU:"Houston Texans",IND:"Indianapolis Colts",JAX:"Jacksonville Jaguars",KC:"Kansas City Chiefs",
      LV:"Las Vegas Raiders",LAC:"Los Angeles Chargers",LAR:"Los Angeles Rams",MIA:"Miami Dolphins",
      MIN:"Minnesota Vikings",NE:"New England Patriots",NO:"New Orleans Saints",NYG:"New York Giants",
      NYJ:"New York Jets",PHI:"Philadelphia Eagles",PIT:"Pittsburgh Steelers",SF:"San Francisco 49ers",
      SEA:"Seattle Seahawks",TB:"Tampa Bay Buccaneers",TEN:"Tennessee Titans",WSH:"Washington Commanders"
    };
    const FALLBACK_WEEK_DATES={
      16:"2026-12-27T17:00:00Z",
      17:"2027-01-03T18:00:00Z",
      18:"2027-01-10T18:00:00Z"
    };

    function fallbackLogo(abbr){
      return `https://a.espncdn.com/i/teamlogos/nfl/500/scoreboard/${String(abbr).toLowerCase()}.png`;
    }

    function buildEmbeddedScheduleFallback(){
      return EMBEDDED_2026_SCHEDULE.map(([id,kickoff,week,awayAbbr,homeAbbr,network])=>{
        const kickoffTbd=!kickoff;
        const dateTime=kickoff||FALLBACK_WEEK_DATES[week];
        const broadcast=network||"TBD";
        return {
          id,dateTime,
          homeTeam:FALLBACK_TEAM_NAMES[homeAbbr]||homeAbbr,
          awayTeam:FALLBACK_TEAM_NAMES[awayAbbr]||awayAbbr,
          homeAbbr,awayAbbr,
          homeLogo:fallbackLogo(homeAbbr),
          awayLogo:fallbackLogo(awayAbbr),
          homeScore:"",awayScore:"",homeRecord:"",awayRecord:"",
          network:broadcast,
          broadcasts:network?[{name:network,shortName:network,market:"National",type:"TV"}]:[],
          sourceLinks:[],
          status:"scheduled",statusDetail:kickoffTbd?"DATE / TIME TBD":"",
          period:"",clock:"",possessionAbbr:"",
          homeTimeouts:null,awayTimeouts:null,venue:"",
          seasonYear:2026,seasonType:2,weekNumber:week,
          fallbackSchedule:true,kickoffTbd
        };
      }).sort((a,b)=>new Date(a.dateTime)-new Date(b.dateTime));
    }

    function mergeDynamicGameState(base,update){
      // A flex can replace a previously confirmed kickoff and network.
      const resolvedKickoff=!!update.dateTime && !/\b(?:TBD|TBA)\b/i.test(String(update.statusDetail||""));
      return {
        ...base,
        dateTime:resolvedKickoff?update.dateTime:base.dateTime,
        kickoffTbd:!!update.kickoffTbd,
        homeScore:update.homeScore,
        awayScore:update.awayScore,
        status:update.status,
        statusDetail:update.statusDetail,
        period:update.period,
        clock:update.clock,
        possessionAbbr:update.possessionAbbr,
        homeTimeouts:update.homeTimeouts,
        awayTimeouts:update.awayTimeouts,
        homeRecord:update.homeRecord||base.homeRecord,
        awayRecord:update.awayRecord||base.awayRecord,
        broadcasts:update.broadcasts?.length?update.broadcasts:base.broadcasts,
        network:update.network&&update.network!=="TBD"?update.network:base.network
      };
    }

    function dynamicGameFingerprint(game){
      return JSON.stringify([
        String(game.homeScore ?? ""),
        String(game.awayScore ?? ""),
        String(game.status ?? ""),
        String(game.statusDetail ?? ""),
        String(game.period ?? ""),
        String(game.clock ?? ""),
        String(game.possessionAbbr ?? ""),
        String(game.homeTimeouts ?? ""),
        String(game.awayTimeouts ?? ""),
        String(game.homeRecord ?? ""),
        String(game.awayRecord ?? ""),
        game.dateTime, game.kickoffTbd, String(game.network ?? ""),
        game.broadcasts || []
      ]);
    }

    function scoreNumber(value){
      if(value === undefined || value === null || value === "")return 0;
      const parsed=Number(value);
      return Number.isFinite(parsed)?parsed:0;
    }

    function mergeWeekState(updates){
      if(!Array.isArray(updates)||!updates.length)return [];
      const byId=new Map(updates.map(g=>[String(g.id),g]));
      const changes=[];
      allGames=allGames.map(game=>{
        // Final games are immutable for our purposes; do not repeatedly rewrite them.
        if(isFinalGame(game))return game;
        const update=byId.get(String(game.id));
        if(!update)return game;
        const merged=mergeDynamicGameState(game,update);
        if(dynamicGameFingerprint(game)===dynamicGameFingerprint(merged))return game;
        const awayScored=scoreNumber(merged.awayScore)>scoreNumber(game.awayScore);
        const homeScored=scoreNumber(merged.homeScore)>scoreNumber(game.homeScore);
        changes.push({
          id:String(game.id),
          before:game,
          after:merged,
          awayScored,
          homeScored,
          scoreChanged:awayScored||homeScored,
          statusChanged:cleanStatus(game.status)!==cleanStatus(merged.status),
          providerChanged:String(game.network||"")!==String(merged.network||"") ||
            JSON.stringify(game.broadcasts||[])!==JSON.stringify(merged.broadcasts||[])
        });
        return merged;
      });
      return changes;
    }

    function getCurrentWeekDescriptor(){
      buildScheduleWeeks();
      const current=findCurrentScheduleWeek();
      return current?{type:current.type,week:current.week,key:current.key}:null;
    }

    async function fetchCurrentWeekState(){
      const current=getCurrentWeekDescriptor();
      if(!current)return [];

      // Once every game in the current week is final there is no score state left
      // worth polling.
      const currentGames=allGames.filter(g=>scheduleWeekKey(g)===current.key);
      if(currentGames.length && currentGames.every(isFinalGame))return [];

      const url=`${ESPN_BASE}?limit=100&dates=${getSeasonYear()}&seasontype=${current.type}&week=${getSeasonYear()===2026 && current.type===3 && current.week===5 ? 4 : current.week}`;
      try{
        const raw=await fetchJson(url);
        const updates=normalizeEspn(raw,new Set());
        // Ignore already-final games before merge to minimize processing.
        return updates.filter(update=>{
          const existing=allGames.find(g=>String(g.id)===String(update.id));
          return !existing || !isFinalGame(existing);
        });
      }catch(_){
        return [];
      }
    }

    // Thin fetch wrapper. cache:"no-store" helps avoid stale scores/status,
    // especially while games are live.
    async function fetchJson(url){
      if(url.startsWith(ESPN_BASE+"?"))return ggScoreboardRequest(url);
      const res = await fetch(url, { cache:"no-store" });
      if(!res.ok) throw new Error(`${res.status} ${url}`);
      return await res.json();
    }

    // Preserve any game/event URLs ESPN supplies. Most scoreboard responses expose
    // a game-summary URL; some feeds may also expose watch/live destinations.
    // Provider launching prefers these exact event URLs before using generic pages.
    // Converts ESPN's nested event structure into the flat fields used by
    // renderGameCard(). Also de-dupes games across season and week requests.
    function readWeeklyCoverageCache(){
      try{const payload=JSON.parse(localStorage.getItem(WEEKLY_COVERAGE_CACHE_KEY)||"null");return payload&&typeof payload==="object"?payload:null;}catch(err){return null;}
    }
    function weeklyCoverageFingerprint(payload){
      if(!payload||typeof payload!=="object")return "";
      const {savedAt,...content}=payload;
      return JSON.stringify(content);
    }
    function saveWeeklyCoverageCache(payload){try{(window.ggSportsCache||{write:(k,v)=>localStorage.setItem(k,v)}).write(WEEKLY_COVERAGE_CACHE_KEY,JSON.stringify(payload));}catch(err){} weeklyCoverageData=payload;}
    async function refreshWeeklyCoverageData(force=false){
      const cached=readWeeklyCoverageCache(),savedAt=Number(cached?.savedAt||0);
      if(!force&&cached&&Date.now()-savedAt<WEEKLY_COVERAGE_CACHE_TTL_MS){weeklyCoverageData=cached;return cached;}
      try{
        const res=await fetch(`${WEEKLY_COVERAGE_FEED_URL}?refresh=${Date.now()}`,{cache:"no-store"}); if(!res.ok)throw new Error(`coverage ${res.status}`);
        const body=await res.json(); if(body?.season!==2026||!Object.values(body.weeks||{}).some(w=>Object.keys(w?.markets||{}).length))throw new Error("invalid coverage payload");
        const payload={...body,savedAt:Date.now()}; saveWeeklyCoverageCache(payload); return payload;
      }catch(err){weeklyCoverageData=cached||null;return weeklyCoverageData;}
    }
    function gameCoverageKey(game){return `${String(game.awayAbbr||"").toUpperCase()}@${String(game.homeAbbr||"").toUpperCase()}`;}
    function gameCoverageSlot(game){
      const d=new Date(game.dateTime);if(Number.isNaN(d.getTime()))return "";
      const n=classifyBroadcastNetwork(game),parent=n==="CBS"?"CBS":n.startsWith("FOX")?"FOX":"";if(!parent)return "";
      return `${parent}:${d.getUTCHours()<19?"EARLY":"LATE"}`;
    }
    function coverageForMarket(weekKey){
      const weeks=weeklyCoverageData?.weeks;
      if(!weeks||!directvMarket||!weekKey)return null;
      const markets=(weeks[weekKey]||weeks[weekKey.split(":").pop()])?.markets;
      if(!markets)return null;
      const key=Object.hasOwn(markets,directvMarket)?directvMarket:
        Object.keys(markets).find(k=>marketsEquivalent(k,directvMarket));
      return key?markets[key]:null;
    }
    function localEmptyContent(){
      if(!directvMarket)return '<section class="empty"><h2>Choose your TV market</h2><p>Enter a ZIP code or use your location in Settings to see local broadcasts.</p></section>';
      if(!coverageForMarket(selectedScheduleWeek))return '<section class="empty"><h2>Local coverage unavailable</h2><p>There are no confirmed broadcast assignments for '+escapeHtml(directvMarket)+' for this week. Check All for the full schedule.</p></section>';
      return '<section class="empty"><h2>No local games remaining</h2><p>Check Results for completed matchups.</p></section>';
    }
    function getWeeklyCoverageAssignment(game){
      // Optional, display-only enrichment. Broken or incomplete coverage data must
      // fail OPEN: game cards, providers and the schedule never depend on it.
      try{
        const data=weeklyCoverageData;if(!data?.weeks||!directvMarket)return null;
        const slots=coverageForMarket(scheduleWeekKey(game)),slot=gameCoverageSlot(game);
        if(!slots||!slot)return null;
        // Flexed kickoffs can move windows. Require the same network and
        // exact matchup before accepting the other window's assignment.
        const matchup=value=>String(value||"").toUpperCase().replace(/\s+/g,"").replace(/\bWAS\b/g,"WSH");
        const current=matchup(gameCoverageKey(game));
        const alternate=slot.split(":")[0]+(slot.endsWith(":EARLY")?":LATE":":EARLY");
        const other=slots[alternate];
        const a=matchup(other?.game||other?.matchup)===current?other:slots[slot];
        if(!a)return null;
        const assignedGame=matchup(a.game||a.matchup);
        return {source:String(a.source||data.source||"weekly coverage feed"),station:String(a.station||""),slot,assignedGame,match:assignedGame===current,conflict:!!assignedGame&&assignedGame!==current,updatedAt:String(data.updatedAt||"")};
      }catch(err){
        console.warn("Optional LOCAL coverage lookup failed; showing game without badge",err);
        return null;
      }
    }
    // Display-only: never infer a LOCAL badge from national rights, team markets,
    // or ESPN affiliates. A positive assignment in the weekly JSON is required.
    // Only confirmed national distribution or an explicit market-level JSON match
    // earns a broadcast badge. Unknown coverage remains unlabelled.
    function renderConfirmedLocalBadge(game){
      const assignment=getWeeklyCoverageAssignment(game);
      if(!assignment?.match)return "";
      const station=assignment.station?` · ${assignment.station}`:"";
      const tooltip=escapeHtml(`Confirmed local broadcast${station}`);
      return `<span class="badge local-confirmed" title="${tooltip}" aria-label="${tooltip}">⌂ LOCAL</span>`;
    }
    function updateLocalBadgesInPlace(){
      // Coverage updates may ONLY add/remove a badge. Never re-render the
      // schedule: that would discard cards, live state, scroll position and
      // other UI whenever the independent JSON feed finishes loading.
      if(!scheduleEl||!allGames.length)return;
      const gamesById=new Map(allGames.map(game=>[String(game.id),game]));
      scheduleEl.querySelectorAll(".game-card[data-game-id]").forEach(card=>{
        const game=gamesById.get(card.dataset.gameId);
        if(!game)return;
        let badge="";
        try{badge=card.classList.contains("results-final-card") ? "" : renderConfirmedLocalBadge(game);}catch(err){console.warn("LOCAL badge skipped",err);}
        let top=card.querySelector(":scope > .game-top");
        // Final result cards normally omit their empty top row, so construct a
        // badge-only row if a confirmed LOCAL assignment arrives later.
        if(!top&&badge){
          top=document.createElement("div");
          top.className="game-top";
          top.dataset.coverageOnly="true";
          top.innerHTML='<div class="time"></div><div class="badges"></div>';
          card.prepend(top);
        }
        if(!top)return;
        let badges=top.querySelector(".badges");
        if(!badges&&badge){badges=document.createElement("div");badges.className="badges";top.append(badges);}
        if(!badges)return;
        badges.querySelectorAll(".local-confirmed").forEach(node=>node.remove());
        if(badge)badges.insertAdjacentHTML("afterbegin",badge);
        if(!badge&&top.dataset.coverageOnly==="true")top.remove();
      });
    }
    function getLocalAvailabilityStatus(game){
      const n=classifyBroadcastNetwork(game),weekly=getWeeklyCoverageAssignment(game);
      if(weekly?.match)return {score:5,state:"CONFIRMED LOCAL",source:weekly.source,station:weekly.station,weekly};
      if(weekly?.conflict)return {score:0,state:"OUT OF MARKET",source:weekly.source,station:weekly.station,weekly};
      if(["NBC","ABC","ESPN","PRIME","NETFLIX","PEACOCK_EXCLUSIVE","NFL_NETWORK"].includes(n))return {score:4,state:"NATIONAL / STANDARD",source:"network rights",station:"",weekly:null};
      if(["CBS","FOX_LOCAL","FOX_REGIONAL","FOX_NATIONAL"].includes(n)){
        const broadcasts=getBroadcastNames(game),affiliateMarket=getLocalAffiliateMarket(broadcasts);
        if(affiliateMarket&&marketsEquivalent(affiliateMarket,directvMarket))return {score:5,state:"CONFIRMED LOCAL",source:"ESPN affiliate",station:getLocalAffiliateCallsign(broadcasts),weekly:null};
        if(affiliateMarket&&!marketsEquivalent(affiliateMarket,directvMarket))return {score:0,state:"OUT OF MARKET",source:"ESPN affiliate",station:getLocalAffiliateCallsign(broadcasts),weekly:null};
        if(directvMarket&&gameMatchesMarketTeam(game,directvMarket))return {score:3,state:"LOCAL EXPECTED",source:"market team",station:"",weekly:null};
        return {score:1,state:"REGIONAL UNVERIFIED",source:"weekly assignment unavailable",station:"",weekly:null};
      }
      return {score:2,state:"UNVERIFIED",source:"provider evidence",station:"",weekly:null};
    }

    function readFavoriteTeams(){
      try{
        const value=JSON.parse(localStorage.getItem(FAVORITE_TEAMS_KEY)||"[]");
        if(!Array.isArray(value))return [];
        return value
          .filter(item=>item&&item.league&&item.id)
          .map(item=>({league:String(item.league).toUpperCase(),id:String(item.id).toUpperCase(),name:String(item.name||item.id)}));
      }catch(_){ return []; }
    }
    function saveFavoriteTeams(){
      localStorage.setItem(FAVORITE_TEAMS_KEY,JSON.stringify(favoriteTeams));
    }
    function readFollowedGameIds(){
      try{
        const value=JSON.parse(localStorage.getItem(FOLLOWED_GAMES_KEY)||"[]");
        return new Set(Array.isArray(value)?value.map(String):[]);
      }catch(_){ return new Set(); }
    }
    function saveFollowedGameIds(){
      try{localStorage.setItem(FOLLOWED_GAMES_KEY,JSON.stringify([...followedGameIds]));}catch(_){}
    }
    function isGameFollowed(gameId){return followedGameIds.has(String(gameId));}
    function nativeFollowHandler(){return window.webkit?.messageHandlers?.followGame||null;}
    function followGamePayload(game,action){
      const kickoffEpochMs=new Date(game.dateTime||"").getTime();
      return {
        action,
        gameId:String(game.id),
        awayTeam:String(game.awayTeam||game.awayAbbr||"Away Team"),
        homeTeam:String(game.homeTeam||game.homeAbbr||"Home Team"),
        kickoff:String(game.dateTime||""),
        kickoffEpochMs:Number.isFinite(kickoffEpochMs)?kickoffEpochMs:null,
        network:String(game.network||"")
      };
    }
    function sendFollowGameToNative(game,action){
      const handler=nativeFollowHandler();
      if(!handler||!game)return false;
      handler.postMessage(followGamePayload(game,action));
      return true;
    }
    function updateFollowBadge(gameId){
      const id=String(gameId), followed=isGameFollowed(id);
      document.querySelectorAll("[data-follow-game-id]").forEach(button=>{
        if(button.dataset.followGameId!==id)return;
        button.classList.toggle("following",followed);
        button.setAttribute("aria-pressed",String(followed));
        button.setAttribute("aria-label",`${followed?"Following":"Follow"} ${button.dataset.matchup||"game"}`);
        button.innerHTML=bellIcon(followed);
      });
    }
    function toggleFollowGame(event,gameId){
      event?.preventDefault?.();
      event?.stopPropagation?.();
      const id=String(gameId), game=allGames.find(item=>String(item.id)===id);
      if(!game)return;
      if(isGameFollowed(id)){
        followedGameIds.delete(id);
        saveFollowedGameIds();
        updateFollowBadge(id);
        sendFollowGameToNative(game,"unfollow");
        showToast("Game unfollowed");
      }else{
        followedGameIds.add(id);
        saveFollowedGameIds();
        updateFollowBadge(id);
        const nativeSent=sendFollowGameToNative(game,"follow");
        showToast(nativeSent?"Following game…":"Game followed");
      }
      lastNativeFollowSyncFingerprint="";
      lastNativeWidgetSyncFingerprint="";
      syncWidgetDataWithNative();
    }
    function syncFollowedGamesWithNative(){
      if(!nativeFollowHandler())return;
      const followedGames=allGames.filter(game=>isGameFollowed(game.id));
      const fingerprint=followedGames
        .map(game=>`${game.id}|${game.dateTime}|${cleanStatus(game.status)}`)
        .sort()
        .join(";");
      if(fingerprint===lastNativeFollowSyncFingerprint)return;
      lastNativeFollowSyncFingerprint=fingerprint;
      followedGames.forEach(game=>sendFollowGameToNative(game,"sync"));
    }
    window.gridironGuideNativeFollowResult=function(result){
      if(!result||result.action!=="follow")return;
      if(result.scheduled){
        showToast("Following · kickoff alert set");
      }else if(result.reason==="permissionDenied"){
        showToast("Following · notifications disabled in Settings");
      }else if(result.reason==="invalidKickoff"){
        showToast("Game followed · kickoff time unavailable");
      }
    };
    function isFavoriteTeam(league,id){
      const l=String(league||"").toUpperCase(), team=String(id||"").toUpperCase();
      return favoriteTeams.some(item=>item.league===l&&item.id===team);
    }
    function isActiveFavoriteGame(game){
      return (isScheduledGame(game)||isLiveGame(game))&&isFavoriteGame(game);
    }
    function isFavoriteGame(game){
      return isFavoriteTeam("NFL",game?.awayAbbr)||isFavoriteTeam("NFL",game?.homeAbbr);
    }
    // Refresh each side in place so open panels and scroll position survive.
    document.addEventListener("DOMContentLoaded",()=>{
      window.ggFavoriteChanged?.(()=>{
        favoriteTeams=readFavoriteTeams();
        if(window.ggSelectedLeague!=="nfl"){window.ggRefreshLeague?.();return}
        if(!window.ggToday){
          if(gamesSubview==="favorites"&&sortMode==="kickoff")renderSchedule();
          else updatePreviewCounts(dashboardCounts());
        }
        const byId=new Map(allGames.map(game=>[String(game.id),game]));
        for(const card of scheduleEl.querySelectorAll(".game-card[data-game-id]")){
          const game=byId.get(card.dataset.gameId);
          if(!game)continue;
          for(const row of card.querySelectorAll("[data-team-side]")){
            row.querySelector(".team-helmet")?.classList.toggle("favorite-icon",
              isFavoriteTeam("NFL",game[row.dataset.teamSide+"Abbr"]));
          }
        }
        syncWidgetDataWithNative();
      });
    },{once:true});
    function nativeWidgetHandler(){return window.webkit?.messageHandlers?.syncWidgetData||null;}
    function isNationalWidgetGame(game){
      return ["NETFLIX","PRIME","PEACOCK_EXCLUSIVE","NFL_NETWORK","ESPN","NBC","ABC","FOX_NATIONAL"]
        .includes(classifyBroadcastNetwork(game));
    }
    function syncWidgetDataWithNative(){
      const handler=nativeWidgetHandler();
      if(!handler||!allGames.length)return false;
      const now=Date.now();
      const games=allGames
        .filter(game=>{
          const kickoffEpochMs=new Date(game.dateTime||"").getTime();
          return Number.isFinite(kickoffEpochMs)&&!isFinalGame(game)&&kickoffEpochMs+4*60*60*1000>now;
        })
        .map(game=>{
          const kickoffEpochMs=new Date(game.dateTime).getTime();
          return {
            id:String(game.id),
            kickoffEpochMs,
            awayAbbr:String(game.awayAbbr||"AWAY").toUpperCase(),
            homeAbbr:String(game.homeAbbr||"HOME").toUpperCase(),
            network:String(game.network||""),
            status:cleanStatus(game.status),
            isFollowed:isGameFollowed(game.id),
            isFavorite:isFavoriteGame(game),
            isNational:isNationalWidgetGame(game),
            isLocal:getWeeklyCoverageAssignment(game)?.match===true
          };
        })
        .sort((a,b)=>a.kickoffEpochMs-b.kickoffEpochMs);
      const fingerprint=JSON.stringify(games);
      if(fingerprint===lastNativeWidgetSyncFingerprint)return true;
      lastNativeWidgetSyncFingerprint=fingerprint;
      handler.postMessage({savedAtEpochMs:Date.now(),games});
      return true;
    }
    window.gridironGuideOpenGame=function(gameId){
      const id=String(gameId||"");
      if(!id)return true;
      const game=allGames.find(item=>String(item.id)===id);
      if(!game){
        pendingNativeWidgetGameId=id;
        return true;
      }
      pendingNativeWidgetGameId="";
      selectedScheduleWeek=scheduleWeekKey(game)||selectedScheduleWeek;
      sortMode=isFinalGame(game)?"final":"kickoff";
      if(isLiveGame(game)){gamesSubview="live";localStorage.setItem("gridironGuide.gamesSubview.v1",gamesSubview);}
      localStorage.setItem("gridironGuide.sortMode",sortMode);
      syncDashboardNavigation();
      renderSchedule();
      requestAnimationFrame(()=>{
        const card=findVisibleGameCard(id);
        if(!card)return;
        card.scrollIntoView({behavior:"smooth",block:"center"});
        card.classList.remove("widget-opened");
        void card.offsetWidth;
        card.classList.add("widget-opened");
        window.setTimeout(()=>card.classList.remove("widget-opened"),1250);
      });
      return true;
    };
    function renderFavoriteTeamSettings(){
      const select=document.querySelector("#favoriteTeamSelect");
      const list=document.querySelector("#favoriteTeamList");
      if(select){
        const selected=select.value;
        select.innerHTML=`<option value="">Choose an NFL team…</option>`+NFL_TEAMS
          .filter(team=>!isFavoriteTeam(team.league,team.id))
          .map(team=>`<option value="${escapeHtml(team.id)}">${escapeHtml(team.name)}</option>`).join("");
        if([...select.options].some(option=>option.value===selected))select.value=selected;
      }
      if(list){
        list.innerHTML=favoriteTeams.some(t=>t.league==="NFL")
          ? favoriteTeams.filter(t=>t.league==="NFL").map(team=>`<button class="favorite-team-chip" type="button" data-favorite-league="${escapeHtml(team.league)}" data-favorite-team="${escapeHtml(team.id)}" title="Remove ${escapeHtml(team.name)}">★ ${escapeHtml(team.name)} <span class="remove">×</span></button>`).join("")
          : `<span class="favorite-team-empty">No favorite teams yet.</span>`;
      }
    }
    function addFavoriteTeam(league,id){
      favoriteTeams=readFavoriteTeams();
      const team=NFL_TEAMS.find(item=>item.league===league&&item.id===id);
      if(!team||isFavoriteTeam(league,id))return;
      favoriteTeams=[...favoriteTeams,{league:team.league,id:team.id,name:team.name}];
      saveFavoriteTeams();renderFavoriteTeamSettings();renderSchedule();
    }
    function removeFavoriteTeam(league,id){
      favoriteTeams=readFavoriteTeams();
      favoriteTeams=favoriteTeams.filter(item=>!(item.league===league&&item.id===id));
      saveFavoriteTeams();renderFavoriteTeamSettings();renderSchedule();
    }

    // Card visibility is determined ONLY by selected week and Games/Live/Results
    // status filters. LOCAL coverage is strictly presentational, never a filter.
    function getDisplayGames(sourceGames = allGames){
      const now = new Date();
      const cutoff = new Date(now.getTime() - 4 * 60 * 60 * 1000);
      const currentPreseasonStart = new Date("2026-08-01T00:00:00");
      const base = sourceGames.filter(g =>
        (!selectedScheduleWeek || scheduleWeekKey(g) === selectedScheduleWeek) &&
        new Date(g.dateTime) >= currentPreseasonStart);
      let selected;
      if(sortMode==="kickoff"&&gamesSubview==="favorites"){
        selected=base.filter(isActiveFavoriteGame).sort(sortByDate);
      } else if(sortMode === "kickoff" && gamesSubview === "live"){
        selected = base.filter(isLiveGame).sort(sortByDate);
      } else if(sortMode === "kickoff" && gamesSubview === "local"){
        // Only an explicit, confirmed CBS/FOX market assignment can opt into
        // this user-selected view. Missing data never filters All Games.
        selected = base.filter(g=>(isScheduledGame(g)||isLiveGame(g))&&getWeeklyCoverageAssignment(g)?.match===true)
          .sort(sortByDate);
      } else if(sortMode === "scheduled"){
        selected = base.filter(g => isScheduledGame(g) && new Date(g.dateTime) >= cutoff).sort(sortByDate);
      } else if(sortMode === "final"){
        selected = base.filter(isFinalGame).sort((a,b) => new Date(b.dateTime) - new Date(a.dateTime));
      } else if(sortMode === "live"){
        // LIVE is a true filter: do not include scheduled or final games.
        selected = base.filter(isLiveGame).sort(sortByDate);
      } else {
        // GAMES is the active schedule, not a duplicate results view.
        // Show scheduled + live games only. Once the week is fully complete,
        // completed games remain exclusively under RESULTS.
        selected = base
          .filter(g => !isFinalGame(g))
          .sort(sortByDate);
      }
      return selected.slice(0, MAX_GAMES_TO_SHOW);
    }
    function sortByDate(a,b){ return new Date(a.dateTime) - new Date(b.dateTime); }
    function isLiveGame(game){ const s = cleanStatus(game.status); return s === "live"; }
    function isFinalGame(game){ return cleanStatus(game.status) === "final"; }
    function isScheduledGame(game){ return cleanStatus(game.status) === "scheduled"; }
    const dayGroupFormat=new Intl.DateTimeFormat([],{weekday:"long",month:"short",day:"numeric"});
    function groupByDay(games){
      return games.reduce((acc, game) => {
        const key = game.kickoffTbd
          ? "DATE / TIME TBD"
          : dayGroupFormat.format(new Date(game.dateTime));
        acc[key] ||= [];
        acc[key].push(game);
        return acc;
      }, {});
    }

    function remainingConfirmedLocalGames(){
      // The Local filter is offered only for this week, selected TV market,
      // and confirmed broadcasts still scheduled or in progress.
      if(!selectedScheduleWeek||!directvMarket||!weeklyCoverageData?.weeks)return [];
      return allGames.filter(g=>scheduleWeekKey(g)===selectedScheduleWeek &&
        (isScheduledGame(g)||isLiveGame(g)) && getWeeklyCoverageAssignment(g)?.match===true);
    }
    function syncGamesSubviewControls(counts){
      if(sortMode!=="kickoff")return;
      const viewSwitch=scheduleEl.querySelector(".games-view-switch");
      if(!viewSwitch)return;
      const existingLocal=viewSwitch.querySelector('[data-games-view="local"]');
      if(!existingLocal){
        const button=document.createElement("button");
        button.type="button";
        button.dataset.gamesView="local";
        button.innerHTML='Local <span class="games-count games-local-count"></span>';
        viewSwitch.append(button);
      }
      viewSwitch.classList.add("has-local");
      // Keep Local selected even when its last game completes. The dashboard
      // displays a dedicated empty state rather than unexpectedly opening Games.
      viewSwitch.dataset.selected=gamesSubview;
      const title=scheduleEl.querySelector(".games-view-title");
      if(title)title.textContent=" · Games";
      viewSwitch.querySelectorAll("[data-games-view]").forEach(button=>{
        const active=button.dataset.gamesView===gamesSubview;
        button.classList.toggle("active",active);
        button.setAttribute("aria-pressed",String(active));
      });
      for(const view of ["all","live","local"]){
        const count=counts[view];
        const countEl=viewSwitch.querySelector(`.games-${view}-count`);
        if(countEl){countEl.textContent=String(count);countEl.classList.toggle("is-zero",count===0);}
        const button=viewSwitch.querySelector(`[data-games-view="${view}"]`);
        if(button)button.setAttribute("aria-label",`${view[0].toUpperCase()+view.slice(1)} games: ${count}`);
      }
      viewSwitch.classList.toggle("has-live",counts.live>0);
    }

    // Division standings are derived exclusively from the season schedule already
    // used by game cards. No separate standings network request is made.
    const NFL_DIVISIONS={
      AFC:{East:["BUF","MIA","NE","NYJ"],North:["BAL","CIN","CLE","PIT"],South:["HOU","IND","JAX","TEN"],West:["DEN","KC","LAC","LV"]},
      NFC:{East:["DAL","NYG","PHI","WSH"],North:["CHI","DET","GB","MIN"],South:["ATL","CAR","NO","TB"],West:["ARI","LAR","SF","SEA"]}
    };
    function calculateDivisionStandings(){return ggNflDivisionStandings(allGames,NFL_TEAMS,NFL_DIVISIONS,getSeasonYear(),isFinalGame,hasScore);}
    function ggConferenceTitle(title){
      return '<button type="button" class="gg-picker" data-results-conference aria-haspopup="dialog">'+title+'</button>';
    }
    function ggChoose(anchor,label,choices,current,select){
      const menu=document.createElement("dialog");
      menu.className="gg-choices";
      menu.setAttribute("aria-label",label);
      for(const choice of choices){
        const item=document.createElement("button");
        item.type="button";
        item.textContent=choice;
        item.setAttribute("aria-pressed",String(current===choice));
        item.onclick=()=>{menu.close();select(choice)};
        menu.append(item);
      }
      menu.onclose=()=>menu.remove();
      menu.onclick=e=>{if(e.target===menu)menu.close()};
      const rect=anchor.getBoundingClientRect();
      document.body.append(menu);
      menu.showModal();
      menu.style.left=Math.max(8,Math.min(rect.left,innerWidth-menu.offsetWidth-8))+"px";
      menu.style.top=Math.max(8,Math.min(rect.bottom+4,innerHeight-menu.offsetHeight-8))+"px";
      menu.querySelector('[aria-pressed=true]').focus({preventScroll:true});
    }
    function renderDivisionStandings(){
      const host=scheduleEl.querySelector(":scope > .results-content");
      if(!host||sortMode!=="final"||resultsSubview!=="games"||resultsDivisionView!=="divisions")return;
      const {groups,completed,seasonGames}=calculateDivisionStandings();
      const playoffPill=ggPlayoffPills(getSeasonYear(),NFL_TEAMS,renderDivisionStandings);
      const fmt=a=>a.join("–");

      host.dataset.display="divisions";
      host.innerHTML=`${completed===0?'<p class="division-note">No completed regular-season games available.</p>':seasonGames<200?'<p class="division-note">Partial season data — standings may be incomplete.</p>':''}`+(resultsConferenceView==="ALL"?["AFC","NFC"]:[resultsConferenceView]).map(conf=>{
        const divisions=groups.filter(g=>g.conference===conf);
        return `<section class="division-conference"><div class="division-grid">${divisions.map((group,index)=>`<div class="division-card"><table class="division-table"><thead><tr><th scope="col" aria-label="${escapeHtml(group.name)} teams" class="division-card-title">${index===0?ggConferenceTitle(escapeHtml(group.name)):escapeHtml(group.name)}</th><th scope="col">W–L–T</th><th>DIV</th></tr></thead><tbody>${group.entries.map(e=>`<tr><td><span class="division-team-cell">${renderTeamHelmet(e.id,e.name,"away")}<span class="division-team-name">${escapeHtml(e.name)}${playoffPill(e.id)}</span></span></td><td>${fmt(e.overall)}</td><td class="division-record">${fmt(e.division)}</td></tr>`).join("")}</tbody></table></div>`).join("")}</div></section>`;
      }).join("") + `<details class="data-credits"><summary>Data credits</summary><small>Records are calculated from completed regular-season games. Playoff statuses are verified against <a href="https://www.nfl.com/standings/">NFL standings</a> and official NFL announcements.</small></details>`;
    }

    function ggNFLActive(){
      return !window.ggToday && window.ggSelectedLeague==="nfl";
    }
    function ggEnterNFL(filter){
      selectedScheduleWeek=null;
      sortMode=filter==="results"?"final":"kickoff";
      gamesSubview=filter==="all"?nflScope:filter==="results"?"all":filter;
      if(sortMode==="final")resultsSubview="games";
      if(!allGames.length)allGames=buildEmbeddedScheduleFallback();
      renderSchedule();
      scheduleScoreRefresh();
      if(navigator.onLine!==false)refreshInBackground({fullSeason:!readSeasonScheduleCache()?.fresh});
    }
    function renderSchedule(){
      if(window.ggSelectedLeague!=="nfl"){window.ggRefreshLeague?.();return}
      if(window.ggToday){
        syncFollowedGamesWithNative();
        syncWidgetDataWithNative();
        window.dispatchEvent(new Event("gg-today-nfl"));
        return;
      }
      if(sortMode==="live"){sortMode="kickoff";gamesSubview="live";}
      renderWeekNavigator();
      const counts=dashboardCounts();
      updatePreviewCounts(counts);
      let games = getDisplayGames();
      updateFilterCounts(counts);
      syncDashboardNavigation();
      syncFollowedGamesWithNative();
      syncWidgetDataWithNative();
      let resultsContentEl=null;
      if(sortMode==="kickoff"){
        const selectedWeek=scheduleWeeks.find(w=>w.key===selectedScheduleWeek);
        const weekTitle=selectedWeek?weekLabel(selectedWeek):"Games";
        const weekKey=String(selectedScheduleWeek||"");
        const existingHeader=scheduleEl.querySelector(":scope > .games-section-header");
        const existingContent=scheduleEl.querySelector(":scope > .games-content");
        if(!existingHeader||!existingContent||existingHeader.dataset.weekKey!==weekKey){
          const subnav=`<div class="results-view-switch games-view-switch" role="group" aria-label="Games views" data-selected="${gamesSubview}"><button type="button" data-games-view="all" aria-label="All games">All <span class="games-count games-all-count"></span></button><button type="button" data-games-view="live"><span class="live-filter-dot"></span>Live <span class="games-count games-live-count"></span></button></div>`;
          scheduleEl.innerHTML=`<div class="results-section-header games-section-header" data-week-key="${escapeHtml(weekKey)}">${subnav}</div><div class="games-content"></div>`;
        }
        syncGamesSubviewControls(counts);
        resultsContentEl=scheduleEl.querySelector(":scope > .games-content");
      }
      if(sortMode==="final"){
        const selectedWeek=scheduleWeeks.find(w=>w.key===selectedScheduleWeek);
        const weekTitle=selectedWeek?weekLabel(selectedWeek):"Results";
        const weekKey=String(selectedScheduleWeek||"");
        const existingHeader=scheduleEl.querySelector(":scope > .results-section-header");
        const existingContent=scheduleEl.querySelector(":scope > .results-content");
        // Keep the actual toggle DOM mounted while switching between Games and
        // Top 10. Rebuilding the control on every click prevented CSS motion.
        if(!existingHeader||!existingContent||existingHeader.dataset.weekKey!==weekKey||existingContent.dataset.owner!==resultsSubview){
          const subnav=`<div class="results-inline-switch" role="group" aria-label="Results view"><button type="button" data-results-division="weekly" class="${resultsDivisionView==="weekly"?"active":""}">Games</button><button type="button" data-results-division="divisions" class="${resultsDivisionView==="divisions"?"active":""}">Standings</button><button type="button" data-results-division="playoffs">Playoffs</button><button type="button" data-results-view="fantasy" class="gg-picker" aria-haspopup="dialog">Fantasy</button></div>`;
          scheduleEl.innerHTML=`<div class="results-section-header" data-week-key="${escapeHtml(weekKey)}">${subnav}</div><div class="results-content" data-owner="${resultsSubview}"></div>`;
        }
        scheduleEl.querySelectorAll("[data-results-division]").forEach(button=>{
          const active=resultsSubview==="games"&&button.dataset.resultsDivision===resultsDivisionView;
          button.classList.toggle("active",active);
          button.setAttribute("aria-pressed",String(active));
        });
        const fantasyTab=scheduleEl.querySelector('[data-results-view="fantasy"]');
        const modeLabel=weeklyFantasyMode==="waivers"?"Waivers":"Fantasy";
        fantasyTab.textContent=modeLabel;
        fantasyTab.setAttribute("aria-label",resultsSubview==="fantasy"?modeLabel+", choose Fantasy or Waivers":"Fantasy, open "+modeLabel);
        fantasyTab.setAttribute("aria-haspopup",resultsSubview==="fantasy"?"dialog":"false");
        fantasyTab.classList.add("gg-picker");
        fantasyTab.classList.toggle("active",resultsSubview==="fantasy");
        fantasyTab.setAttribute("aria-pressed",String(resultsSubview==="fantasy"));
        const viewSwitch=scheduleEl.querySelector(".results-view-switch");
        if(viewSwitch)viewSwitch.dataset.selected=resultsSubview;
        const resultsHeaderTitle=scheduleEl.querySelector(".results-view-title");
        if(resultsHeaderTitle)resultsHeaderTitle.textContent=resultsSubview==="fantasy"?" · "+modeLabel:" · Games";
        viewSwitch?.querySelectorAll("[data-results-view]").forEach(button=>{
          const active=button.dataset.resultsView===resultsSubview;
          button.classList.toggle("active",active);
          button.setAttribute("aria-pressed",String(active));
        });
        resultsContentEl=scheduleEl.querySelector(":scope > .results-content");
        if(resultsSubview==="fantasy"){
          scheduleEl.querySelector(":scope > .results-division-toggle")?.remove();
          resultsContentEl.dataset.display="fantasy";
        }
        if(resultsSubview==="games"){
          resultsContentEl.dataset.display=resultsDivisionView;
          scheduleEl.querySelector(":scope > .results-division-toggle")?.remove();
          syncResultsNavMenu();
          if(resultsDivisionView==="playoffs"){
            renderNflPlayoffs(resultsContentEl);
            scheduleLiveRefresh();
            return;
          }
          if(resultsDivisionView==="divisions"){
            resultsContentEl.dataset.owner="games";
            resultsContentEl.dataset.display="divisions";
            // Render synchronously, replacing any previously mounted game cards.
            renderDivisionStandings();
            return;
          }
        }
        if(resultsSubview==="fantasy"){
          resultsContentEl.innerHTML=`<section class="weekly-leaders" id="weeklyFantasy" data-fantasy-mode="${weeklyFantasyMode}"><div class="weekly-controls"><div class="weekly-position" role="group" aria-label="Fantasy position filters">${["ALL","QB","RB","WR","TE","K"].map(pos=>`<button type="button" data-weekly-position="${pos}" class="${weeklyFantasyPosition===pos?"active":""}" aria-pressed="${weeklyFantasyPosition===pos}">${pos}</button>`).join("")}</div><div class="weekly-subcontrols"><button type="button" class="weekly-scoring-pill gg-picker" aria-haspopup="dialog" data-cycle-scoring="true" aria-label="Change fantasy scoring format">${WEEKLY_SCORING_MODES.find(m=>m.key===weeklyScoringMode).label}</button></div></div><div id="weeklyFantasyContent" aria-live="polite">Loading weekly player stats…</div></section>`;
          if(weeklyFantasyMode==="waivers"){
            renderWaivers();
            loadWaivers();
          }else{
            loadWeeklyFantasy();
          }
          return;
        }
      }
      if(!games.length){
        const scoped = selectedScheduleWeek ? allGames.filter(g=>scheduleWeekKey(g)===selectedScheduleWeek) : allGames;
        const allFinal = scoped.length > 0 && scoped.every(isFinalGame);
        const emptyContent=sortMode==="kickoff"&&gamesSubview==="favorites"?ggFavoritePrompt("nfl"):sortMode==="kickoff"&&gamesSubview==="live"
          ? `<section class="empty"><h2>No games live right now</h2><p>Check Games for upcoming matchups.</p></section>`
          : sortMode==="kickoff"&&gamesSubview==="local"
          ? localEmptyContent()
          : allFinal && sortMode === "kickoff"
          ? `<section class="empty week-complete-cta" role="button" tabindex="0" data-open-results="true" aria-label="Week complete. Open Results to view scores."><h2>Week Complete</h2><p>All games are final. Tap to open RESULTS and view scores.</p></section>`
          : `<section class="empty"><h2>No games found</h2><p>Try another filter or refresh the schedule.</p></section>`;
        if(resultsContentEl)resultsContentEl.innerHTML=emptyContent;
        else scheduleEl.innerHTML=emptyContent;
        return;
      }
      const groups = groupByDay(games);
      const gamesContent=Object.entries(groups).map(([day, dayGames]) => {
        // Game cards already show their day and kickoff time; keep day as an
        // accessible group name without duplicating it visually above the cards.
        const completedDay=sortMode==="final" && dayGames.every(isFinalGame);
        return `<section class="day-group${completedDay?" completed-results-group":""}" aria-label="${escapeHtml(day)}">
          <div class="games">${dayGames.map(renderGameCard).join("")}</div>
        </section>`;
      }).join("");
      if(resultsContentEl && sortMode==="final" && resultsSubview==="games" && resultsDivisionView==="divisions")return;
      if(resultsContentEl){resultsContentEl.dataset.display="weekly";resultsContentEl.innerHTML=gamesContent;}
      else scheduleEl.innerHTML=gamesContent;
      hydrateFantasyBlocks(games);
      scheduleLiveRefresh();
      if(pendingNativeWidgetGameId){
        const gameId=pendingNativeWidgetGameId;
        pendingNativeWidgetGameId="";
        setTimeout(()=>window.gridironGuideOpenGame(gameId),0);
      }
    }

    function getPreferredProviderForGame(providerKeys){
      if(!providerKeys.length) return "";
      if(preferredProvider !== "auto" && providerKeys.includes(preferredProvider)) return preferredProvider;
      // NFL Network is visually consolidated under NFL+.
      if(preferredProvider === "nflplus" && providerKeys.includes("nflnetwork")) return "nflnetwork";
      return providerKeys[0];
    }

    const MEDIA_PLAY_ICON='<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 3.8 20 12 6 20.2Z"/></svg>';
    const MEDIA_HEADPHONES_ICON='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 14v-3a8.5 8.5 0 0 1 17 0v3"/><rect x="2.5" y="13" width="4.5" height="8" rx="1.5"/><rect x="17" y="13" width="4.5" height="8" rx="1.5"/></svg>';
    const MEDIA_CHEVRON='<svg class="media-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 9 7 7 7-7"/></svg>';
    // Verified 2026 team radio directory. URLs are official team broadcast pages or
    // verified broadcaster station player pages, not scraped/unauthorized audio streams.
    // Station game audio may be region-restricted or replaced by other programming.
    // This directory is independent of Watch/provider routing and may be refreshed seasonally.
    const RADIO_STATIONS=Object.freeze({"ARI":{"name":"Arizona Sports 98.7","short":"Arizona 98.7","url":"https://www.azcardinals.com/gameday/how-to-listen","type":"team-radio"},"ATL":{"name":"92.9 The Game","short":"92.9 The Game","url":"https://www.iheart.com/live/92-9-the-game-10795/","type":"station"},"BAL":{"name":"98 Rock / WBAL","short":"98 Rock","url":"https://www.baltimoreravens.com/broadcast/gameday-radio/","type":"team-radio"},"BUF":{"name":"97 Rock WGRF","short":"97 Rock","url":"https://www.iheart.com/live/97-rock-5355/","type":"station"},"CAR":{"name":"99.7 The Fox","short":"99.7 The Fox","url":"https://www.panthers.com/audio/panthers-radio-24-hours","type":"team-radio"},"CHI":{"name":"ESPN 1000","short":"ESPN 1000","url":"https://www.iheart.com/live/espn-1000-7907/","type":"station"},"CIN":{"name":"700 WLW","short":"700 WLW","url":"https://www.iheart.com/live/newsradio-700-wlw-1713/","type":"station"},"CLE":{"name":"92.3 The Fan","short":"92.3 The Fan","url":"https://www.iheart.com/live/923-the-fan-10821/","type":"station"},"DAL":{"name":"105.3 The Fan","short":"105.3 The Fan","url":"https://www.iheart.com/live/1053-the-fan-10840/","type":"station"},"DEN":{"name":"KOA 850 / 94.1","short":"KOA 850","url":"https://www.iheart.com/live/850-941-koa-389/","type":"station"},"DET":{"name":"97.1 The Ticket","short":"97.1 The Ticket","url":"https://www.iheart.com/live/971-the-ticket-10827/","type":"station"},"GB":{"name":"95.7 BIG FM / Packers Radio","short":"95.7 BIG FM","url":"https://www.packers.com/video/radio-network","type":"team-radio"},"HOU":{"name":"95.7 The Fan","short":"95.7 The Fan","url":"https://www.iheart.com/live/957-the-fan-10864/","type":"station"},"IND":{"name":"107.5 The Fan","short":"107.5 The Fan","url":"https://www.iheart.com/live/1075-the-fan-6056/","type":"station"},"JAX":{"name":"1010XL / 92.5 FM","short":"1010XL","url":"https://www.jaguars.com/broadcast/","type":"radio-info","note":"1010XL does not stream live Jaguars game audio; listen on AM/FM locally or use NFL+."},"KC":{"name":"96.5 The Fan","short":"96.5 The Fan","url":"https://www.chiefs.com/listen/","type":"team-radio"},"LV":{"name":"Raider Nation Radio 920 / KOMP 92.3","short":"Raider 920","url":"https://www.raiders.com/audio/live-gameday-radio","type":"team-radio"},"LAC":{"name":"KFI AM 640 / Chargers Radio","short":"KFI 640","url":"https://www.chargers.com/live-audio/game","type":"team-radio"},"LAR":{"name":"ESPN LA 710","short":"ESPN LA 710","url":"https://www.audacy.com/stations/espnla","type":"station"},"MIA":{"name":"Fox Sports 940 / BIG 105.9","short":"Fox Sports 940","url":"https://www.iheart.com/live/fox-sports-940-565/","type":"station"},"MIN":{"name":"KFAN 100.3","short":"KFAN 100.3","url":"https://www.iheart.com/live/kfan-fm-1003-1209/","type":"station"},"NE":{"name":"98.5 The Sports Hub","short":"98.5 Sports Hub","url":"https://www.iheart.com/live/985-the-sports-hub-8808/","type":"station"},"NO":{"name":"WWL 870 / 105.3","short":"WWL 870","url":"https://www.iheart.com/live/870-1053-wwl-10981/","type":"station"},"NYG":{"name":"WFAN 101.9 / 660","short":"WFAN 101.9","url":"https://www.iheart.com/live/sportsradio-1019-66-wfan-10930/","type":"station"},"NYJ":{"name":"Q104.3","short":"Q104.3","url":"https://www.iheart.com/live/q1043-1465/","type":"station"},"PHI":{"name":"SportsRadio 94WIP","short":"94 WIP","url":"https://www.iheart.com/live/sportsradio-94wip-10934/","type":"station"},"PIT":{"name":"102.5 WDVE","short":"102.5 DVE","url":"https://www.iheart.com/live/1025-dve-2017/","type":"station"},"SF":{"name":"KNBR 680 / 104.5","short":"KNBR 680","url":"https://www.iheart.com/live/680-1045-knbr-5530/","type":"station"},"SEA":{"name":"Seattle Sports 710","short":"710 Seattle","url":"https://www.iheart.com/live/seattle-sports-710-11726/","type":"station"},"TB":{"name":"98ROCK 97.9","short":"98ROCK","url":"https://www.iheart.com/live/98rock-tampa-bay-697/","type":"station"},"TEN":{"name":"104.5 The Zone","short":"104.5 The Zone","url":"https://www.iheart.com/live/1045-the-zone-5453/","type":"station"},"WSH":{"name":"BIG 100","short":"BIG 100","url":"https://www.iheart.com/live/big-100-2505/","type":"station"}});
    const RADIO_ABBR_ALIASES={WSH:'WSH',WAS:'WSH',JAC:'JAX',LA:'LAR',OAK:'LV'};
    function radioStationForAbbr(abbr){
      const key=String(abbr||'').toUpperCase();
      return RADIO_STATIONS[RADIO_ABBR_ALIASES[key]||key]||null;
    }
    // Home call first, away call second; NFL+ always offers the two audio calls
    // when a station's own stream doesn't carry the game in the listener's market.
    function nflRadioTint(station,game){
      const source = ' data-station-name="'+escapeHtml(station.name || station.label)+'" data-station-url="'+escapeHtml(station.url || '')+'"';
      if(!station.side || station.type==='subscription')return source;
      const abbr=game[station.side.toLowerCase()+'Abbr'];
      return source+ggRadioTint({palette:TEAM_HELMET_COLORS[normalizeTeamAbbr(RADIO_ABBR_ALIASES[abbr]||abbr)]});
    }
    function radioBadgeLabel(station){
      return station.type==='subscription' && station.team==='NFL+' ? 'NFL+ Audio' : station.name || station.label;
    }
    function mediaControl(type,label,cssClass,icon,game,providerKey,hasAlternatives=true,badgeTint="",stationUrl=""){
      const launch=type==='watch'
        ? `openProvider(${JSON.stringify(providerKey)}, ${JSON.stringify(game).replace(/'/g,"&#39;")})`
        : `openRadioForGame(${JSON.stringify(game).replace(/'/g,"&#39;")},0)`;
      const dropdown=hasAlternatives
        ? (window.ggMediaCard?.expand({label:`Show ${type} options`,icon:MEDIA_CHEVRON,handler:"toggleMediaOptions(this)"}) ?? `<button class="media-expand" type="button" aria-label="Show ${type} options" aria-expanded="false" onclick="toggleMediaOptions(this)">${MEDIA_CHEVRON}</button>`)
        : '';
      return `<div class="media-control ${type}" data-media-type="${type}"><button class="media-launch" type="button" onclick='${launch}' aria-label="${type==='watch'?'Watch on':'Listen on'} ${escapeHtml(label)}"><span class="media-icon">${icon}</span><span class="media-name ${cssClass}"${badgeTint}>${type==="watch"?window.ggWatchLogo(label):window.ggStationLogo(label,stationUrl)}${escapeHtml(label)}</span></button>${dropdown}</div>`;
    }
    function renderMediaActions(game,providerKeys,providerKey){
      const unlinked=!providerKeys.length&&classifyBroadcastNetwork(game)==="UNKNOWN"
        ? ggBundles.fallback(getBroadcastNames(game)) : "";
      if(!providerKeys.length&&!showRadioBroadcasts&&!unlinked)return '';
      const radio=radioOptionsForGame(game);
      // The selected provider is already shown on the primary Watch button;
      // reserve its dropdown for alternative destinations only.
      const watchAlternatives=providerKeys.filter(key=>key!==providerKey);
      const watch=providerKeys.length?mediaControl('watch',(providerKey==='youtubetv'?'YOUTUBE TV':providerIconLabel(providerKey)),`media-provider-${providerKey}`,MEDIA_PLAY_ICON,game,providerKey,watchAlternatives.length>0)
        : unlinked?`<div class="media-control watch gg-unconfirmed"><span class="media-name">${window.ggWatchLogo?.(unlinked)||''}${escapeHtml(unlinked)}</span></div>`:'';
      // Match Watch: the station name/headphones launch the recommended radio
      // destination; the separate lower-right chevron expands the same options.
      // Keep existing openRadioForGame() and Watch's openProvider() untouched.
      const listen=showRadioBroadcasts&&radio.length
        ? mediaControl('listen',radioBadgeLabel(radio[0]),'media-station-label',MEDIA_HEADPHONES_ICON,game,null,radio.length>1,nflRadioTint(radio[0],game),radio[0].url)
        : '';
      const gameArg=JSON.stringify(game).replace(/'/g,"&#39;");
      const watchOptions=watchAlternatives.length?ggMediaCard.panel({type:"watch",content:watchAlternatives.map(key=>`<button type="button" class="media-option" onclick='openProvider(${JSON.stringify(key)}, ${gameArg})'><span class="media-network-pill media-provider-${key}">${escapeHtml(key==='youtubetv'?'YOUTUBE TV':providerIconLabel(key))}</span><small>↗</small></button>`).join('')}):'';
      // The primary button launches index zero. Keep original indices for alternatives.
      const listenOptions=showRadioBroadcasts&&radio.length>1?ggMediaCard.panel({type:"listen",content:radio.slice(1).map((station,i)=>{
        const label=radioBadgeLabel(station);
        const description=[station.team,station.name,station.caption].join(' · ');
        return `<button type="button" class="media-option" aria-label="${escapeHtml(description)}" onclick='openRadioForGame(${gameArg},${i+1})'><span class="media-network-pill"${nflRadioTint(station,game)}>${escapeHtml(label)}</span></button>`;
      }).join('')}):'';
      return `<div class="media-actions${!listen||!watch?' watch-only':''}">${watch}${listen}${watchOptions}${listenOptions}</div>`;
    }
    function toggleMediaOptions(button){window.ggToggleMedia(button)}
    function openRadioForGame(game,index){
      const station=radioOptionsForGame(game)[index];if(!station)return;
      // Radio is additive: do not modify the production openProvider() / WKWebView launch policy.
      window.location.href=station.url;
    }
    function renderGameCard(game){
      const providerKeys = getEnabledProviderKeysForGame(game);
      const providerKey = getPreferredProviderForGame(providerKeys) || providerFromNetwork(game.network);
      const isLive = isLiveGame(game);
      const isFinal = isFinalGame(game);
      const result = getGameResult(game);
      const fantasyBlock = renderFantasyBlock(game);
      const liveClass = isLive ? " live-game" : "";
      const winnerSideClass = isFinal && result.away === "winner" ? " away-winner" : (isFinal && result.home === "winner" ? " home-winner" : "");
      const statusClass = isLive ? "live" : (isFinal ? "final" : "scheduled");
      const isResultsFinal = isFinal && (window.ggToday || sortMode === "final");
      const isOvertimeFinal = isResultsFinal && (Number(game.period) > 4 || /\b(?:OT|overtime)\b/i.test(String(game.statusDetail || "")));
      const localBadge = isResultsFinal ? "" : renderConfirmedLocalBadge(game);
      const followed=isGameFollowed(game.id);
      const matchup=`${game.awayTeam} at ${game.homeTeam}`;
      const followButton=(!isLive&&!isFinal&&nativeFollowHandler())
        ? `<button type="button" class="follow-icon-button${followed?" following":""}" data-follow-game-id="${escapeHtml(String(game.id))}" data-matchup="${escapeHtml(matchup)}" aria-label="${followed?"Following":"Follow"} ${escapeHtml(matchup)}" aria-pressed="${followed}" title="${followed?"Unfollow game":"Follow game"}" onclick='toggleFollowGame(event, ${JSON.stringify(String(game.id)).replace(/'/g,"&#39;")})'>${bellIcon(followed)}</button>`
        : "";
      const statusBadge=isResultsFinal
        ? (isOvertimeFinal ? `<span class="badge final" aria-label="Final after overtime">OT</span>` : "")
        : ((isLive||isFinal) ? `<span class="badge ${statusClass}" data-game-field="status" style="${isLive ? ggTeamCard.liveTiming(game) : ''}">${displayStatus(game.status)}</span>` : "");
      // A completed Results card does not need a blank header above the score.
      const showCardHeader=!isResultsFinal || Boolean(localBadge || statusBadge);
      const actionRow = isFinal ? "" : renderMediaActions(game,providerKeys,providerKey);
      return `
        <article class="game-card${isResultsFinal ? " results-final-card" : ""}${liveClass}${winnerSideClass}" data-game-id="${escapeHtml(String(game.id))}" aria-label="${escapeHtml(isResultsFinal ? `Final: ${game.awayTeam} ${game.awayScore ?? ""}, ${game.homeTeam} ${game.homeScore ?? ""}${isOvertimeFinal ? ", overtime" : ""}` : matchup)}">
          ${showCardHeader ? `<div class="game-top">
            <div class="time">${isResultsFinal ? "" : `${followButton}${isLive||isFinal?escapeHtml(formatKickoff(game)):ggTeamCard.kickoff(escapeHtml(formatKickoff(game)))}`}</div>
            <div class="game-clock-top" data-game-field="clock">${isLive ? getClockLine(game) : ""}</div>
            <div class="badges">${localBadge}${statusBadge}</div>
          </div>` : ""}
          <div class="teams-row">

            ${renderTeam(
                game.awayAbbr,
                game.awayTeam,
                game.awayLogo,
                "away",
                game.awayRecord,
                game.possessionAbbr === game.awayAbbr,
                result.away
            )}
            ${!isLive&&!isFinal?ggTeamCard.scoreboard("",""):ggTeamCard.scoreboard(ggTeamCard.score({side:"away",value:game.awayScore,result:result.away}),ggTeamCard.score({side:"home",value:game.homeScore,result:result.home}),isLive)}
          ${renderTeam(
              game.homeAbbr,
              game.homeTeam,
              game.homeLogo,
              "home",
              game.homeRecord,
              game.possessionAbbr === game.homeAbbr,
              result.home
          )}
          </div>
          ${actionRow}
          ${fantasyBlock}
        </article>`;
    }

    function visibleGameSignature(){
      return getDisplayGames().map(game=>String(game.id)).join("|");
    }

    function findVisibleGameCard(gameId){
      const id=String(gameId);
      return Array.from(scheduleEl.querySelectorAll(".game-card[data-game-id]"))
        .find(card=>card.dataset.gameId===id) || null;
    }

    function createGameCardElement(game){
      const template=document.createElement("template");
      template.innerHTML=renderGameCard(game).trim();
      return template.content.firstElementChild;
    }

    function syncPossessionIndicator(card,side,hasPossession){
      const row=card.querySelector(`[data-team-side="${side}"]`);
      if(!row)return;
      let indicator=row.querySelector(".possession");
      if(hasPossession && !indicator){
        indicator=document.createElement("span");
        indicator.className="possession";
        indicator.title="Possession";
        indicator.textContent="🏈";
        row.appendChild(indicator);
      }else if(!hasPossession && indicator){
        indicator.remove();
      }
    }

    // Score data is applied immediately. The visual feedback waits until the
    // WKWebView has appeared and the changed game card is actually visible.
    // This avoids spending the pulse behind the native launch screen.
    const SCORE_PULSE_STARTUP_GRACE_MS = 1450;
    const SCORE_PULSE_MAX_AGE_MS = 10000;
    const scorePulseReadyAt = performance.now() + SCORE_PULSE_STARTUP_GRACE_MS;
    const pendingScorePulses = new Map();
    let scorePulseVisibilityObserver = null;
    let scorePulseTimer = null;

    function scoreCardIsVisible(card){
      if(!card || !card.isConnected || document.visibilityState === "hidden")return false;
      const rect=card.getBoundingClientRect();
      const header=document.querySelector(".app-header");
      const visibleTop=Math.max(0,header?.getBoundingClientRect().bottom||0);
      const visibleBottom=window.innerHeight;
      const visibleHeight=Math.min(rect.bottom,visibleBottom)-Math.max(rect.top,visibleTop);
      return visibleHeight>0 && visibleHeight>=Math.min(rect.height*.35,110);
    }

    function playScorePulse(card,change){
      if(!card || !change.scoreChanged)return;
      for(const side of ["away","home"])if(change[side+"Scored"])window.ggScoreMotion?.roll(card.querySelector('[data-score-side="'+side+'"]'),change.before[side+"Score"],change.after[side+"Score"]);
    }

    function flushPendingScorePulses(){
      scorePulseTimer=null;
      const now=performance.now();
      for(const [id,pulse] of pendingScorePulses){
        const card=findVisibleGameCard(id);
        if(now>pulse.expiresAt){
          pendingScorePulses.delete(id);
          continue;
        }
        if(now<pulse.earliestAt || !scoreCardIsVisible(card))continue;
        pendingScorePulses.delete(id);
        playScorePulse(card,pulse.change);
      }
      if(pendingScorePulses.size && now<scorePulseReadyAt)scheduleScorePulseCheck(scorePulseReadyAt-now);
      if(!pendingScorePulses.size){
        scorePulseVisibilityObserver?.disconnect();
        scorePulseVisibilityObserver=null;
      }
    }

    function scheduleScorePulseCheck(delay=0){
      if(scorePulseTimer!==null)clearTimeout(scorePulseTimer);
      scorePulseTimer=window.setTimeout(flushPendingScorePulses,delay);
    }

    function queueScorePulse(card,change){
      if(!card || !change.scoreChanged)return;
      const now=performance.now();
      const id=String(change.id);
      if(now>=scorePulseReadyAt && scoreCardIsVisible(card)){
        pendingScorePulses.delete(id);
        playScorePulse(card,change);
        return;
      }
      // Coalesce repeated changes to the same game during startup.
      const earlier=pendingScorePulses.get(id);
      pendingScorePulses.set(id,{
        change:{...change,awayScored:change.awayScored||!!earlier?.change.awayScored,
          homeScored:change.homeScored||!!earlier?.change.homeScored},
        earliestAt:Math.max(scorePulseReadyAt,now),
        expiresAt:now+SCORE_PULSE_MAX_AGE_MS
      });
      if(!scorePulseVisibilityObserver && "IntersectionObserver" in window){
        scorePulseVisibilityObserver=new IntersectionObserver(()=>scheduleScorePulseCheck(0),{threshold:[0,.35]});
      }
      if(scorePulseVisibilityObserver)scorePulseVisibilityObserver.observe(card);
      scheduleScorePulseCheck(Math.max(0,scorePulseReadyAt-now));
      // Offscreen entries expire rather than animating old scores minutes later.
      window.setTimeout(()=>{if(pendingScorePulses.has(id))flushPendingScorePulses();},SCORE_PULSE_MAX_AGE_MS+30);
    }

    function triggerScoreChangeAnimation(card,change){
      if(document.body.classList.contains("gg-schedule-ready"))queueScorePulse(card,change);
    }

    function animateRenderedScoreChanges(changes){
      requestAnimationFrame(()=>{
        changes.forEach(change=>triggerScoreChangeAnimation(findVisibleGameCard(change.id),change));
      });
    }

    document.addEventListener("visibilitychange",()=>{
      if(document.visibilityState==="visible" && pendingScorePulses.size)scheduleScorePulseCheck(450);
    });
    window.addEventListener("scroll",()=>{if(pendingScorePulses.size)scheduleScorePulseCheck(75)},{passive:true});

    function updateVisibleGameCards(changes){
      const fantasyRefresh=new Map();
      const forcedFantasyRefresh=new Map();
      changes.forEach(change=>{
        const card=findVisibleGameCard(change.id);
        if(!card)return;

        const recordsChanged=String(change.before.homeRecord||"")!==String(change.after.homeRecord||"") ||
          String(change.before.awayRecord||"")!==String(change.after.awayRecord||"");
        if(change.statusChanged || change.providerChanged || recordsChanged){
          const replacement=createGameCardElement(change.after);
          if(!replacement)return;
          ggCardRefresh.replace(card,replacement);
          if(isLiveGame(change.after)||isFinalGame(change.after)){
            const needsFinalRefresh=change.statusChanged&&isFinalGame(change.after);
            const target=(change.scoreChanged||needsFinalRefresh)?forcedFantasyRefresh:fantasyRefresh;
            target.set(String(change.after.id),change.after);
          }
          triggerScoreChangeAnimation(replacement,change);
          return;
        }

        const clock=card.querySelector('[data-game-field="clock"]');
        if(clock)clock.innerHTML=isLiveGame(change.after)?getClockLine(change.after):"";

        const awayScore=card.querySelector('[data-score-side="away"]');
        const homeScore=card.querySelector('[data-score-side="home"]');
        ggCardRefresh.text(awayScore,change.after.awayScore);
        ggCardRefresh.text(homeScore,change.after.homeScore);

        syncPossessionIndicator(card,"away",change.after.possessionAbbr===change.after.awayAbbr);
        syncPossessionIndicator(card,"home",change.after.possessionAbbr===change.after.homeAbbr);
        triggerScoreChangeAnimation(card,change);
        if(change.scoreChanged && (isLiveGame(change.after)||isFinalGame(change.after))){
          forcedFantasyRefresh.set(String(change.after.id),change.after);
        }else if(isLiveGame(change.after) && !isFantasyCacheFresh(change.after)){
          fantasyRefresh.set(String(change.after.id),change.after);
        }
      });

      lastNativeWidgetSyncFingerprint="";
      syncWidgetDataWithNative();
      if(fantasyRefresh.size)hydrateFantasyBlocks([...fantasyRefresh.values()]);
      if(forcedFantasyRefresh.size)hydrateFantasyBlocks([...forcedFantasyRefresh.values()],{force:true});
    }

    function migrateAppData(){
      const previous=Number(localStorage.getItem(APP_DATA_VERSION_KEY)||0);
      if(previous===APP_DATA_VERSION)return;
      localStorage.setItem(APP_DATA_VERSION_KEY,String(APP_DATA_VERSION));
    }

    function readEnabledProviders(){
      try{
        const saved=JSON.parse(localStorage.getItem(PROVIDER_PREF_KEY)||"null");
        if(Array.isArray(saved)){
          const valid=saved.filter(key=>DEFAULT_ENABLED_PROVIDERS.includes(key));
          return valid.length?valid:[...DEFAULT_ENABLED_PROVIDERS];
        }
      }catch(_){}
      const fresh=[...DEFAULT_ENABLED_PROVIDERS];
      localStorage.setItem(PROVIDER_PREF_KEY,JSON.stringify(fresh));
      return fresh;
    }

    function saveEnabledProviders(){
      try{ localStorage.setItem(PROVIDER_PREF_KEY, JSON.stringify(enabledProviders)); }catch(err){}
    }


    // v1.0.5: the native wrapper owns a single weekly repeating reminder.
    // Never claim this is scheduled until the native bridge confirms it.
    const WAIVER_REMINDER_PREFERENCE_KEY="gridironGuide.waiverReminder.v1";
    function nativeWaiverReminderHandler(){
      return window.webkit?.messageHandlers?.waiverReminder||null;
    }
    function waiverReminderElements(){
      return {toggle:document.getElementById("weeklyWaiverAlerts"),status:document.getElementById("waiverAlertStatus")};
    }
    function setWaiverReminderStatus(message,state=""){
      const {status}=waiverReminderElements();
      if(!status)return;
      status.textContent=message;
      status.classList.toggle("is-active",state==="active");
      status.classList.toggle("is-error",state==="error");
    }
    function syncWaiverReminderStatus(){
      const handler=nativeWaiverReminderHandler();
      if(handler){handler.postMessage({action:"status"});}
    }
    function requestWaiverReminder(enabled){
      const handler=nativeWaiverReminderHandler();
      if(!handler)return;
      const {toggle}=waiverReminderElements();
      if(toggle)toggle.disabled=true;
      setWaiverReminderStatus(enabled?"Enabling weekly alerts…":"Disabling weekly alerts…");
      handler.postMessage({action:enabled?"enable":"disable"});
    }
    // Called by the Xcode wrapper after checking UNUserNotificationCenter.
    window.gridironGuideWaiverReminderResult=function(result){
      const {toggle}=waiverReminderElements();
      if(!toggle||!result)return;
      const enabled=result.enabled===true;
      toggle.disabled=!nativeWaiverReminderHandler();
      toggle.checked=enabled;
      try{localStorage.setItem(WAIVER_REMINDER_PREFERENCE_KEY,String(enabled));}catch(_err){}
      if(result.reason==="permissionDenied"){
        setWaiverReminderStatus("Notifications are blocked in iOS Settings. Enable alerts there and try again.","error");
      }else if(result.reason==="schedulingFailed"){
        setWaiverReminderStatus("Could not schedule the reminder. Try again.","error");
      }else if(enabled){
        setWaiverReminderStatus("On · Repeats Tuesdays at 6:00 PM Pacific until switched off.","active");
      }else{
        setWaiverReminderStatus("Off · No weekly waiver reminder is scheduled.");
      }
    };
    function initWaiverReminderSettings(){
      const {toggle}=waiverReminderElements();
      if(!toggle)return;
      const handler=nativeWaiverReminderHandler();
      if(!handler){
        toggle.checked=false;
        toggle.disabled=true;
        setWaiverReminderStatus("Available in the iOS app after native notification support is installed.");
        return;
      }
      toggle.disabled=true;
      setWaiverReminderStatus("Checking iOS notification settings…");
      handler.postMessage({action:"status"});
      toggle.addEventListener("change",()=>{
        if(!nativeWaiverReminderHandler()){toggle.checked=false;toggle.disabled=true;return;}
        requestWaiverReminder(toggle.checked);
      });
      window.addEventListener("gridironGuideNativeResume",syncWaiverReminderStatus);
    }
    // The native notification tap handler calls this after WKWebView has loaded.
    // Uses existing Fantasy navigation; no game-card or provider routing changes.
    window.gridironGuideOpenWaiversFromNotification=function(){
      if(typeof closeSettings==="function")closeSettings();
      if(typeof restoreCurrentWeekSelection==="function")restoreCurrentWeekSelection();
      weeklyFantasyMode="waivers";
      weeklyFantasyPosition="ALL";
      navigateDashboard("fantasy");
      loadWaivers({force:true});
    };

    function initSettingsControls(){
      renderFavoriteTeamSettings();
      const support = document.getElementById("guideSupport");
      const supportHandler = window.webkit?.messageHandlers?.guideSupport;
      if (support && supportHandler) {
        support.hidden = false;
        for (const button of support.querySelectorAll("[data-support]")) {
          button.addEventListener("click", () => supportHandler.postMessage(button.dataset.support));
        }
      }
      const widgetHelpHandler=window.webkit?.messageHandlers?.widgetHelp;
      const nativeWidgetSettings=document.querySelector("#nativeWidgetSettings");
      if(widgetHelpHandler&&nativeWidgetSettings){
        nativeWidgetSettings.hidden=false;
        document.querySelector("#widgetHelpButton")?.addEventListener("click",()=>widgetHelpHandler.postMessage({}));
      }
      document.querySelector("#favoriteTeamAdd")?.addEventListener("click",()=>{
        const select=document.querySelector("#favoriteTeamSelect");
        const id=String(select?.value||"");
        if(id)addFavoriteTeam("NFL",id);
      });
      document.querySelector("#favoriteTeamSelect")?.addEventListener("keydown",event=>{
        if(event.key==="Enter"){
          const id=String(event.currentTarget.value||"");
          if(id)addFavoriteTeam("NFL",id);
        }
      });
      document.querySelector("#favoriteTeamList")?.addEventListener("click",event=>{
        const chip=event.target.closest?.("[data-favorite-team]");
        if(chip)removeFavoriteTeam(String(chip.dataset.favoriteLeague||"NFL"),String(chip.dataset.favoriteTeam||""));
      });
      const syncButtons = () => {
        document.querySelectorAll(".settings-provider[data-provider]").forEach(btn => {
          const selected = enabledProviders.includes(btn.dataset.provider);
          btn.classList.toggle("active", selected);
          btn.setAttribute("aria-pressed", String(selected));
        });
        document.getElementById("serviceCount").textContent =
          document.querySelectorAll(".settings-provider.active").length + " on";
      };
      syncButtons();
      const radioToggle=document.querySelector("#showRadioBroadcasts");
      if(radioToggle){radioToggle.checked=showRadioBroadcasts;radioToggle.addEventListener("change",()=>{showRadioBroadcasts=radioToggle.checked;localStorage.setItem("gridironGuide.showRadioBroadcasts.v1",String(showRadioBroadcasts));renderSchedule();});}
      const sundayTicketToggle=document.querySelector("#sundayTicketEnabled");
      if(sundayTicketToggle){sundayTicketToggle.checked=sundayTicketEnabled;sundayTicketToggle.addEventListener("change",()=>{sundayTicketEnabled=sundayTicketToggle.checked;localStorage.setItem(SUNDAY_TICKET_KEY,String(sundayTicketEnabled));renderSchedule();});}
      const dtvPkg=document.querySelector("#directvNflPackage");
      if(dtvPkg){dtvPkg.checked=directvNflPackageEnabled;dtvPkg.addEventListener("change",()=>{directvNflPackageEnabled=dtvPkg.checked;localStorage.setItem(DIRECTV_NFL_PACKAGE_KEY,String(directvNflPackageEnabled));renderSchedule();});}
      document.getElementById("slingPlan").addEventListener("change",()=>renderSchedule());
      const preferredProviderEl=document.querySelector("#preferredProvider");
      if(preferredProviderEl){
        preferredProviderEl.value=preferredProvider;
        preferredProviderEl.addEventListener("change",()=>{
          preferredProvider=preferredProviderEl.value||"auto";
          localStorage.setItem(PREFERRED_PROVIDER_KEY,preferredProvider);
          renderSchedule();
        });
      }
      const dz=document.querySelector("#directvZip"),ds=document.querySelector("#directvZipSave"),dh=document.querySelector("#directvZipHint"),dl=document.querySelector("#directvLocate"),dm=document.querySelector("#directvMarketStatus"); if(dz)dz.value=directvZip;
      const syncDtvMarket=()=>{if(dm)dm.textContent=`Market: ${directvMarket||"not detected"}${directvMarketSource?` (${directvMarketSource})`:""}`;};
      syncDtvMarket();
      if(directvZip&&!directvMarket){
        resolveMarketFromZip(directvZip).then(hit=>{
          if(!hit)return;
          directvMarket=hit.market;directvMarketSource=`ZIP ${directvZip}${hit.city?` • ${hit.city}, ${hit.state}`:""}`;
          localStorage.setItem(DIRECTV_MARKET_KEY,directvMarket);localStorage.setItem(DIRECTV_MARKET_SOURCE_KEY,directvMarketSource);
          syncDtvMarket();renderSchedule();
        }).catch(()=>{});
      }
      const saveDz=async()=>{
        const v=String(dz?.value||"").trim();
        if(!/^\d{5}$/.test(v)){if(dh)dh.textContent="Enter a valid 5-digit ZIP.";return;}
        directvZip=v;localStorage.setItem(DIRECTV_ZIP_KEY,v);
        directvMarket="";directvMarketSource="";localStorage.removeItem(DIRECTV_MARKET_KEY);localStorage.removeItem(DIRECTV_MARKET_SOURCE_KEY);
        if(dm)dm.textContent=`Market: resolving ZIP ${v}…`;
        try{
          const hit=await resolveMarketFromZip(v);
          if(!hit)throw new Error("ZIP not found");
          directvMarket=hit.market;directvMarketSource=`ZIP ${v}${hit.city?` • ${hit.city}, ${hit.state}`:""}`;
          localStorage.setItem(DIRECTV_MARKET_KEY,directvMarket);localStorage.setItem(DIRECTV_MARKET_SOURCE_KEY,directvMarketSource);
          syncDtvMarket();showToast(`TV market: ${directvMarket}`);
          if(dh)dh.textContent=`Saved: ${directvMarket}${hit.city?` · ${hit.city}, ${hit.state}`:""}.`;
        }catch(err){
          syncDtvMarket();showToast("Could not resolve ZIP market; location remains available");
          if(dh)dh.textContent="ZIP saved, but market lookup is unavailable. Try Use location.";
        }
        renderSchedule();
      };
      ds?.addEventListener("click",saveDz);dz?.addEventListener("keydown",e=>{if(e.key==="Enter")saveDz();});
      const applyLocationCoordinates=async(latitude,longitude)=>{
        try{
          const hit=await estimateUsTvMarket(Number(latitude),Number(longitude));
          if(!hit)throw new Error("No market result");
          directvMarket=hit.market;directvMarketSource=`location estimate${hit.confidence?`/${hit.confidence}`:""}`;
          localStorage.setItem(DIRECTV_MARKET_KEY,directvMarket);
          localStorage.setItem(DIRECTV_MARKET_SOURCE_KEY,directvMarketSource);
          syncDtvMarket();
          showToast(`TV market estimated: ${directvMarket}`);
          renderSchedule();
        }catch(err){
          directvMarket="";directvMarketSource="";
          localStorage.removeItem(DIRECTV_MARKET_KEY);
          localStorage.removeItem(DIRECTV_MARKET_SOURCE_KEY);
          syncDtvMarket();
          showToast("TV market data unavailable; ZIP entry still works");
          renderSchedule();
        }
      };

      // Native iOS wrapper callback targets. Core Location owns the permission flow,
      // so WKWebView never presents a second file:// website location prompt.
      window.gridironGuideNativeLocation=(latitude,longitude)=>{
        applyLocationCoordinates(latitude,longitude);
      };
      window.gridironGuideNativeLocationError=()=>{
        syncDtvMarket();
        showToast("Location permission unavailable; ZIP entry still works");
      };

      dl?.addEventListener("click",()=>{
        if(dm)dm.textContent="Market: detecting…";
        const nativeLocation=window.webkit?.messageHandlers?.requestLocation;
        if(nativeLocation){
          nativeLocation.postMessage({});
          return;
        }

        // Browser-only fallback for the standalone web build. The App Store WKWebView
        // always uses the native bridge above.
        if(!navigator.geolocation){
          syncDtvMarket();
          showToast("Location is not supported by this browser");
          return;
        }
        navigator.geolocation.getCurrentPosition(
          pos=>applyLocationCoordinates(pos.coords.latitude,pos.coords.longitude),
          ()=>window.gridironGuideNativeLocationError(),
          {enableHighAccuracy:false,timeout:8000,maximumAge:86400000}
        );
      });
      document.querySelectorAll(".settings-provider[data-provider]").forEach(btn => {
        btn.addEventListener("click", () => {
          const key = btn.dataset.provider;
          if(enabledProviders.includes(key)) enabledProviders = enabledProviders.filter(item => item !== key);
          else enabledProviders = Array.from(new Set([...enabledProviders, key]));
          saveEnabledProviders();
          syncButtons();
          renderSchedule();
        });
      });
      settingsBtnEl?.addEventListener("click", openSettings);
      settingsCloseBtnEl?.addEventListener("click", closeSettings);
      settingsOverlayEl?.addEventListener("click", event => {
        if(event.target === settingsOverlayEl) closeSettings();
      });
      document.addEventListener("keydown", event => {
        if(event.key === "Escape") closeSettings();
      });
    }

    function openSettings(){
      settingsOverlayEl?.classList.add("open");
      settingsOverlayEl?.setAttribute("aria-hidden", "false");
      settingsCloseBtnEl?.focus({preventScroll:true});
    }

    function closeSettings(){
      if(!settingsOverlayEl?.classList.contains("open"))return;
      settingsOverlayEl.classList.remove("open");
      settingsBtnEl?.focus({preventScroll:true});
      settingsOverlayEl?.setAttribute("aria-hidden", "true");
    }
    function getDirectvEligibility(game){
      const zip=String(directvZip||"").trim();
      const market=String(directvMarket||"").trim();
      const hasLocation=/^\d{5}$/.test(zip)||!!market;
      const networkClass=typeof classifyBroadcastNetwork==="function"?classifyBroadcastNetwork(game):"";

      if(["PRIME","NETFLIX","PEACOCK_EXCLUSIVE"].includes(networkClass)){
        return {eligible:false,type:"THIRD_PARTY",reason:`${networkClass} requires a separate streaming subscription and does not qualify as a DIRECTV channel.`,zip,market,networkClass};
      }
      if(networkClass==="NFL_NETWORK"){
        return directvNflPackageEnabled
          ? {eligible:true,type:"NFL_PACKAGE",reason:"NFL Network detected and DIRECTV NFL/Sports Package setting is ON.",zip,market,networkClass}
          : {eligible:false,type:"NFL_PACKAGE_LOCKED",reason:"NFL Network detected; enable DIRECTV NFL/Sports Package if your plan includes NFL Network.",zip,market,networkClass};
      }
      if(["NBC","ABC","ESPN"].includes(networkClass)){
        if(!hasLocation)return {eligible:false,type:"NO_LOCATION",reason:"Save a ZIP or use location before DIRECTV availability is shown.",zip,market,networkClass};
        return {eligible:true,type:"NETWORK_INCLUDED",reason:`${networkClass} is a standard DIRECTV NFL network; channel availability still depends on package/location.`,zip,market,networkClass};
      }
      if(["CBS","FOX_LOCAL","FOX_REGIONAL","FOX_NATIONAL"].includes(networkClass)){
        if(!hasLocation)return {eligible:false,type:"NO_LOCATION",reason:"Sunday CBS/FOX availability needs ZIP or market context.",zip,market,networkClass};
        const weekly=getWeeklyCoverageAssignment(game);
        if(weekly?.match)return {eligible:true,type:"LOCAL_INCLUDED",reason:`Weekly local coverage data assigns ${weekly.assignedGame} to ${weekly.station||market} for this ${weekly.slot||networkClass} window.`,zip,market,networkClass};
        if(weekly?.conflict)return {eligible:false,type:"OUT_OF_MARKET",reason:`Weekly local coverage data assigns ${weekly.assignedGame} to ${weekly.station||market} in this broadcast window, so this game is out of market.`,zip,market,networkClass};
        const affiliateMarket=getLocalAffiliateMarket(getBroadcastNames(game));
        if(market&&affiliateMarket){
          if(affiliateCityMatchesMarket(affiliateMarket,market))return {eligible:true,type:"LOCAL_INCLUDED",reason:`ESPN identifies a ${networkClass.startsWith("FOX")?"FOX":"CBS"} affiliate in the detected ${market} market.`,zip,market,networkClass};
          return {eligible:false,type:"OUT_OF_MARKET",reason:`The identified affiliate is ${affiliateMarket}, not ${market}. Out-of-market Sunday afternoon games require a separate YouTube/NFL Sunday Ticket subscription.`,zip,market,networkClass};
        }
        if(market&&gameMatchesMarketTeam(game,market)){
          return {eligible:true,type:"LOCAL_EXPECTED",reason:`This game includes the ${market} home-market team, so local CBS/FOX carriage is expected. Weekly affiliate selection can still vary.`,zip,market,networkClass};
        }
        return {eligible:false,type:"LOCAL_UNVERIFIED",reason:"CBS/FOX Sunday game detected, but this standalone app cannot verify the weekly local affiliate selection. If it is not on your local CBS/FOX station, it requires YouTube/NFL Sunday Ticket rather than DIRECTV.",zip,market,networkClass};
      }
      return {eligible:false,type:"UNVERIFIED",reason:"No reusable DIRECTV network/package rule qualifies this game.",zip,market,networkClass};
    }

    function localGameDate(g){const d=new Date(g.dateTime);return Number.isNaN(d.getTime())?"":`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;}
    function matchup(g,a,h){return String(g.awayAbbr||"").toUpperCase()===a&&String(g.homeAbbr||"").toUpperCase()===h;}
    function getEnabledProviderKeysForGame(game){
      const detected=getProviderKeysForGame(game);
      for(const name of getBroadcastNames(game)){
        const direct=ggBundles.channel(name);
        if(direct&&!detected.includes(direct.key))detected.push(direct.key);
      }
      return detected.filter(key=>key==="sundayticket"?sundayTicketEnabled:["abc","tnt","tbs","trutv"].includes(key)||enabledProviders.includes(key));
    }

    function weeklyFantasyGames(){
      return allGames.filter(game=>(!selectedScheduleWeek||scheduleWeekKey(game)===selectedScheduleWeek)&&(isFinalGame(game)||isLiveGame(game)));
    }
    // The box score groups receivers by statistic, not by roster position.
    // Fetch the two team rosters once per session to distinguish TEs from WRs.
    const fantasyTeamRosterRequests = new Map();
    async function fantasyTeamRoster(teamId){
      if(!teamId)return [];
      const key=String(teamId);
      if(!fantasyTeamRosterRequests.has(key)){
        const request=fetchJson(`${GG_ACTIVE_LEAGUE.teams}/${encodeURIComponent(key)}/roster`)
          .then(fantasyRosterEntries).catch(()=>[]);
        fantasyTeamRosterRequests.set(key,request);
      }
      return fantasyTeamRosterRequests.get(key);
    }
    async function resolveFantasyRosterPositions(summary,players){
      const competitors=summary?.header?.competitions?.[0]?.competitors || [];
      const teamIds=[...new Set(competitors.map(c=>c?.team?.id).filter(Boolean))];
      if(!teamIds.length)return players;
      const rosters=(await Promise.all(teamIds.map(fantasyTeamRoster))).flat();
      const byId=new Map(rosters.filter(r=>r.id).map(r=>[r.id,r.position]));
      const byName=new Map(rosters.filter(r=>r.name).map(r=>[r.name,r.position]));
      return players.map(p=>({...p,position:byId.get(String(p.id))||byName.get(String(p.name).trim().toLowerCase())||p.position}));
    }
    async function getAllFantasyPlayers(game,{force=false}={}){
      const key=WEEKLY_FANTASY_CACHE_PREFIX+game.id;
      const cached=readFantasyCacheRecord(key);
      if(!force && isGameFantasyCacheFresh(game,cached))return cached.leaders;
      if(weeklyFantasyRequests.has(key))return weeklyFantasyRequests.get(key);
      const request=(async()=>{
        try{
          const summary=await fetchJson(`${ESPN_SUMMARY_BASE}?event=${encodeURIComponent(game.id)}`);
          const players=await resolveFantasyRosterPositions(summary,extractFantasyLeadersFromEspnSummary(summary));
          if(players.length)cacheFantasy(key,players);
          return players;
        }catch(err){return cached.leaders;}
      })().finally(()=>weeklyFantasyRequests.delete(key));
      weeklyFantasyRequests.set(key,request);
      return request;
    }
    function weeklyFantasyScore(player){
      const scoring=WEEKLY_SCORING_MODES.find(m=>m.key===weeklyScoringMode)||WEEKLY_SCORING_MODES[0];
      return ggNflFantasyScore(player,scoring.bonus);
    }
    function renderWeeklyFantasyPlayers(){
      const el=document.querySelector("#weeklyFantasyContent");
      if(!el||sortMode!=="final"||resultsSubview!=="fantasy")return;
      if(weeklyFantasyMode==="waivers"){renderWaivers();return;}
      document.getElementById("waiverCredits")?.remove();
      const weekGames=allGames.filter(game=>!selectedScheduleWeek||scheduleWeekKey(game)===selectedScheduleWeek);
      const finished=weekGames.filter(isFinalGame).length;
      const remaining=weekGames.length-finished;
      const progress=weekGames.length?(remaining?`${finished} completed · ${remaining} remaining`:`${finished} games completed · Final results`):"No games scheduled";
      const pending=weeklyFantasyLoaded<weeklyFantasyExpected;
      const notice=pending?`<span class="weekly-stats-pending"> · Updating player stats…</span>`:"";
      const filtered=weeklyFantasyPlayers.filter(p=>weeklyFantasyPosition==="ALL"||p.position===weeklyFantasyPosition).sort((a,b)=>weeklyFantasyScore(b)-weeklyFantasyScore(a)).slice(0,10);
      const progressEl=document.getElementById("weeklyProgress");
      if(progressEl)progressEl.innerHTML=`${escapeHtml(progress)}${notice}`;
      el.innerHTML=(filtered.length?filtered.map((p,i)=>`<div class="weekly-player"><span class="weekly-rank">${i+1}</span>${weeklyPlayerInfo(p)}<div class="weekly-player-points">${weeklyFantasyScore(p).toFixed(1)} PTS</div></div>`).join(""):`<p class="weekly-progress">${pending?"Loading player performances…":`No ${weeklyFantasyPosition==="ALL"?"player":"position"} stats available for this week yet.`}</p>`);
    }
    async function loadWeeklyFantasy({force=false}={}){
      const token=++weeklyFantasyRenderToken;
      const games=weeklyFantasyGames();
      weeklyFantasyPlayers=[];weeklyFantasyLoaded=0;weeklyFantasyExpected=games.length;
      renderWeeklyFantasyPlayers();
      await Promise.allSettled(games.map(async game=>{
        const players=await getAllFantasyPlayers(game,{force});
        if(token!==weeklyFantasyRenderToken)return;
        if(players.length)weeklyFantasyLoaded++;
        for(const p of players)weeklyFantasyPlayers.push({...p,gameId:game.id});
        renderWeeklyFantasyPlayers();
      }));
    }
    // Keep expanded scouting notes visible, especially picks 9/10 on small iPhones.
    // This is a one-shot scroll after the native <details> layout updates; it
    // doesn't animate panel height or alter the normal collapse interaction.
    function focusExpandedWaiver(entry){
      if(!entry.open||!entry.isConnected)return;
      const rect=entry.getBoundingClientRect();
      const headerBottom=Math.max(0,document.querySelector(".app-header")?.getBoundingClientRect().bottom||0);
      const viewportBottom=Math.min(window.innerHeight,
        (window.visualViewport?.offsetTop||0)+(window.visualViewport?.height||window.innerHeight));
      const visibleTop=headerBottom+12;
      const visibleBottom=viewportBottom-28;
      const available=Math.max(100,visibleBottom-visibleTop);
      let offset=0;
      if(rect.height>available){
        // Tall notes: show the player's heading directly under the nav rail.
        offset=rect.top-visibleTop;
      }else if(rect.bottom>visibleBottom){
        // Normally just reveal the clipped bottom without moving more than needed.
        offset=rect.bottom-visibleBottom;
        if(rect.top-offset<visibleTop)offset=rect.top-visibleTop;
      }else if(rect.top<visibleTop){
        offset=rect.top-visibleTop;
      }
      if(Math.abs(offset)>3){
        const reduced=window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        window.scrollBy({top:offset,behavior:reduced?"instant":"smooth"});
      }
    }
    scheduleEl.addEventListener("toggle",event=>{
      const entry=event.target;
      if(!entry.matches?.("details.waiver-entry")||!entry.open)return;
      scheduleEl.querySelectorAll("details.waiver-entry[open]").forEach(other=>{
        if(other!==entry)other.open=false;
      });
      requestAnimationFrame(()=>{
        if(entry.open)focusExpandedWaiver(entry);
      });
    },true);

    scheduleEl.addEventListener("click",event=>{
      const gamesView=event.target.closest("[data-games-view]");
      if(gamesView){
        const next=gamesView.dataset.gamesView;
        gamesSubview=next;
        saveScope(next);
        localStorage.setItem("gridironGuide.gamesSubview.v1",gamesSubview);
        renderSchedule();const pressed=scheduleEl.querySelector(`[data-games-view="${next}"]`);if(pressed){pressed.classList.remove("squish-pop");void pressed.offsetWidth;pressed.classList.add("squish-pop");}resetPageScrollForNavigation();return;
      }
      const resultsPicker=event.target.closest("[data-results-picker]");
      if(resultsPicker){
        const menu=resultsPicker.parentElement.querySelector(".results-view-menu");
        const opening=menu.hidden;
        menu.hidden=!opening;
        resultsPicker.setAttribute("aria-expanded",String(opening));
        resultsPicker.classList.remove("squish-pop");void resultsPicker.offsetWidth;resultsPicker.classList.add("squish-pop");
        return;
      }
      if(!event.target.closest(".results-view-picker")){
        const menu=scheduleEl.querySelector(".results-view-menu:not([hidden])");
        if(menu){menu.hidden=true;menu.parentElement.querySelector("[data-results-picker]")?.setAttribute("aria-expanded","false");}
      }
      const conferenceButton=event.target.closest("[data-results-conference]");
      if(conferenceButton){
        if(sortMode!=="final"||resultsSubview!=="games")return;
        ggChoose(conferenceButton,"Conference",["All","AFC","NFC"],resultsConferenceView==="ALL"?"All":resultsConferenceView,choice=>{
          resultsConferenceView=choice.toUpperCase();
          renderSchedule();
          resetPageScrollForNavigation();
        });
        return;
      }
      const divisionButton=event.target.closest("[data-results-division]");
      if(divisionButton){resultsSubview="games";localStorage.setItem("gridironGuide.resultsSubview.v1","games");resultsDivisionView=divisionButton.dataset.resultsDivision;localStorage.setItem("gridironGuide.resultsDivisionView.v1",resultsDivisionView);const content=scheduleEl.querySelector(":scope > .results-content");if(content){content.replaceChildren();content.dataset.display="";}renderSchedule();const pressed=scheduleEl.querySelector(`[data-results-division="${resultsDivisionView}"]`);if(pressed){pressed.classList.remove("squish-pop");void pressed.offsetWidth;pressed.classList.add("squish-pop");}resetPageScrollForNavigation();return;}
      const fantasy=event.target.closest('[data-results-view="fantasy"]');
      if(fantasy){
        if(resultsSubview!=="fantasy"){
          navigateDashboard("fantasy");
          scheduleEl.querySelector('[data-results-view="fantasy"]')?.focus({preventScroll:true});
          return;
        }
        const current=weeklyFantasyMode==="waivers"?"Waivers":"Fantasy";
        ggChoose(fantasy,"Fantasy",["Fantasy","Waivers"],current,choice=>{
          selectFantasyMode(choice==="Waivers"?"waivers":"leaders");
          navigateDashboard("fantasy");
          scheduleEl.querySelector('[data-results-view="fantasy"]')?.focus({preventScroll:true});
        });
        return;
      }
      const pos=event.target.closest("[data-weekly-position]");
      if(pos){pos.classList.remove("squish-pop");void pos.offsetWidth;pos.classList.add("squish-pop");weeklyFantasyPosition=pos.dataset.weeklyPosition;document.querySelectorAll("[data-weekly-position]").forEach(btn=>{const active=btn.dataset.weeklyPosition===weeklyFantasyPosition;btn.classList.toggle("active",active);btn.setAttribute("aria-pressed",String(active));});renderWeeklyFantasyPlayers();return;}
      const score=event.target.closest("[data-cycle-scoring]");
      if(score){
        const modes=WEEKLY_SCORING_MODES;
        ggChoose(score,"Scoring",modes.map(m=>m.label),modes.find(m=>m.key===weeklyScoringMode).label,label=>{
          weeklyScoringMode=modes.find(m=>m.label===label).key;
          localStorage.setItem("gridironGuide.weeklyScoring.v1",weeklyScoringMode);
          score.textContent=label;
          renderWeeklyFantasyPlayers();
        });
      }
    });

    // Keep user-selected expansion state across card re-renders and score refreshes.
    // Explicit choices override the default for each view; no stale open state
    // is carried between Games and Results.
    const expandedFantasyGames = new Map();
    function fantasyViewKey(){return sortMode === "final" ? "results" : "games";}
    function fantasyStateKey(id){return fantasyViewKey()+":"+id;}
    const movingFantasyCards=new Set();
    const fantasyMotionWaiters=new Set();
    function waitForFantasyMotion(){
      return movingFantasyCards.size?new Promise(resolve=>fantasyMotionWaiters.add(resolve)):Promise.resolve();
    }
    async function focusExpandedFantasy(block){
      if(!block.isConnected)return;
      const card=block.closest('.game-card');
      if(!card)return;
      const top=Math.max(0,document.querySelector('.app-header')?.getBoundingClientRect().bottom||0)+12;
      const bottom=innerHeight-18, rect=card.getBoundingClientRect();
      const delta=rect.top<top||rect.height>bottom-top?rect.top-top:Math.max(0,rect.bottom-bottom);
      if(Math.abs(delta)<=3)return;
      const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
      if(reduced){window.scrollBy(0,delta);return;}
      await new Promise(resolve=>{
        let timer,limit;
        const finish=()=>{clearTimeout(timer);clearTimeout(limit);window.removeEventListener('scroll',onScroll);resolve();};
        const onScroll=()=>{clearTimeout(timer);timer=setTimeout(finish,100);};
        window.addEventListener('scroll',onScroll,{passive:true});
        timer=setTimeout(finish,180);limit=setTimeout(finish,750);
        window.scrollBy({top:delta,behavior:'smooth'});
      });
    }
    async function animateFantasyDisclosure(block,opening){
      if(movingFantasyCards.size||!block.isConnected||block.open===opening)return;
      const card=block.closest('.game-card');
      if(!card)return;
      movingFantasyCards.add(block);
      document.documentElement.classList.add('gg-card-moving');
      const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
      const body=block.querySelector('.fantasy-body');
      let animations=[];
      try{
        const cards=[...document.querySelectorAll('#schedule .game-card')];
        const first=new Map(cards.map(el=>[el,el.getBoundingClientRect()]));
        const before=first.get(card);
        if(opening&&body&&!body.querySelector(".gg-team-leader-grid")){const html=initialFantasyBody(block.dataset.fantasyGame);if(body.innerHTML!==html)body.innerHTML=html;}
        block.open=opening;
        const after=card.getBoundingClientRect();
        if(!reduced&&card.animate){
          const timing={duration:opening?240:220,easing:'cubic-bezier(.22,.75,.25,1)',fill:'both'};
          const delta=Math.abs(after.height-before.height);
          // Read all final positions before writing animation styles.
          const positions=cards.map(el=>({el,old:first.get(el),next:el.getBoundingClientRect()}));
          ggAnimateDisplacedCards(positions,card,innerHeight,timing,animations);
          if(opening&&delta>1){
            animations.push(card.animate([{clipPath:'inset(0 -12px '+delta+'px -12px round 12px)'},{clipPath:'inset(0 -12px -12px -12px round 12px)'}],timing));
            if(body)animations.push(body.animate([{opacity:0},{opacity:1}],{duration:160,delay:80,fill:'both'}));
          }else if(!opening&&delta>1){
            // Keep the real collapsed card visible; animate only displaced siblings.
            // No detached clone or visibility handoff, which could flash offscreen.
          }
          await Promise.allSettled(animations.map(a=>a.finished));
        }
        animations.forEach(a=>a.cancel());animations=[];
        if(opening)await focusExpandedFantasy(block);
        await new Promise(resolve=>setTimeout(resolve,50));
      }finally{
        animations.forEach(a=>a.cancel());
        movingFantasyCards.delete(block);
        document.documentElement.classList.remove('gg-card-moving');
        for(const resolve of fantasyMotionWaiters)resolve();
        fantasyMotionWaiters.clear();

      }
      if(opening&&block.isConnected&&block.open){
        const game=allGames.find(g=>String(g.id)===block.dataset.fantasyGame);
        if(game)hydrateFantasyBlocks([game]);
      }
    }
    document.addEventListener('click',event=>{
      const card=event.target.closest('.game-card[data-game-id]');
      const block=card?.querySelector(':scope > details.fantasy-block');
      if(!block)return;
      const summary=event.target.closest('details.fantasy-block > summary');
      if(summary){event.preventDefault();animateFantasyDisclosure(block,!block.open);return;}
      if(window.getSelection()?.toString() || event.target.closest('a,button,input,select,textarea,label,summary,.media-actions,.media-control,.media-panel,[role="button"],[contenteditable=true]'))return;
      animateFantasyDisclosure(block,event.target.closest('.fantasy-body')?false:!block.open);
    });
    document.addEventListener("toggle", event => {
      const block=event.target;
      if(!block.matches?.("details.fantasy-block"))return;
      const id=block.dataset.fantasyGame;
      if(!id)return;
      expandedFantasyGames.set(fantasyStateKey(id),block.open);
      // Do not auto-scroll on initial render, tab navigation or restored state.
    },true);

    function initialFantasyBody(id){
      const title="FANTASY LEADERS";
      const game=allGames.find(g=>String(g.id)===String(id));
      if(game&&!isLiveGame(game)&&!isFinalGame(game))return ggStatsSkeleton(true);
      const cached=readCachedFantasy(FANTASY_CACHE_PREFIX + id);
      return cached.length ? renderFantasyLeadersContent(title,cached,allGames.find(g=>String(g.id)===String(id))) : ggStatsSkeleton(false);
    }
    function renderFantasyBlock(game){
      
      const title=isLiveGame(game)||isFinalGame(game)?"FANTASY LEADERS":"SEASON LEADERS";
      const opened=expandedFantasyGames.get(fantasyStateKey(String(game.id)))??false;
      const body=opened?initialFantasyBody(game.id):"";
      return `<details class="fantasy-block" id="fantasy-${slug(game.id)}" data-fantasy-game="${escapeHtml(String(game.id))}" aria-label="${title}" ${(expandedFantasyGames.get(fantasyStateKey(String(game.id))) ?? false)?'open':''}>
        <summary aria-label="Toggle fantasy leaders"><span class="card-grab-handle" aria-hidden="true"></span></summary>
        <div class="gg-fantasy-reveal"><div class="fantasy-body">${body}</div></div>
      </details>`;
    }

    function renderFantasyLeadersContent(title,leaders,game){
      const top=leaders.filter(p=>p.position!=="K");
      if(!game)return '<div class="fantasy-list">'+top.slice(0,6).map(renderFantasyPlayer).join("")+'</div>';
      return '<div class="gg-team-leader-grid">'+["away","home"].map(side=>{
        const abbr=String(game[side+"Abbr"]||"").toUpperCase();
        const rows=top.filter(p=>String(p.teamAbbr||"").toUpperCase()===abbr).slice(0,3);
        return '<section class="gg-team-leader-column" aria-label="'+escapeHtml(abbr)+'">'+ (rows.map(p=>'<div class="fantasy-player">' + ggFootballLeaderIdentity(p,escapeHtml) + '<div class="fantasy-player-meta"><span class="fantasy-line">'+escapeHtml(p.line||"")+'</span></div></div>').join("")||'<div class="fantasy-player">Stats unavailable</div>')+'</section>';
      }).join("")+'</div>';
    }

    async function hydrateFantasyBlocks(games,{force=false}={}){
      await waitForFantasyMotion();
      const fantasyGames=games;
      const pending=await Promise.allSettled(fantasyGames.map(async game=>{
        const el=document.querySelector(`#fantasy-${slug(game.id)} .fantasy-body`);
        if(!el||!el.closest("details")?.open)return null;
        const title="FANTASY LEADERS";
        try{
          if(!isLiveGame(game)&&!isFinalGame(game)){
            const data=await ggLoadLeaders("nfl",{...game,status:"pre"});
            const current=allGames.find(g=>String(g.id)===String(game.id));
            if(current&&(isLiveGame(current)||isFinalGame(current)))return null;
            const html=`<div class="fantasy-title">SEASON LEADERS</div>`+renderFantasyLeadersContent("SEASON LEADERS",["away","home"].flatMap(side=>data[side].map(p=>({...p,teamAbbr:game[side+"Abbr"],line:p.detail}))),game);
            return {el,html};
          }
          const leaders=await getFantasyLeaders(game,{force});
          return {el,html:leaders.length?renderFantasyLeadersContent(title,leaders,game):renderFantasyUnavailable(title,"No player stats returned")};
        }catch(err){return {el,html:renderFantasyUnavailable(title,"ESPN stats unavailable")};}
      }));
      await waitForFantasyMotion();
      for(const result of pending){
        if(result.status!=="fulfilled"||!result.value)continue;
        const {el,html}=result.value;
        if(el.isConnected&&el.closest("details")?.open&&el.innerHTML!==html)ggShowStats(el,html);
      }
    }

    async function getFantasyLeaders(game,{force=false}={}){
      const cacheKey = FANTASY_CACHE_PREFIX + game.id;
      const cached = readFantasyCacheRecord(cacheKey);
      if(!force && isGameFantasyCacheFresh(game,cached)) return cached.leaders;
      if(fantasyLeaderRequests.has(cacheKey)) return fantasyLeaderRequests.get(cacheKey);

      const request = (async()=>{
        try{
          const summary = await fetchJson(`${ESPN_SUMMARY_BASE}?event=${encodeURIComponent(game.id)}`);
          const players = await resolveFantasyRosterPositions(summary,extractFantasyLeadersFromEspnSummary(summary));
          const leaders = players;
          if(leaders.length) cacheFantasy(cacheKey, leaders);
          return leaders;
        }catch(err){
          if(cached.leaders.length) return cached.leaders;
          throw err;
        }
      })().finally(()=>fantasyLeaderRequests.delete(cacheKey));

      fantasyLeaderRequests.set(cacheKey,request);
      return request;
    }

    function readFantasyCacheRecord(key){
      try{
        const cached = JSON.parse(localStorage.getItem(key) || "null");
        return {
          savedAt:Number(cached?.savedAt)||0,
          leaders:Array.isArray(cached?.leaders)?cached.leaders:[]
        };
      }catch(err){ return {savedAt:0,leaders:[]}; }
    }

    function readCachedFantasy(key){
      return readFantasyCacheRecord(key).leaders;
    }

    function fantasyCacheTtlMs(game){
      if(!isFinalGame(game))return LIVE_FANTASY_CACHE_TTL_MS;
      // ESPN's scoreboard can become final before its complete boxscore is ready.
      // Recheck recent finals, then check older finals much less often.
      const kickoff=new Date(game.dateTime).getTime();
      const olderThanTwoDays=Number.isFinite(kickoff) && Date.now()-kickoff > 48*60*60*1000;
      return olderThanTwoDays ? OLD_FINAL_FANTASY_CACHE_TTL_MS : RECENT_FINAL_FANTASY_CACHE_TTL_MS;
    }
    function isGameFantasyCacheFresh(game,cached){
      return Boolean(cached.leaders.length && cached.savedAt > 0 && Date.now()-cached.savedAt < fantasyCacheTtlMs(game));
    }
    function isFantasyCacheFresh(game){
      return isGameFantasyCacheFresh(game,readFantasyCacheRecord(FANTASY_CACHE_PREFIX+game.id));
    }

    function cacheFantasy(key, leaders){
      try{ localStorage.setItem(key, JSON.stringify({ savedAt: Date.now(), leaders })); }catch(err){}
    }

    function renderFantasyUnavailable(title, message){
      return `<div class="fantasy-list"><div class="fantasy-player"><span>—</span><span class="fantasy-player-name">${escapeHtml(message)}<span class="fantasy-player-meta"><span class="fantasy-line">Waiting for box score data</span></span></span><span class="fantasy-points"></span></div></div>`;
    }

    // One shared player identity + stat presentation for final game cards and Top 10.
    // The same badges and stat text are deliberately used in both views.
    function weeklyPlayerInfo(player){
      const line=player.line ? `<div class="fantasy-player-meta"><span class="fantasy-line">${escapeHtml(player.line)}</span></div>` : "";
      return `<div class="weekly-player-info"><div class="weekly-player-name">${escapeHtml(player.name)}</div>${line}</div>`;
    }

    function renderFantasyPlayerMeta(player){
      const team = player.teamAbbr ? `<span class="fantasy-team">${escapeHtml(player.teamAbbr)}</span>` : "";
      const position = player.position ? `<span class="fantasy-tag">${escapeHtml(player.position)}</span>` : "";
      const line = player.line ? `<span class="fantasy-line">${escapeHtml(player.line)}</span>` : "";
      return `<div class="fantasy-player-meta">${team}${position}${line}</div>`;
    }

    function renderFantasyPlayer(player, index){
      const mvpClass = index === 0 ? " mvp" : "";
      return `<div class="fantasy-player${mvpClass}"><div class="fantasy-player-name">${escapeHtml(player.name)}</div>${renderFantasyPlayerMeta(player)}</div>`;
    }

    // Turns an ESPN broadcast string like "CBS" or "FOX" into one or more
    // provider buttons. This is where streaming service detection happens.
    function providerIconLabel(key){
      const labels = { hbomax:"HBO MAX", prime:"PRIME", peacock:"PEACOCK", espn:"ESPN", paramount:"PARAMOUNT+", directv:"DIRECTV", netflix:"NETFLIX", fox:"FOX", hulu:"HULU", nflnetwork:"NFL+", nflplus:"NFL+", youtubetv:"YT TV", sundayticket:"SUNDAY TICKET" };
      return labels[key] || key.toUpperCase();
    }
    function getGameResult(game){
      if(!isFinalGame(game) || !hasScore(game)) return {away:"", home:""};
      const away = Number(game.awayScore);
      const home = Number(game.homeScore);
      if(!Number.isFinite(away) || !Number.isFinite(home) || away === home) return {away:"", home:""};
      return away > home ? {away:"winner", home:"loser"} : {away:"loser", home:"winner"};
    }
    function getClockLine(game){
      const detail = String(game.statusDetail || "").trim();

      if (/half(?:time)?/i.test(detail)) {
        return "Halftime";
      }

      if (game.period && game.clock) {
        return `${Number(game.period)>4?"OT":`Q${escapeHtml(game.period)}`} · ${escapeHtml(game.clock)}`;
      }

      return escapeHtml(detail.replace(/\bQ(?:[5-9]|[1-9]\d+)\b/gi,"OT"));
    }

    const TEAM_HELMET_COLORS = {
      ARI:["#932540","#ffb713"],ATL:["#a21b31","#030102"],BAL:["#231972","#9f7d0e"],BUF:["#01348c","#c70d32"],
      CAR:["#0184c7","#101a23"],CHI:["#0b182c","#c93904"],CIN:["#f24f16","#040201"],CLE:["#301f03","#fe3d01"],
      DAL:["#829195","#033796"],DEN:["#f24f16","#042344"],DET:["#0175b4","#b1b9bf"],GB:["#1f3832","#feb713"],
      HOU:["#032230","#a81a31"],IND:["#012d5f","#a3abaf"],JAX:["#016677","#d8a42c"],KC:["#dc1a38","#ffb91d"],
      LV:["#a0aaad","#030304"],LAC:["#017fc3","#fdc411"],LAR:["#013693","#fda403"],MIA:["#018d95","#fb4d04"],
      MIN:["#4c2882","#ffc731"],NE:["#012444","#c70d31"],NO:["#cdb98c","#121a22"],NYG:["#0b2465","#a81a32"],
      NYJ:["#115741","#feffff"],PHI:["#014c54","#a6aeb1"],PIT:["#101a22","#feb713"],SF:["#a50303","#b69a5d"],
      SEA:["#012444","#69bf29"],TB:["#cf0c0c","#ff7901"],TEN:["#0c2541","#4b93dc"],WAS:["#571616","#ffb713"]
    };
    function normalizeTeamAbbr(abbr){
      const value = String(abbr || "").toUpperCase();
      return value === "WSH" ? "WAS" : value;
    }

    function renderTeamHelmet(abbr, name, side, favorite=false){
      const key=normalizeTeamAbbr(abbr);
      const src=ggHelmetUrl(...(TEAM_HELMET_COLORS[key]||TEAM_HELMET_COLORS.NE));
      const directionClass=side==="home"?" face-left":"";
      return `<img class="team-helmet${directionClass}${favorite?" favorite-icon":""}" src="${src}" alt="${escapeHtml(name||key)} helmet" loading="lazy" decoding="async">`;
    }
    function renderTeam(abbr, name, logo, side, record, hasPossession, result){
      const shortName = teamShortName(name, abbr);
      // Intentionally ignore third-party logo URLs in this alternate build.
      const logoHtml = renderTeamHelmet(abbr, name, side, isFavoriteTeam("NFL",abbr));
      const possessionHtml = hasPossession ? `<span class="possession" title="Possession">🏈</span>` : "";
      const recordHtml = record ? `<div class="team-record">${escapeHtml(record)}</div>` : "";
      return ggFootballTeamRow(shortName, logoHtml, recordHtml, side, result, possessionHtml);
    }

    function teamShortName(name, abbr){
      // Normalize provider/API abbreviation aliases before the display-name lookup.
      // ESPN commonly returns WSH for Washington, while other NFL sources use WAS.
      const aliases = {
        WSH:"WAS"
      };
      abbr = String(abbr || "").toUpperCase();
      abbr = aliases[abbr] || abbr;

      const map = {
        ARI:"Cardinals", ATL:"Falcons", BAL:"Ravens", BUF:"Bills", CAR:"Panthers", CHI:"Bears", CIN:"Bengals", CLE:"Browns",
        DAL:"Cowboys", DEN:"Broncos", DET:"Lions", GB:"Packers", HOU:"Texans", IND:"Colts", JAX:"Jaguars", KC:"Chiefs",
        LV:"Raiders", LAC:"Chargers", LAR:"Rams", MIA:"Dolphins", MIN:"Vikings", NE:"Patriots", NO:"Saints", NYG:"Giants",
        NYJ:"Jets", PHI:"Eagles", PIT:"Steelers", SEA:"Seahawks", SF:"49ers", TB:"Buccaneers", TEN:"Titans", WAS:"Commanders"
      };
      return map[abbr] || String(name || abbr).replace(/^(Arizona|Atlanta|Baltimore|Buffalo|Carolina|Chicago|Cincinnati|Cleveland|Dallas|Denver|Detroit|Green Bay|Houston|Indianapolis|Jacksonville|Kansas City|Las Vegas|Los Angeles|Miami|Minnesota|New England|New Orleans|New York|Philadelphia|Pittsburgh|San Francisco|Seattle|Tampa Bay|Tennessee|Washington)\s+/i, "");
    }

    function providerFromNetwork(network){
      const n = String(network || "").toLowerCase();
      const hit = Object.keys(NETWORK_TO_PROVIDER).find(key => n.includes(key));
      return hit ? NETWORK_TO_PROVIDER[hit] : "nflplus";
    }

    const PROVIDER_GAME_HOSTS={
      espn:["espn.com"],
      prime:["primevideo.com","amazon.com"],
      peacock:["peacocktv.com"],
      paramount:["paramountplus.com"],
      fox:["foxsports.com","fox.com"],
      hulu:["hulu.com"],
      nflnetwork:["nfl.com"],
      nflplus:["nfl.com"],
      directv:["directv.com"],
      netflix:["netflix.com"],
      youtubetv:["tv.youtube.com","youtube.com"],
      sundayticket:["tv.youtube.com","youtube.com"]
    };

    function sourceLinkMatchesProvider(link,providerKey){
      if(!link?.href)return false;
      try{
        const host=new URL(link.href).hostname.toLowerCase().replace(/^www\./,"");
        return (PROVIDER_GAME_HOSTS[providerKey]||[]).some(domain=>host===domain||host.endsWith(`.${domain}`));
      }catch(_){return false;}
    }

    function findProviderSourceGameUrl(providerKey,game){
      const links=Array.isArray(game?.sourceLinks)?game.sourceLinks:[];
      const providerLinks=links.filter(link=>sourceLinkMatchesProvider(link,providerKey));
      if(!providerLinks.length)return "";
      const score=link=>{
        const rel=(link.rel||[]).join(" ").toLowerCase();
        const text=String(link.text||"").toLowerCase();
        if(/watch|stream|live/.test(`${rel} ${text}`))return 3;
        if(/event|summary|game/.test(`${rel} ${text}`))return 2;
        return 1;
      };
      return providerLinks.sort((a,b)=>score(b)-score(a))[0]?.href||"";
    }


    function getProviderGameWebUrl(providerKey,provider,game){
      // Highest priority: an exact provider/game URL already attached to the game.
      const explicit=String(game?.providerUrls?.[providerKey]||((providerKey==="sundayticket")?(game?.providerUrls?.youtubetv||game?.providerUrls?.youtube):"")||"").trim();
      if(explicit)return explicit;

      // Next use a provider-specific event URL supplied by ESPN/source metadata.
      const sourceUrl=findProviderSourceGameUrl(providerKey,game);
      if(sourceUrl)return sourceUrl;

      const id=encodeURIComponent(String(game?.id||""));
      if(providerKey==="espn"){
        // ESPN scoreboard event IDs have a stable game-detail route. Prefer an
        // exact watch link from source metadata above whenever ESPN supplies one.
        return id?`https://www.espn.com/nfl/game/_/gameId/${id}`:provider.web;
      }
      if(providerKey==="nflplus"||providerKey==="nflnetwork"){
        // Do not synthesize NFL.com /games/ matchup URLs. NFL game slugs are not
        // guaranteed to exist and can return 404s. If ESPN/source metadata supplied
        // an actual NFL URL, sourceUrl above already returned it. Otherwise use the
        // provider's stable NFL+/NFL Network landing page.
        return provider.web;
      }

      // Prime, Netflix, Paramount+, Peacock, FOX, Hulu, DIRECTV and YouTube TV do
      // not expose stable public per-game URLs in ESPN's normal scoreboard feed.
      // When no exact event link is available, retain the provider's safest live/
      // sports landing page rather than manufacturing a brittle URL.
      return provider.web;
    }

    // Mobile launch policy:
    // Android: package-targeted HTTPS intent first.
    // iOS: native scheme first, then Universal Link/web fallback.
    // Desktop: ordinary HTTPS.
    async function openProvider(providerKey, game){
      const provider=PROVIDER_LINKS[providerKey]||PROVIDER_LINKS.nflplus;
      const gameWebUrl=getProviderGameWebUrl(providerKey,provider,game)||provider.web;
      const trackedWebUrl=addTracking(gameWebUrl,game.id);
      showToast(`Opening ${provider.label}`);
      if(DEVICE.isAndroid){
        window.location.href=getPlatformUrl(provider,trackedWebUrl,game);
        return;
      }
      if(DEVICE.isIOS){
        // A game-specific HTTPS Universal Link preserves the event destination;
        // iOS opens the provider app when that provider claims the URL, otherwise Safari.
        window.location.href=trackedWebUrl;
        return;
      }
      window.open(trackedWebUrl,"_blank","noopener,noreferrer");
    }

    function updateHeaderOffset(){
      const header=document.querySelector(".app-header");
      if(!header)return;
      // Reserve the full header height even while the masthead slides away
      const height=Math.ceil(header.getBoundingClientRect().height);
      document.documentElement.style.setProperty("--header-height",`${Math.max(0,height)}px`);
    }

    function resetPageScrollForNavigation(){
      // Fixed header buttons must reveal the beginning of their new view,
      // even when the previous view was scrolled deep into a long list.
      window.scrollTo(0,0);
      requestAnimationFrame(()=>window.scrollTo(0,0));
    }

    function buildAndroidAppIntent(provider, webUrl, game){
      if(!provider.androidPackage) return provider.androidWeb || webUrl;

      // Android receives the provider's normal HTTPS/App Link but explicitly
      // targets the installed package. If the app cannot handle it, Chrome uses
      // the browser fallback URL.
      const target=webUrl || provider.androidWeb || provider.web;
      try{
        const u=new URL(target);
        return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=https;package=${provider.androidPackage};action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;S.browser_fallback_url=${encodeURIComponent(webUrl)};end`;
      }catch(_){
        return webUrl;
      }
    }

    function getPlatformUrl(provider, webUrl, game){
      if(DEVICE.isAndroid && provider.androidPackage){
        return buildAndroidAppIntent(provider, webUrl, game);
      }
      if(DEVICE.isIOS){
        return provider.ios || provider.iosUniversal || webUrl;
      }
      return webUrl;
    }

    function addTracking(url, gameId){
      const joiner = url.includes("?") ? "&" : "?";
      return `${url}${joiner}utm_source=nfl_game_launcher&game=${encodeURIComponent(gameId)}`;
    }

    function scheduleWeekKey(g){return ggNflWeekKey(g);}
    // The calendar-year feed can end on Dec 31. Supply picker dates only,
    // leaving actual kickoffs, game availability and alerts untouched.
    const nfl2026PickerDates={
      "2:17":["2026-12-31","2027-01-04"],
      "2:18":["2027-01-09","2027-01-10"],
      "3:1":["2027-01-16","2027-01-18"],
      "3:2":["2027-01-23","2027-01-24"],
      "3:3":["2027-01-31"],
      "3:4":["2027-02-07"],
      "3:5":["2027-02-14"]
    };
    function buildScheduleWeeks(){
      scheduleWeeks=ggScheduleGroups("nfl",allGames);
      const opener=scheduleWeeks.find(w=>w.key==="2:1")?.min;
      if(!opener||opener.getFullYear()===2026){
        for(const w of scheduleWeeks){
          const dates=nfl2026PickerDates[w.key];
          if(!dates || (w.min && (w.type===3 || ggDiscovery.key(w.min)!==ggDiscovery.key(w.max))))continue;
          w.min=new Date(dates[0]+"T12:00:00");
          w.max=new Date((dates[1]||dates[0])+"T12:00:00");
        }
      }
      if(!selectedScheduleWeek||!scheduleWeeks.some(w=>w.key===selectedScheduleWeek))selectedScheduleWeek=((window.ggWeekSelection?.explicit()?scheduleWeeks.find(w=>w.min&&ggDiscovery.monday(ggDiscovery.key(w.min))===ggWeekSelection.get()):null)||findCurrentScheduleWeek()||scheduleWeeks[0])?.key;
    }
    function findCurrentScheduleWeek(now=Date.now()){return ggNflCurrentWeek(scheduleWeeks,allGames,now);}
    const NFL_ROUNDS_2026 = {
      1:{key:"wild-card",label:"Wild Card",dates:"Jan 16–18th",tag:"PLAYOFFS",cls:"postseason"},
      2:{key:"divisional",label:"Divisional",dates:"Jan 23–24th",tag:"PLAYOFFS",cls:"postseason"},
      3:{key:"conference",label:"Championships",dates:"Jan 31",tag:"FINAL FOUR",cls:"championship"},
      5:{key:"super-bowl",label:"Super Bowl",dates:"Feb 14",tag:"CHAMPIONSHIP",cls:"superbowl"}
    };
    function specialWeekMetaFor(w){return w?.type===3 ? NFL_ROUNDS_2026[w.week] : null}
    function weekLabel(w){return specialWeekMetaFor(w)?.label || (w.type===1?`Pre ${w.week}`:`Week ${w.week}`)}
    function weekClass(w){return specialWeekMetaFor(w)?.cls||""}
    function weekMetaTag(w){return specialWeekMetaFor(w)?.tag||(isKickoffWeek(w)?"KICKOFF":"")}
    function isKickoffWeek(w){return w.type===2&&w.week===1}
    function weekDateRange(w){
      // Late-season feeds can contain only the first kickoff or none at all.
      if(w.key==="2:17")return "Dec 31 – Jan 4";
      if(w.key==="2:18")return "Jan 9–10th";
      return specialWeekMetaFor(w)?.dates || (w.min&&w.max?ggDateRange(w.min,w.max):"");
    }
    function nflWeekSelectorLabel(w){return w ? weekDateRange(w)||weekLabel(w) : "Dates"}
    function nflWeekMenuLabel(w){
      const round=specialWeekMetaFor(w);
      if(!round)return escapeHtml(nflWeekSelectorLabel(w));
      return `<span class="nfl-round">${round.dates}<small>${escapeHtml(round.label)}</small></span>`;
    }

    let weekMarkupSignature="";
    function renderWeekNavigator(center=false){
      buildScheduleWeeks();
      syncHeaderWeekLabel();
      const previewWeek=document.getElementById("previewWeek");
      if(previewWeek){const w=scheduleWeeks.find(w=>w.key===selectedScheduleWeek);document.getElementById("previewWeekLabel").textContent=nflWeekSelectorLabel(w);}
      if(!weekTimelineEl||weekTimelineEl.closest("[hidden]"))return;
      const markup=scheduleWeeks.map(w=>{
        const special=specialWeekMetaFor(w);
        const meta=special?.tag||weekMetaTag(w);
        const label=special?.label||weekLabel(w);
        const range=special?.dates||weekDateRange(w);
        return `<button class="week-chip ${weekClass(w)}${special?` special-week ${special.key}`:""}${isKickoffWeek(w)?" kickoff":""}${w.hasGames?"":" future-empty"}${w.key===selectedScheduleWeek?" active":""}" data-week="${w.key}" aria-pressed="${w.key===selectedScheduleWeek}">${meta?`<span class="week-chip-meta">${meta}</span>`:""}<span class="week-chip-title">${label}</span>${range?`<span class="week-chip-range">${range}</span>`:""}</button>`;
      }).join("");
      const signature=markup.replace(/ active(?=")/g, "").replace(/aria-pressed="(?:true|false)"/g, 'aria-pressed="false"');
      const rebuilt=signature!==weekMarkupSignature || !weekTimelineEl.children.length;
      if(rebuilt){
        weekMarkupSignature=signature;
        weekTimelineEl.innerHTML=markup;
        weekTimelineEl.querySelectorAll(".week-chip").forEach(b=>b.addEventListener("click",()=>selectScheduleWeek(b.dataset.week)));
      }
      weekTimelineEl.querySelectorAll(".week-chip").forEach(b=>{
        const active=b.dataset.week===selectedScheduleWeek;
        b.classList.toggle("active",active);
        b.setAttribute("aria-pressed",String(active));
      });
      if(center||rebuilt)requestAnimationFrame(()=>centerSelectedWeek(center&&!rebuilt));
      // Navigation chips can change header height after the initial paint.
      updateHeaderOffset();

    }
    function centerSelectedWeek(animate=true){
      const active=weekTimelineEl?.querySelector(".week-chip.active");
      if(!active||!weekPanelActive)return;
      const view=weekTimelineEl.getBoundingClientRect();
      const chip=active.getBoundingClientRect();
      const left=Math.max(0,Math.min(weekTimelineEl.scrollWidth-weekTimelineEl.clientWidth,weekTimelineEl.scrollLeft+chip.left-view.left-(view.width-chip.width)/2));
      weekTimelineEl.scrollTo({left,behavior:animate&&!matchMedia("(prefers-reduced-motion: reduce)").matches?"smooth":"instant"});
    }
    function selectScheduleWeek(k){
      if(k!==selectedScheduleWeek)expandedFantasyGames.clear();
      selectedScheduleWeek=k;
      if(sortMode==="live")sortMode="kickoff";
      // Keep the selected dashboard destination when switching weeks.
      localStorage.setItem("gridironGuide.sortMode",sortMode);
      renderSchedule();
      if(weekPanelActive)requestAnimationFrame(()=>centerSelectedWeek(true));
      resetPageScrollForNavigation();
    }
    function scrollWeekTimeline(dir){
      if(!weekTimelineEl)return;
      const chip=weekTimelineEl.querySelector(".week-chip");
      const gap=parseFloat(getComputedStyle(weekTimelineEl).columnGap)||5;
      const amount=(chip?.getBoundingClientRect().width||112)+gap;
      const left=(Math.round(weekTimelineEl.scrollLeft/amount)+dir)*amount;
      weekTimelineEl.scrollTo({left,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
    }


    function formatKickoff(game){
      if(game?.kickoffTbd)return "DATE / TIME TBD";
      return ggCardTime(game);
    }
    function cleanStatus(status){
      const s = String(status || "").toLowerCase();
      if(!s) return "scheduled";
      if(s === "pre") return "scheduled";
      if(s === "post") return "final";
      if(s === "in") return "live";
      return s;
    }
    function displayStatus(status){
      const s = cleanStatus(status);
      if(s === "live") return "LIVE";
      if(s === "final") return "FINAL";
      if(s === "scheduled") return "SCHEDULED";
      return s.toUpperCase();
    }
    function hasScore(game){ return game.awayScore !== undefined && game.homeScore !== undefined && game.awayScore !== "" && game.homeScore !== ""; }
    function bellIcon(filled=false){return `<svg viewBox="0 0 24 24" aria-hidden="true" fill="${filled?"currentColor":"none"}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></svg>`;}
    function slug(value){ return String(value).toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,""); }
    function escapeHtml(value){ return String(value ?? "").replace(/[&<>'"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#39;",'"':"&quot;"}[c])); }
    const WEEK_PANEL_STATE_KEY="gridironGuide.weekPanelExpanded.v1";
    let weekPanelActive=false;
    try{weekPanelActive=localStorage.getItem(WEEK_PANEL_STATE_KEY)==="true";}catch(_){}
    function dashboardDestination(){
      return sortMode==="final"?(resultsSubview==="fantasy"?"fantasy":"results"):"games";
    }
    function syncResultsNavMenu(){
      document.querySelectorAll("[data-results-nav-view]").forEach(btn=>{
        const active=btn.dataset.resultsNavView===resultsDivisionView;
        btn.classList.toggle("active",active);
        btn.setAttribute("aria-pressed",String(active));
      });
      document.querySelectorAll("[data-fantasy-nav-view]").forEach(btn=>{
        const active=btn.dataset.fantasyNavView===weeklyFantasyMode;
        btn.classList.toggle("active",active);
        btn.setAttribute("aria-pressed",String(active));
      });
    }
    function closeResultsNavMenu(){
      document.getElementById("previewWeek")?.setAttribute("aria-expanded","false");
      document.querySelectorAll("[data-results-nav-menu],[data-fantasy-nav-menu],[data-week-nav-menu]").forEach(menu=>menu.hidden=true);
      document.getElementById("headerWeekBtn")?.setAttribute("aria-expanded",String(weekPanelActive));
      document.querySelectorAll("[data-dashboard='results'],[data-dashboard='fantasy'],[data-dashboard='games']").forEach(btn=>btn.setAttribute("aria-expanded","false"));
    }
    function syncHeaderWeekLabel(){
      const label=document.getElementById("headerWeekLabel");
      if(!label)return;
      const selected=scheduleWeeks.find(w=>w.key===selectedScheduleWeek);
      label.textContent=selected?weekLabel(selected):"WEEK --";
      document.getElementById("headerWeekBtn")?.setAttribute("aria-label",selected?`Choose schedule week, ${weekLabel(selected)}, ${weekDateRange(selected)}`:"Choose schedule week");
      const dates=document.getElementById("headerWeekDates");
      if(dates)dates.textContent=selected?(weekDateRange(selected)):"";
    }
    function openDashboardPicker(kind){
      const menu=document.querySelector(`[data-${kind}-nav-menu]`);
      if(!menu)return;
      const opening=menu.hidden;
      closeResultsNavMenu();
      if(kind==="week"&&!allGames.length){
        menu.innerHTML='<button type="button" disabled>Loading schedule <span class="gg-week-count" data-count-loading><i></i><i></i><i></i></span></button>';
      }else if(kind==="week"){
        buildScheduleWeeks();
        const current=findCurrentScheduleWeek()?.key;
        // The shared menu observer centers the selection on open.
        menu.innerHTML=scheduleWeeks.filter(w=>weekDateRange(w)||w.hasGames||w.key===selectedScheduleWeek).map(w=>
          `<button type="button" data-nav-week="${escapeHtml(w.key)}"${w.min?` data-count-week="${ggDiscovery.monday(ggDiscovery.key(w.min))}"`:""}${w.key===current?' aria-current="date"':""} class="${specialWeekMetaFor(w)?"special-round ":""}${w.key===selectedScheduleWeek?"active":""}">${nflWeekMenuLabel(w)}</button>`
        ).join("");
      }
      menu.hidden=!opening;
      (kind==="week"?document.getElementById("previewWeek"):document.querySelector(`[data-dashboard='${kind}']`))?.setAttribute("aria-expanded",String(opening));
    }
    window.ggNflRemainingCount=start=>{
      if(!allGames.length)return null;
      // Resolve the date once per menu row, outside the season-wide filter.
      const key=start?scheduleWeeks.find(w=>w.min&&ggDiscovery.monday(ggDiscovery.key(w.min))===start)?.key:selectedScheduleWeek;
      return key?ggDiscovery.count(allGames.filter(g=>scheduleWeekKey(g)===key),"nfl"):0;
    };
    function syncDashboardNavigation(){
      if(!ggNFLActive())return;
      const selectedWeek=scheduleWeeks.find(w=>w.key===selectedScheduleWeek);if(selectedWeek?.min)ggWeekSelection.set(ggDiscovery.monday(ggDiscovery.key(selectedWeek.min)));window.dispatchEvent(new Event("gg-discovery-update"));
      const selected=sortMode==="final"?"results":gamesSubview==="local"?"all":gamesSubview;
      const scope=document.querySelector('[data-dashboard="all"]');
      scope.firstChild.textContent=nflScope==="local"?"Local ":"All ";
      scope.classList.add("gg-picker");
      scope.setAttribute("aria-haspopup",selected==="all"?"dialog":"false");
      scope.setAttribute("aria-label",scope.firstChild.textContent+"games, choose All or Local");
      syncResultsNavMenu();
      const weekButton=document.getElementById("headerWeekBtn");
      weekButton?.classList.remove("active");
      weekButton?.setAttribute("aria-expanded",String(weekPanelActive));
      document.getElementById("inlineWeekPicker").hidden=!weekPanelActive;
      document.querySelectorAll("[data-dashboard]").forEach(btn=>{
        const active=btn.dataset.dashboard===selected;
        btn.classList.toggle("active",active);
        btn.setAttribute("aria-current",active?"page":"false");
        btn.setAttribute("aria-pressed",String(active));
      });
    }
    function navigateDashboard(destination){
      closeResultsNavMenu();
      if(destination==="results"||destination==="fantasy"){
        sortMode="final";
        resultsSubview=destination==="fantasy"?"fantasy":"games";
        localStorage.setItem("gridironGuide.resultsSubview.v1",resultsSubview);
      }else{
        sortMode="kickoff";
        gamesSubview=["local","live","favorites"].includes(destination)?destination:"all";
        saveScope(gamesSubview);
        localStorage.setItem("gridironGuide.gamesSubview.v1",gamesSubview);
      }
      localStorage.setItem("gridironGuide.sortMode",sortMode);
      renderSchedule();
      resetPageScrollForNavigation();
    }
    function initSortControls(){
      document.getElementById("previewWeek").addEventListener("click",e=>{if(!ggNFLActive())return;e.stopPropagation();document.getElementById("previewSportMenu").hidden=true;document.getElementById("previewSport").setAttribute("aria-expanded","false");openDashboardPicker("week");});
      document.getElementById("previewWeek").addEventListener("keydown",e=>{if(e.key==="Escape")closeResultsNavMenu();});
      document.getElementById("previewWeekMenu").addEventListener("keydown",e=>{if(e.key==="Escape"){closeResultsNavMenu();document.getElementById("previewWeek").focus();}});
      
      
      document.getElementById("headerWeekBtn")?.addEventListener("click",event=>{event.stopPropagation();weekPanelActive=!weekPanelActive;try{localStorage.setItem(WEEK_PANEL_STATE_KEY,String(weekPanelActive));}catch(_){}closeResultsNavMenu();syncDashboardNavigation();if(weekPanelActive){renderWeekNavigator();requestAnimationFrame(()=>centerSelectedWeek(false));}updateHeaderOffset();});
      document.querySelectorAll("[data-dashboard]").forEach(btn=>{
        btn.addEventListener("click",()=>{
          if(!ggNFLActive())return;
          const kind=btn.dataset.dashboard;
          if(kind==="all"&&btn.classList.contains("active")){
            ggChoose(btn,"Games",["All","Local"],gamesSubview==="local"?"Local":"All",choice=>navigateDashboard(choice.toLowerCase()));
            return;
          }
          navigateDashboard(kind==="all"?nflScope:kind);
        });
      });
      document.querySelectorAll("[data-results-nav-view]").forEach(btn=>btn.addEventListener("click",event=>{
        event.stopPropagation();
        resultsDivisionView=btn.dataset.resultsNavView;
        localStorage.setItem("gridironGuide.resultsDivisionView.v1",resultsDivisionView);
        navigateDashboard("results");
      }));
      document.querySelectorAll("[data-fantasy-nav-view]").forEach(btn=>btn.addEventListener("click",event=>{
        event.stopPropagation();
        selectFantasyMode(btn.dataset.fantasyNavView);
        localStorage.setItem("gridironGuide.weeklyFantasyMode.v1",weeklyFantasyMode);
        navigateDashboard("fantasy");
      }));
      document.querySelector("[data-week-nav-menu]")?.addEventListener("click",event=>{
        const btn=event.target.closest("[data-nav-week]");
        if(!btn)return;
        event.stopPropagation();
        closeResultsNavMenu();
        selectScheduleWeek(btn.dataset.navWeek);
      });
      document.addEventListener("click",event=>{
        if(ggNFLActive()&&!event.target.closest("[data-dashboard],[data-results-nav-menu],[data-fantasy-nav-menu],[data-week-nav-menu],#headerWeekBtn"))closeResultsNavMenu();
      });
      syncDashboardNavigation();
    }
    function openResultsForSelectedWeek(){
      const resultsTab=document.querySelector('[data-dashboard="results"]');
      if(!resultsTab)return;
      sortMode="final";
      localStorage.setItem("gridironGuide.sortMode",sortMode);
      
      resultsSubview="games";
      renderSchedule();
      resetPageScrollForNavigation();
    }

    document.addEventListener("click",event=>{
      const target=event.target.closest?.('[data-open-results="true"]');
      if(target)openResultsForSelectedWeek();
    });
    document.addEventListener("keydown",event=>{
      if((event.key==="Enter"||event.key===" ") && event.target?.matches?.('[data-open-results="true"]')){
        event.preventDefault();
        openResultsForSelectedWeek();
      }
    });

    function dashboardCounts(){
      const scoped=selectedScheduleWeek?allGames.filter(g=>scheduleWeekKey(g)===selectedScheduleWeek):allGames;
      const results=scoped.filter(isFinalGame).length;
      return {all:scoped.length-results,live:scoped.filter(isLiveGame).length,
        favorites:scoped.filter(isActiveFavoriteGame).length,local:remainingConfirmedLocalGames().length,results};
    }

    function updatePreviewCounts(counts){
      if(!ggNFLActive())return;
      for(const [key,n] of Object.entries(counts)){
        const el=document.querySelector(`[data-preview-count="${key}"]`);
        if(el)ggPaintCount(el,key==="all"&&nflScope==="local"?counts.local:n,false);
      }
    }

    function updateFilterCounts(current){
      const counts={...current,kickoff:current.all,games:current.all,final:current.results};
      document.querySelectorAll(".filter-count[data-count]").forEach(el=>{
        const count=counts[el.dataset.count]||0;
        // No zero badges: the destination stays tappable and shows an empty state.
        el.textContent=count?String(count):"";
        el.classList.toggle("has-count",count>0);
      });

    }

    let scoreRefreshTimer=null;
    let currentWeekRefreshPromise=null;

    function clearScoreRefresh(){
      clearTimeout(scoreRefreshTimer);
      scoreRefreshTimer=null;
    }

    function scheduleScoreRefresh(){
      clearScoreRefresh();
      if(!ggNFLActive())return;
      const current=getCurrentWeekDescriptor();
      if(!current)return;
      const games=allGames.filter(g=>scheduleWeekKey(g)===current.key);
      if(!games.length || games.every(isFinalGame))return;

      const hasLive=games.some(isLiveGame);
      const now=Date.now();
      const hasNearKickoff=games.some(g=>{
        if(isFinalGame(g))return false;
        const kickoff=new Date(g.dateTime).getTime();
        return kickoff-now<6*60*60*1000 && kickoff-now>-60*60*1000;
      });

      // 30s only while a game is actually live. Otherwise 5m when games are
      // approaching; no high-frequency polling for distant future games.
      const delay=hasLive?LIVE_REFRESH_MS:(hasNearKickoff?PREGAME_REFRESH_MS:15*60*1000);
      scoreRefreshTimer=setTimeout(refreshCurrentWeekState,delay);
    }

    function refreshCurrentWeekState(){
      // De-dupe manual, startup, resume, and timer-driven refreshes. If a refresh
      // is already running, every caller waits on the same request instead of
      // creating another ESPN request.
      if(currentWeekRefreshPromise)return currentWeekRefreshPromise;

      currentWeekRefreshPromise=(async()=>{
        await waitForFantasyMotion();
        const updates=await fetchCurrentWeekState();
        await waitForFantasyMotion();
        if(updates.length && ggNFLActive()){
          window.ggScheduleUpdated();
          const beforeSignature=visibleGameSignature();
          const changes=mergeWeekState(updates);
          if(changes.length){
            // Remember finished games across launches without extending the
            // full-season TTL or persisting the bundled offline fallback.
            const season=readSeasonScheduleCache();
            if(season)writeSeasonScheduleCache(allGames,season.savedAt);
            // A final scoreboard update can arrive ahead of the complete boxscore.
            // Discard the live fantasy snapshot so Results requests fresh stats.
            changes.filter(c=>c.statusChanged&&isFinalGame(c.after)).forEach(c=>{
              try{
                localStorage.removeItem(FANTASY_CACHE_PREFIX+String(c.id));
                localStorage.removeItem(WEEKLY_FANTASY_CACHE_PREFIX+String(c.id));
              }catch(_){/* Storage may be unavailable in a preview webview. */}
            });
            const afterSignature=visibleGameSignature();
            if(beforeSignature!==afterSignature || changes.some(({before:a,after:b})=>
              a.dateTime!==b.dateTime || !!a.kickoffTbd!==!!b.kickoffTbd ||
              a.network!==b.network || JSON.stringify(a.broadcasts)!==JSON.stringify(b.broadcasts))){
              // A game entered or left the active view (for example kickoff in
              // Live or completion in Games). Rebuild only for that structural change.
              renderSchedule();
              const newlyFinal=changes.filter(c=>c.statusChanged&&isFinalGame(c.after)).map(c=>c.after);
              if(newlyFinal.length){
                if(sortMode==="final"&&resultsSubview==="fantasy")loadWeeklyFantasy({force:true});
                else if(sortMode==="final")hydrateFantasyBlocks(newlyFinal,{force:true});
              }
              animateRenderedScoreChanges(changes);
            }else{
              // Normal live polling patches only changed fields. Existing cards,
              // scroll position, loaded helmets, and fantasy content stay mounted.
              updateVisibleGameCards(changes);
              // Structural changes already refresh these counts in renderSchedule.
              const counts=dashboardCounts();
              syncGamesSubviewControls(counts);
              updatePreviewCounts(counts);
              updateFilterCounts(counts);
            }
          }
        }
        scheduleScoreRefresh();
      })().finally(()=>{
        currentWeekRefreshPromise=null;
      });

      return currentWeekRefreshPromise;
    }

    let seasonRequest=null, lastSeasonCheck=0;
    function refreshFullSeasonSchedule(options={}){
      if(!seasonRequest){
        lastSeasonCheck=Date.now();
        seasonRequest=loadFullSeason(options).finally(()=>{seasonRequest=null; scheduleScoreRefresh();});
      }
      return seasonRequest;
    }
    // Keep looking for new playoff pairings even when every known game is final.
    function checkFlexSchedule(){
      if(!ggNFLActive() || document.hidden || navigator.onLine===false)return;
      if(Date.now()-lastSeasonCheck>=SEASON_CACHE_TTL_MS)void refreshFullSeasonSchedule();
    }
    setInterval(checkFlexSchedule,60000);
    async function loadFullSeason({manual=false}={}){
      try{
        const games=await fetchEspnSchedule(allGames,getSeasonYear()===2026?EMBEDDED_2026_SCHEDULE:[]);
        if(games?.length){
          allGames=games;
          writeSeasonScheduleCache(games);
          ensureSeasonalStreamingRights({force:true});
          if(ggNFLActive()){renderSchedule();window.ggScheduleUpdated()}
          // The season response already includes current score/status state. Let the
          // normal current-week scheduler handle the next lightweight refresh.
          return true;
        }
      }catch(_){}
      if(manual)showToast("Schedule refresh failed - using cached data");
      return false;
    }

    let lastForegroundRefreshAt=0;

    function restoreCurrentWeekSelection(){
      if(!allGames.length)return;
      buildScheduleWeeks();
      const current=findCurrentScheduleWeek();
      if(current && selectedScheduleWeek!==current.key){
        selectScheduleWeek(current.key);
      }
    }

    function refreshInBackground({fullSeason=false}={}){
      if(!ggNFLActive())return;
      if(navigator.onLine===false)return;
      // Let the cached UI paint before any network work begins.
      setTimeout(()=>{
        if(!ggNFLActive())return;
        if(fullSeason){
          refreshFullSeasonSchedule().catch(()=>{});
        }else{
          refreshCurrentWeekState().catch(()=>{});
        }
      },STARTUP_BACKGROUND_DELAY_MS);
    }

    function handleNativeResume(){
      if(!ggNFLActive())return;
      // Week browsing is deliberately session-only. Returning to the app always
      // restores the actual current week instead of preserving an older manual
      // selection from the suspended web view.
      if(!window.ggWeekSelection?.explicit())restoreCurrentWeekSelection();
      const now=Date.now();
      if(now-lastForegroundRefreshAt<RESUME_REFRESH_COOLDOWN_MS){
        scheduleScoreRefresh();
        return;
      }
      lastForegroundRefreshAt=now;
      refreshInBackground({fullSeason:Date.now()-lastSeasonCheck>=SEASON_CACHE_TTL_MS});
    }

    async function bootstrapSchedule(){
      const cached=readSeasonScheduleCache();
      // Today refreshes NFL through its own daily request. Keep the season
      // available for local assignments, alerts and the widget.
      if(!ggNFLActive()){
        allGames=cached?.games||buildEmbeddedScheduleFallback();
        ensureSeasonalStreamingRights();
        return;
      }

      if(cached?.games?.length){
        lastSeasonCheck=cached.fresh?cached.savedAt:0;
        allGames=cached.games;
        ensureSeasonalStreamingRights();
        renderSchedule();
        scheduleScoreRefresh();
        // Never gate the first frame on a network request, even for stale data.
        if(navigator.onLine!==false){
          void (cached.fresh?refreshCurrentWeekState():refreshFullSeasonSchedule()).catch(()=>{});
        }
        return;
      }

      ggFilterLoading(true);
      const refreshed=navigator.onLine!==false && await refreshFullSeasonSchedule();
      if(!refreshed){
        // Keep the fallback in memory only. A bundled snapshot must never
        // overwrite a fresher device cache or masquerade as network-fetched data.
        allGames=buildEmbeddedScheduleFallback();
        ensureSeasonalStreamingRights();
        if(ggNFLActive()){renderSchedule();showToast("Using the built-in 2026 schedule")}
      }
      scheduleScoreRefresh();
      ensureSeasonalStreamingRights();
    }

    function scheduleLiveRefresh(){
      // Compatibility shim: optimized current-week scheduler owns polling now.
      scheduleScoreRefresh();
    }
    updatePlatformUi();
    updateHeaderOffset();

    window.addEventListener(
      "resize",
      updateHeaderOffset
    );
    // Week chips and safe-area layout can change the fixed header after first
    // paint. Track its actual height instead of relying on a stale fallback.
    if(typeof ResizeObserver!=="undefined"){
      const headerNode=document.querySelector(".app-header");
      // WKWebView can apply the safe-area padding after the first layout.
      // A content-box observer misses changes to padding alone.
      if(headerNode)new ResizeObserver(updateHeaderOffset).observe(headerNode,{box:"border-box"});
    }


    weekPrevBtnEl?.addEventListener("click",()=>scrollWeekTimeline(-1));
    weekNextBtnEl?.addEventListener("click",()=>scrollWeekTimeline(1));
    initSortControls();
    initSettingsControls();
    initWaiverReminderSettings();

    window.addEventListener("gridironGuideNativeResume",handleNativeResume);
    window.addEventListener("online",()=>{
      refreshInBackground({fullSeason:!readSeasonScheduleCache()?.fresh});
    });
    document.addEventListener("visibilitychange",()=>{
      if(document.visibilityState==="visible")handleNativeResume();
    });

    async function refreshVisibleFantasyOnDemand(){
      if(sortMode==="final" && resultsSubview==="fantasy"){
        if(weeklyFantasyMode==="waivers")await loadWaivers({force:true});
        else await loadWeeklyFantasy({force:true});
        return;
      }
      const games=getDisplayGames();
      if(games.length)await hydrateFantasyBlocks(games,{force:true});
    }
    const refreshBtnEl=document.querySelector("#refreshBtn");
    const MANUAL_REFRESH_COOLDOWN_MS=2000;
    let manualRefreshCooldownUntil=0;
    let manualRefreshResetTimer=null;

    refreshBtnEl?.addEventListener("click",async()=>{
      if(!ggNFLActive())return;
      const now=Date.now();
      if(refreshBtnEl.disabled || now<manualRefreshCooldownUntil)return;

      if(manualRefreshResetTimer){
        clearTimeout(manualRefreshResetTimer);
        manualRefreshResetTimer=null;
      }

      refreshBtnEl.disabled=true;
      refreshBtnEl.setAttribute("aria-busy","true");
      showToast("Updating game data");
      syncLocalCoverage();

      try{
        if(!await refreshFullSeasonSchedule({manual:true}))await refreshCurrentWeekState();
        await refreshVisibleFantasyOnDemand();
        lastForegroundRefreshAt=Date.now();
      }finally{
        // Keep a short post-request cooldown so rapid taps cannot immediately
        // start another network request as soon as the first one completes.
        manualRefreshCooldownUntil=Date.now()+MANUAL_REFRESH_COOLDOWN_MS;
        refreshBtnEl.removeAttribute("aria-busy");
        manualRefreshResetTimer=setTimeout(()=>{
          refreshBtnEl.disabled=false;
          manualRefreshResetTimer=null;
        },MANUAL_REFRESH_COOLDOWN_MS);
      }
    });

    // Start with cached schedule/UI first. Location is intentionally user-initiated
    // from Settings -> Use location; cold launch never requests GPS permission.
    const finishNflCounts=ggDiscovery.begin("nfl","published");

    bootstrapSchedule().finally(()=>{
      ggRevealSchedule();
      finishNflCounts();
      if(!ggNFLActive())return;
      ggFilterLoading(false);
      const menu=document.getElementById("previewWeekMenu");
      if(!menu.hidden&&menu.querySelector("[data-count-loading]")){
        if(!allGames.length){menu.textContent="Schedule unavailable";return}
        menu.hidden=true;
        openDashboardPicker("week");
        const active=menu.querySelector(".active");
        if(active)menu.scrollTop=active.offsetTop-menu.clientHeight/2+active.offsetHeight/2;
      }
    });
    let coverageRequest=null;
    function syncLocalCoverage(){
      if(navigator.onLine===false||coverageRequest)return;
      const before=weeklyCoverageFingerprint(weeklyCoverageData);
      coverageRequest=refreshWeeklyCoverageData(true).then(payload=>{
        if(!ggNFLActive()||!allGames.length||weeklyCoverageFingerprint(payload)===before)return;
        if(sortMode==="kickoff"&&gamesSubview==="local")renderSchedule();
        else{
          updateLocalBadgesInPlace();
          const counts=dashboardCounts();
          syncGamesSubviewControls(counts);
          updatePreviewCounts(counts);
        }
      }).finally(()=>{coverageRequest=null});
    }
    syncLocalCoverage();
    window.addEventListener("online",syncLocalCoverage);
  
