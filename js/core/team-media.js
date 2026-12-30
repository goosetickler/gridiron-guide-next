// Shared broadcast classification and provider selection for team sports.
function ggBroadcastType(p){return p.network==="League Pass"?"pass":p.regional?"regional":"national"}
function ggTeamSportProviders(league,g){return league==="nba"?ggNbaProviders(g):league==="nhl"?ggNhlWatchChoices(g,ggNhlProviders(g)):ggSoccerProviders(g)}
function ggTeamSportRadio(league,g){return league==="cfb"?ggCfbRadio(g):league==="nba"?ggNbaRadioOptions(g):league==="nhl"?ggNhlRadioOptions(g):league==="mls"||league==="epl"?ggSoccerRadio(league,g):league==="f1"?[{label:"XM F1",detail:"Channel 835 / subscription; session coverage varies",url:"https://www.siriusxm.com/channels/f1-on-siriusxm"}]:[]}
// The same network name can carry different home and away rights.
const ggNhlLocalGuide = "https://www.nhl.com/info/watch-nhl-zipcode-blackout-lookup";
const ggNhlNationalGuide = "https://www.nhl.com/info/how-to-watch-and-stream-nhl-games";
const ggNhlMarketLinks = {
  NSH: "https://www.predstv.com/",
  FLA: "https://www.panthersplus.tv/",
  VGK: "https://www.knighttimeplus.com/"
};
const ggNhlPrimeLinks = {
  DAL: "https://www.amazon.com/stars",
  ANA: "https://www.amazon.com/gp/video/tournament/amzn1.dv.icid.2fa670e7-cd67-464a-add3-57366dcf66dc",
  SEA: "https://www.amazon.com/gp/video/tournament/amzn1.dv.icid.c9b87819-db35-4687-8c76-2a7f606eb7e0"
};
function ggNhlLocalUrl(n, feed, g) {
  const home = g.homeAbbr || g.home;
  const away = g.awayAbbr || g.away;
  const team = feed.market === "H" ? home : feed.market === "A" ? away : null;
  function marketLink(links, fallback) {
    if (feed.market) return links[team] || fallback;
    const candidates = [home, away].filter(id => links[id]);
    return candidates.length === 1 ? links[candidates[0]] : fallback;
  }
  switch (n.toUpperCase()) {
    case "SCRIPPS": case "SCRIPPS SPORTS":
      return marketLink(ggNhlMarketLinks, ggNhlLocalGuide);
    case "PRIME": case "PRIME VIDEO":
      return marketLink(ggNhlPrimeLinks, "https://www.primevideo.com/");
    case "DSN": return "https://www.mlb.com/tv/dsn";
    case "BN+": case "STLNHL": return "https://www.amazon.com/gp/video/channel/36534263-ac3b-cea8-3aa3-ce9724e31db1";
    case "HHN": case "CARNHL": return "https://www.amazon.com/gp/video/channel/17edab23-eb9f-95f2-999a-31e09e70f7d3";
    case "WILD+": case "MINNHL": return "https://www.amazon.com/gp/video/channel/ec2deb26-0439-615e-dd7f-b728e04d1afa";
    case "CBJHN": case "CBJNHL": return "https://www.amazon.com/gp/video/tournament/amzn1.dv.icid.6d8e178a-9a97-4f44-af4d-a76a694f9429";
    case "ABTV": return "https://www.dazn.com/en-US/welcome/los-angeles-kings";
    case "CHSN": return "https://www.chsn.com/schedule";
    case "MNMT": case "MNMT2": case "MONUMENTAL": return "https://www.monumentalsportsnetwork.com/capitals";
    case "SN-PIT": return "https://watch.sportsnetpittsburgh.com/";
    case "MAMMOTH+": case "UTAH16": case "UTAH 16": return "https://utahmammothplus.com/";
    case "THE SPOT": return "https://www.tblightning.tv/";
    case "ALT": case "ALT2": return "https://www.altitudeplus.com/";
    case "FOXLA+": case "KTTV": case "KCOP": return "https://www.nhl.com/ducks/info/where-to-watch";
    case "KONG": case "KING": return "https://www.nhl.com/kraken/fans/broadcast-schedule";
    case "KDFI": case "KDFW 4": return "https://www.nhl.com/stars/multimedia/broadcast";
    case "KUSA": case "KTVD": return "https://www.nhl.com/avalanche/fans/how-to-watch";
    case "KSTP": return "https://www.nhl.com/wild/info/broadcast";
    case "WWHO": return "https://www.nhl.com/bluejackets/multimedia/tv-broadcast";
    case "WRAL": return "https://www.nhl.com/hurricanes/team/broadcast-info/";
    case "ABC32": return "https://www.nhl.com/blues/fans/where-to-watch";
    case "NBC SPORTS PHILADELPHIA": case "NBCSP":
    case "NBC SPORTS CALIFORNIA": case "NBCSCA": return "https://www.nbcsports.com/watch/schedule";
    case "TVAS": case "TVAS2": return "https://www.tvasports.ca/hockey/lnh";
    case "RDS": case "RDSI": case "RDS2": return "https://www.rds.ca/";
    case "SN+": case "SN360": case "SNO": return "https://watch.sportsnet.ca/";
    default: return "";
  }
}
// Rank Watch choices only. Leave schedule metadata and regional filters intact.
// These are core TV markets, not a blackout or entitlement database. Unknown
// markets and markets near another team's territory keep the published feeds.
const ggNhlEspnHub = "https://www.espn.com/watch/catalog/1a5f0227-a13e-396c-8cea-8961bc288666/nhl";
const ggNhlCoreMarkets = [
  [/^san diego\b/, "ANA LAK", "VGK"],
  [/^(los angeles|san bernardino)\b/, "ANA LAK", "VGK"],
  [/^(san francisco|oakland|san jose|sacramento|monterey)\b/, "SJS", "VGK ANA LAK"],
  [/^philadelphia\b/, "PHI", "NJ NYR NYI PIT WSH"],
  [/^new york\b/, "NYR NYI NJ", "PHI BUF BOS"],
  [/^buffalo\b/, "BUF", "NYR NYI NJ PIT"],
  [/^pittsburgh\b/, "PIT", "BUF PHI CBJ"],
  [/^boston\b/, "BOS", "NYR NYI NJ"],
  [/^(washington|baltimore)\b/, "WSH", "PHI PIT"],
  [/^detroit\b/, "DET", "CBJ"],
  [/^columbus\b/, "CBJ", "PIT DET"],
  [/^chicago\b/, "CHI", "STL MIN"],
  [/^st\.? louis\b/, "STL", "CHI NSH"],
  [/^minneapolis\b/, "MIN", "CHI"],
  [/^denver\b/, "COL", "UTA"],
  [/^salt lake city\b/, "UTA", "COL VGK"],
  [/^las vegas\b/, "VGK", "ANA LAK SJS UTA"],
  [/^seattle\b/, "SEA", ""],
  [/^dallas\b/, "DAL", ""],
  [/^nashville\b/, "NSH", "STL CAR"],
  [/^raleigh\b/, "CAR", "NSH WSH"],
  [/^tampa\b/, "TB", "FLA"],
  [/^miami\b/, "FLA", "TB"]
];
function ggNhlViewerMarket(){
  try {
    const saved=localStorage.getItem("gridironGuide.directv.market.v1");
    const source=localStorage.getItem("gridironGuide.directv.marketSource.v1")||"";
    const zip=localStorage.getItem("gridironGuide.directv.zip.v3")||"";
    if (/^location/i.test(source)) return saved||"";
    // Use a few unambiguous urban ZIPs while the normal market lookup resolves.
    if (/^\d{5}$/.test(zip)) {
      const city=({"921":"San Diego","920":"San Diego","941":"San Francisco","951":"San Jose","191":"Philadelphia"})[zip.slice(0,3)];
      if(city)return city;
      if(source.startsWith("ZIP ")&&!source.startsWith("ZIP "+zip))return "";
    }
    return saved||"";
  } catch {return ""}
}
function ggNhlWatchChoices(g,list){
  if(!list.length || typeof document==="undefined")return list;
  const market=ggNhlViewerMarket().trim().toLowerCase();
  const region=ggNhlCoreMarkets.find(([pattern])=>pattern.test(market));
  const normalize=id=>({SJS:"SJ",NJD:"NJ",TBL:"TB",WAS:"WSH",LAK:"LA",VEG:"VGK",UTAH:"UTA",MON:"MTL"})[id]||id;
  const teams=[g.homeAbbr||g.home,g.awayAbbr||g.away].map(normalize);
  const local=region?region[1].split(" ").map(normalize):[];
  const nearby=(region?.[2]||"").split(" ").map(normalize);
  const enabled=key=>document.querySelector('[data-provider="'+key+'"]')?.classList.contains("active");
  const preferred=document.getElementById("preferredProvider")?.value;
  const options=[];
  const national=list.some(p=>!p.regional);
  const nbcCalifornia=/^(NBCSCA|NBC SPORTS CALIFORNIA)$/;
  const nbcPhilly=/^(NBCSP|NBC SPORTS PHILADELPHIA)$/;
  const partners={
    "FOXLA+":"ANA",KTTV:"ANA",KCOP:"ANA",KING:"SEA",KONG:"SEA",KDFI:"DAL","KDFW 4":"DAL",
    KSTP:"WILD+",WWHO:"CBJHN",WRAL:"HHN",ABC32:"BN+",KUSA:"ALT",KTVD:"ALT"
  };
  for(const p of list){
    const n=p.label.toUpperCase();
    const feed=g.nhlFeeds?.find(f=>f.network.trim().toUpperCase()===n);
    const team=feed?.market==="H"?teams[0]:feed?.market==="A"?teams[1]:
      nbcCalifornia.test(n)?"SJ":nbcPhilly.test(n)?"PHI":null;
    const here=!!team&&local.includes(team);
    const add=(item,key="",priority=0)=>{
      const active=key&&enabled(key);
      const score=(p.regional?0:100)+(here?30:0)+(active&&preferred===key?15:0)+
        (key&&!active?-10:0)+priority;
      options.push({item,score});
    };
    if(p.regional && here && (nbcCalifornia.test(n)||nbcPhilly.test(n)) && enabled("peacock")){
      add({...p,label:"Peacock",url:"https://www.peacocktv.com/watch/sports"},"peacock",3);
    }
    const partner=partners[n];
    if(partner){
      const prime=ggNhlPrimeLinks[partner];
      const url=prime||ggNhlLocalUrl(partner,{},g);
      if(url&&(!url.includes("amazon.com/")||enabled("prime"))){
        add({...p,label:prime?"Prime Video":({KSTP:"Wild+",WWHO:"CBJHN",WRAL:"HHN",ABC32:"BN+"})[n]||"Altitude+",url},
          url.includes("amazon.com/")?"prime":"",2);
      }
    }
    const key=/amazon\.com\/|primevideo\.com\//.test(p.url)?"prime":
      /^ESPN/.test(n)?"espn":n==="HULU"?"hulu":n==="HBO MAX"?"hbomax":"";
    add(p,key,p.url.startsWith("https://www.nhl.com/")&&p.regional?-5:0);
  }
  // Only suggest out-of-market coverage for regional US games. A national
  // telecast, either local team or an uncertain adjacent market rules it out.
  if(region&&!national&&enabled("espn")&&teams.every(t=>t&&!local.includes(t)&&!nearby.includes(t))&&
     (g.nhlFeeds?.some(f=>f.country==="US"&&["H","A"].includes(f.market)) ||
      (!g.nhlFeeds && list.some(p=>nbcCalifornia.test(p.label.toUpperCase())||nbcPhilly.test(p.label.toUpperCase()))))){
    options.push({item:{label:"ESPN+",network:"ESPN+",url:ggNhlEspnHub,regional:true},score:50});
  }
  const seen=new Set();
  return options.sort((a,b)=>b.score-a.score).map(x=>x.item).filter(p=>{
    if(seen.has(p.url) && (p.url.includes("amazon.com/")||p.url.includes("altitudeplus.com/")))return false;
    seen.add(p.url);return true;
  });
}

function ggNhlProviders(g){const out=new Map();for(const feed of (g.nhlFeeds|| (g.broadcasts||[]).map(network=>({network})))){const n=feed.network.trim();let label=n,url="",regional=false;
const local=ggNhlLocalUrl(n,feed,g);
const direct=globalThis.ggBundles?.channel?.(n);
if(direct){label=direct.label;url=direct.url}
else if(local){url=local;regional=true}
else if(/^(NHLN|NHL Network)$/i.test(n)){label="NHL Network";url="https://www.nhl.com/nhl-network/game-schedule"}
else if(/^HBO MAX$/i.test(n)){label="HBO Max";url="https://www.hbomax.com/"}
else if(/^Disney\+$/i.test(n)){url="https://www.disneyplus.com/"}
else if(/^ESPN\+$/i.test(n)){url=ggNhlEspnHub}
else if(/^(ESPN|ESPN2|ABC)$/i.test(n))url="https://www.espn.com/watch/";
else if(/^(TNT|TBS|truTV)$/i.test(n))url="https://www.hbomax.com/";
else if(/^Hulu$/i.test(n))url="https://www.hulu.com/";
else if(/fan.?duel|^FDSN/i.test(n)){url="https://www.fanduelsportsnetwork.com/";regional=true}
else if(/^MSG|Gotham/i.test(n)){url="https://www.dazn.com/en-US/home";regional=true}
else if(/NBC Sports|^NBCS/i.test(n)){url="https://www.nbcsports.com/watch/schedule";regional=true}
else if(/Altitude|^ALT$/i.test(n)){url="https://www.altitudeplus.com/";regional=true}
else if(/^NESN/i.test(n)){url="https://watch.nesn.com/";regional=true}
else if(/Sportsnet|^SN[0-9WEP]?$/i.test(n)){url="https://watch.sportsnet.ca/";regional=true}
else if(/^TSN/i.test(n)){url="https://www.tsn.ca/";regional=true}
else if(/^(Victory\+|Victory Plus)$/i.test(n)){url="https://victoryplus.com/";regional=true}
else if(/^(KCAL|ROOT Sports)$/i.test(n)){url=ggNhlLocalGuide;regional=true}
if(feed.market){regional=feed.market!=="N";if(!url)url=regional?ggNhlLocalGuide:ggNhlNationalGuide;}if(url){const key=label.toUpperCase();const prior=out.get(key);out.set(key,{label,network:label,url,regional:prior?prior.regional&&regional:regional});}}return [...out.values()].sort((a,b)=>Number(a.regional)-Number(b.regional))}

// Free station directories and official streams; no guarantee of match-level rights.
function ggSoccerRadio(league,g){
 const options=[];
 const add=(label,detail,url,abbr)=>options.push({label,detail,url,league,abbr,colors:[]});
 if(league==="mls"){
 add("Radio.net","Free · MLS match radio directory; availability varies","https://www.radio.net/sport/mls");
 if([g?.homeAbbr,g?.awayAbbr].some(x=>["SJ","SJE"].includes(String(x).toUpperCase()))){
 add("KSFO 810","Free · San Jose English radio; selected matches","https://www.ksfo.com/","SJ");
 add("La Kaliente 1370","Free · San Jose Spanish radio","https://lakaliente1370am.com/","SJ");
 }
 }else{
 add("Radio.net","Free · Premier League match radio directory; regional restrictions","https://www.radio.net/sport/premier-league");
 add("talkSPORT","Free · selected matches; regional restrictions","https://www.radio.net/s/talksport");
 add("BBC 5 Live","Free · selected matches; UK rights restrictions","https://www.bbc.co.uk/5live");
 }
 add("XM FC","Subscription · soccer schedule; match coverage varies","https://www.siriusxm.com/sports/soccer");
 return options;
}

let ggNhlOfficialCache=null,ggNhlOfficialAt=0,ggNhlOfficialPending=null;
async function ggNhlOfficialGames(request){
 if(ggNhlOfficialCache&&Date.now()-ggNhlOfficialAt<3600000)return ggNhlOfficialCache;
 if(ggNhlOfficialPending)return ggNhlOfficialPending;
 ggNhlOfficialPending=(async()=>{try{const j=await ggHostedFeed("nhl-broadcasts");if(j.version!==1||!Array.isArray(j.games)||!Number.isFinite(Date.parse(j.generatedAt))||Date.now()-Date.parse(j.generatedAt)>7*86400000)return [];ggNhlOfficialCache=j.games;ggNhlOfficialAt=Date.now();return j.games}catch{return []}finally{ggNhlOfficialPending=null}})();return ggNhlOfficialPending;
}
function ggNhlMergeOfficial(games,rows){
 const norm=x=>{const a=String(x||"").toUpperCase();return ({NJ:"NJD",LA:"LAK",SJ:"SJS",TB:"TBL",WSH:"WSH",WAS:"WSH",UTAH:"UTA",MON:"MTL",VEG:"VGK"})[a]||a};
 for(const g of games){const matches=rows.filter(r=>norm(r.home)===norm(g.homeAbbr)&&norm(r.away)===norm(g.awayAbbr)&&Math.abs(Date.parse(r.dateTime)-Date.parse(g.dateTime))<3*3600000);if(matches.length!==1)continue;const feeds=(matches[0].feeds||[]).filter(b=>b.country==="US"&&["N","H","A"].includes(b.market)&&typeof b.network==="string");if(!feeds.length)continue;g.nhlFeeds=feeds;g.network=ggNhlProviders(g)[0]?.network||g.network;}
}

function ggCfbShort(name,abbr){
 const aliases={"Mississippi State":"Miss St","Ohio State":"Ohio St","Michigan State":"Mich St","Florida State":"FSU","Penn State":"Penn St","Kansas State":"K-State","Oklahoma State":"OK State","Arizona State":"ASU","Iowa State":"Iowa St","Oregon State":"Oregon St","Washington State":"Wash St","North Carolina":"UNC","South Carolina":"S Carolina","North Carolina State":"NC State","West Virginia":"WVU","Virginia Tech":"Va Tech","Georgia Tech":"Ga Tech","Boston College":"BC","Notre Dame":"N Dame","Texas A&M":"Texas A&M","Texas Tech":"Tex Tech","Wake Forest":"Wake","Mississippi":"Ole Miss","Louisiana State":"LSU","Southern California":"USC","California":"Cal","Chattanooga":"Chatt","Connecticut":"UConn","Massachusetts":"UMass","San Diego State":"SDSU","Boise State":"Boise St","Miami (FL)":"Miami","Miami (OH)":"Miami OH"};
 return aliases[name]||(name.length>10&&abbr?abbr:name);
}
function ggCfbRadio(g){
 const sites={ALA:"https://rolltide.com",UGA:"https://georgiadogs.com",TEX:"https://texaslonghorns.com",OSU:"https://ohiostatebuckeyes.com",MICH:"https://mgoblue.com",ND:"https://fightingirish.com",ORE:"https://goducks.com",USC:"https://usctrojans.com",UCLA:"https://uclabruins.com",UTAH:"https://utahutes.com",BYU:"https://byucougars.com",TENN:"https://utsports.com",FLA:"https://floridagators.com",IOWA:"https://hawkeyesports.com",NEB:"https://huskers.com",OU:"https://soonersports.com",MISS:"https://olemisssports.com",MSST:"https://hailstate.com",LSU:"https://lsusports.net","TA&M":"https://12thman.com",TTU:"https://texastech.com",WASH:"https://gohuskies.com",IND:"https://iuhoosiers.com",MIA:"https://miamihurricanes.com",FSU:"https://seminoles.com",LOU:"https://gocards.com",MIZ:"https://mutigers.com",ARIZ:"https://arizonawildcats.com",HOU:"https://uhcougars.com",WAKE:"https://godeacs.com"};
 const out=[{label:"SiriusXM",detail:"Subscription · college football schedule",url:"https://www.siriusxm.com/sports/college-football"}];
 for(const side of ["away","home"]){const abbr=g[side+"Abbr"],name=g[side+"Team"];if(sites[abbr])out.push({league:"cfb",abbr,colors:[g[side+"Color"],g[side+"AltColor"]],label:ggCfbShort(name||abbr,abbr)+" Radio",detail:"Official school audio / availability varies",url:sites[abbr]});}
 out.push({label:"Radio.net",detail:"Free station directory · game rights vary",url:"https://www.radio.net/sport/college-football"});
 return out;
}

function ggNhlRadioOptions(g){
 const out=[{label:"SiriusXM",detail:"NHL schedule / subscription",url:"https://www.siriusxm.com/sports/nhl"},{label:"NHL Gamecenter",detail:"Game audio availability varies",url:"https://www.nhl.com/scores"}];
 for(const abbr of [g.awayAbbr,g.homeAbbr]){
  const id=({WAS:"WSH",NJD:"NJ",TBL:"TB",MON:"MTL"})[abbr]||abbr;
  const station=ggNhlStations[id];
  if(station)out.push({league:"nhl",abbr,label:station[0],url:station[1],detail:"Station player · game availability varies"});
 }
 return out;
}
const ggNhlStations={
  BOS:["Bruins 98.5 Sports Hub", "https://www.iheart.com/live/985-the-sports-hub-8808/"],
  BUF:["Sabres WGR 550", "https://www.iheart.com/live/sportsradio-550-wgr-10809/"],
  CGY:["Flames QR 770", "https://globalnews.ca/radio/qrcalgary/player/770chqr/"],
  CHI:["Blackhawks WGN 720", "https://www.nhl.com/blackhawks/news/chicago-blackhawks-live-radio-audio-stream-300199292"],
  DAL:["Stars The Ticket 1310", "https://www.iheart.com/live/1310-the-ticket-5524/"],
  DET:["Red Wings 97.1 The Ticket", "https://www.iheart.com/live/971-the-ticket-10827/"],
  EDM:["Oilers 880 CHED", "https://www.iheart.com/live/880-ched-10316/"],
  FLA:["Panthers WQAM 104.3", "https://www.iheart.com/live/1043-560-wqam-10922/"],
  MIN:["Wild KFAN 100.3", "https://www.iheart.com/live/kfan-fm-1003-1209/"],
  MTL:["Canadiens TSN 690", "https://www.iheart.com/live/tsn-690-7450/"],
  NJ:["Devils Devils Hockey Network", "https://www.nhl.com/devils/team/devils-hockey-network"],
  NYI:["Islanders WRHU 88.7", "https://www.hofstra.edu/academics/colleges-and-schools/communication/wrhu-radio/listen-live/"],
  NYR:["Rangers ESPN 880", "https://www.iheart.com/live/espn-880-7905/"],
  OTT:["Senators TSN 1200", "https://www.iheart.com/live/tsn-1200-7503/"],
  PHI:["Flyers 97.5 The Fanatic", "https://www.iheart.com/live/975-the-fanatic-5295/"],
  SEA:["Kraken 93.3 KJR", "https://www.iheart.com/live/sportsradio-933-kjr-2577/"],
  TB:["Lightning 102.5 The Bone", "https://www.theboneonline.com/help/listen-live-listen-1025-bone-now/IBK3QX2QBNHHBHQLFPLKJDOK5M/"],
  TOR:["Maple Leafs Sportsnet 590", "https://www.sportsnet.ca/590/"],
  WSH:["Capitals 106.7 The Fan", "https://www.iheart.com/live/1067-the-fan-11153/"]
};
