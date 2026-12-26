// Shared favorite selectors, independent of the currently selected sport.
(()=>{const key="gridironGuide.favoriteTeams.v1",read=()=>{try{return JSON.parse(localStorage.getItem(key)||"[]")}catch{return []}},host=document.getElementById("ggGlobalFavorites");if(!host)return;const leagues=["cfb","f1","mls","nba","nfl","nhl","epl","mma","tennis"];const bundled={mma:"EVENTS:All MMA events",tennis:"EVENTS:All tennis events","nba":"ATL:Atlanta Hawks|BOS:Boston Celtics|BKN:Brooklyn Nets|CHA:Charlotte Hornets|CHI:Chicago Bulls|CLE:Cleveland Cavaliers|DAL:Dallas Mavericks|DEN:Denver Nuggets|DET:Detroit Pistons|GS:Golden State Warriors|HOU:Houston Rockets|IND:Indiana Pacers|LAC:LA Clippers|LAL:Los Angeles Lakers|MEM:Memphis Grizzlies|MIA:Miami Heat|MIL:Milwaukee Bucks|MIN:Minnesota Timberwolves|NO:New Orleans Pelicans|NY:New York Knicks|OKC:Oklahoma City Thunder|ORL:Orlando Magic|PHI:Philadelphia 76ers|PHX:Phoenix Suns|POR:Portland Trail Blazers|SAC:Sacramento Kings|SA:San Antonio Spurs|TOR:Toronto Raptors|UTAH:Utah Jazz|WSH:Washington Wizards","nhl":"ANA:Anaheim Ducks|BOS:Boston Bruins|BUF:Buffalo Sabres|CGY:Calgary Flames|CAR:Carolina Hurricanes|CHI:Chicago Blackhawks|COL:Colorado Avalanche|CBJ:Columbus Blue Jackets|DAL:Dallas Stars|DET:Detroit Red Wings|EDM:Edmonton Oilers|FLA:Florida Panthers|LA:Los Angeles Kings|MIN:Minnesota Wild|MTL:Montreal Canadiens|NSH:Nashville Predators|NJ:New Jersey Devils|NYI:New York Islanders|NYR:New York Rangers|OTT:Ottawa Senators|PHI:Philadelphia Flyers|PIT:Pittsburgh Penguins|SJ:San Jose Sharks|SEA:Seattle Kraken|STL:St. Louis Blues|TB:Tampa Bay Lightning|TOR:Toronto Maple Leafs|UTA:Utah Mammoth|VAN:Vancouver Canucks|VGK:Vegas Golden Knights|WSH:Washington Capitals|WPG:Winnipeg Jets","mls":"ATL:Atlanta United|ATX:Austin FC|CLT:Charlotte FC|CHI:Chicago Fire|CIN:FC Cincinnati|COL:Colorado Rapids|CLB:Columbus Crew|DAL:FC Dallas|DC:D.C. United|HOU:Houston Dynamo|SKC:Sporting Kansas City|LA:LA Galaxy|LAFC:Los Angeles FC|MIA:Inter Miami|MIN:Minnesota United|MTL:CF Montréal|NSH:Nashville SC|NE:New England Revolution|NYC:New York City FC|RBNY:New York Red Bulls|ORL:Orlando City|PHI:Philadelphia Union|POR:Portland Timbers|RSL:Real Salt Lake|SD:San Diego FC|SJ:San Jose Earthquakes|SEA:Seattle Sounders|STL:St. Louis City|TOR:Toronto FC|VAN:Vancouver Whitecaps","epl":"ARS:Arsenal|AVL:Aston Villa|BOU:Bournemouth|BRE:Brentford|BHA:Brighton|CHE:Chelsea|CRY:Crystal Palace|EVE:Everton|FUL:Fulham|LEE:Leeds United|LIV:Liverpool|MNC:Manchester City|MAN:Manchester United|NEW:Newcastle United|NFO:Nottingham Forest|SUN:Sunderland|TOT:Tottenham Hotspur|WHU:West Ham United|WOL:Wolverhampton Wanderers|BUR:Burnley","cfb":"ALA:Alabama|UGA:Georgia|OSU:Ohio State|MICH:Michigan|PSU:Penn State|ORE:Oregon|TEX:Texas|TA&M:Texas A&M|LSU:LSU|ND:Notre Dame|USC:USC|CLEM:Clemson|FSU:Florida State|MIA:Miami|FLA:Florida|TENN:Tennessee|OU:Oklahoma|MISS:Ole Miss|AUB:Auburn|SDSU:San Diego State|BOIS:Boise State|BYU:BYU|UTAH:Utah|ASU:Arizona State|ARIZ:Arizona|TTU:Texas Tech|TCU:TCU|KSU:Kansas State|ISU:Iowa State|IOWA:Iowa|WIS:Wisconsin|NEB:Nebraska|IND:Indiana|ILL:Illinois|MSU:Michigan State|WASH:Washington|UCLA:UCLA|UNC:North Carolina|DUKE:Duke|SMU:SMU|PITT:Pittsburgh|LOU:Louisville|VT:Virginia Tech|GT:Georgia Tech|SC:South Carolina|ARK:Arkansas|MIZ:Missouri|UK:Kentucky|VAN:Vanderbilt|MISSST:Mississippi State","f1":"MCLAREN:McLaren|FERRARI:Ferrari|MERCEDES:Mercedes|RED_BULL:Red Bull Racing|ASTON_MARTIN:Aston Martin|ALPINE:Alpine|HAAS:Haas|WILLIAMS:Williams|RB:Racing Bulls|AUDI:Audi|CADILLAC:Cadillac","nfl":"ARI:Arizona Cardinals|ATL:Atlanta Falcons|BAL:Baltimore Ravens|BUF:Buffalo Bills|CAR:Carolina Panthers|CHI:Chicago Bears|CIN:Cincinnati Bengals|CLE:Cleveland Browns|DAL:Dallas Cowboys|DEN:Denver Broncos|DET:Detroit Lions|GB:Green Bay Packers|HOU:Houston Texans|IND:Indianapolis Colts|JAX:Jacksonville Jaguars|KC:Kansas City Chiefs|LV:Las Vegas Raiders|LAC:Los Angeles Chargers|LAR:Los Angeles Rams|MIA:Miami Dolphins|MIN:Minnesota Vikings|NE:New England Patriots|NO:New Orleans Saints|NYG:New York Giants|NYJ:New York Jets|PHI:Philadelphia Eagles|PIT:Pittsburgh Steelers|SEA:Seattle Seahawks|SF:San Francisco 49ers|TB:Tampa Bay Buccaneers|TEN:Tennessee Titans|WSH:Washington Commanders"};const fallback=id=>(bundled[id]||"").split("|").filter(Boolean).map(x=>{const [id,name]=x.split(":");return {id,name}}).sort((a,b)=>a.name.localeCompare(b.name));const cache=new Map();let notify=()=>{};window.ggFavoriteChanged=fn=>notify=fn;window.ggIsFavorite=(league,id)=>read().some(t=>t.league===league.toUpperCase()&&t.id===String(id||"").toUpperCase());
// Only the scheduled collector contacts AcesAPI. Keep a bundled list for offline installs.
let topPlayers={
  "date": "2026-12-17",
  "ATP": [
    "Alexander Zverev",
    "Jannik Sinner",
    "Carlos Alcaraz",
    "Ben Shelton",
    "Daniil Medvedev",
    "Arthur Fils",
    "Flavio Cobolli",
    "Frances Tiafoe",
    "Taylor Fritz",
    "Rafael Jodar"
  ],
  "WTA": [
    "Elena Rybakina",
    "Mirra Andreeva",
    "Aryna Sabalenka",
    "Coco Gauff",
    "Jessica Pegula",
    "Elina Svitolina",
    "Linda Noskova",
    "Karolina Muchova",
    "Iga Swiatek",
    "Marta Kostyuk"
  ]
};
const rankingLabel=()=> "ATP and WTA top 10 · AcesAPI · "+new Date(topPlayers.date+"T12:00:00").toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"});
let rankingRequest;
async function loadRankings(){
 const cacheKey="gg.tennis.top10.v1";
 function accept(data){
   if(!/^\d{4}-\d{2}-\d{2}$/.test(data?.date)||data.date<topPlayers.date)return false;
   if(!["ATP","WTA"].every(t=>Array.isArray(data[t])&&data[t].length===10&&data[t].every(n=>typeof n==="string"&&n.trim())))return false;
   topPlayers=data;
   return true;
 }
 try{
   const cached=JSON.parse(localStorage.getItem(cacheKey));
   if(accept(cached?.data)&&Date.now()-cached.at<86400000)return;
 }catch{}
 if(!navigator.onLine)return;
 try{
   const url=location.protocol==="file:"?"https://raw.githubusercontent.com/goosetickler/gridiron-guide-next/main/data/tennis-favorites.json":"./data/tennis-favorites.json";
   const response=await fetch(url,{cache:"no-cache",signal:AbortSignal.timeout(5000)});
   if(response.ok&&accept(await response.json()))localStorage.setItem(cacheKey,JSON.stringify({at:Date.now(),data:topPlayers}));
 }catch{} // Keep the latest usable list.
}
const normalize=value=>String(value||"").normalize("NFD").replace(/\p{M}/gu,"").toUpperCase().replace(/[^\p{L}\p{N}]/gu,"");
const athleteId=name=>"PERSON_"+normalize(name);
function participants(row){
 const names=(row.players||[]).map(p=>p.name).filter(Boolean);
 return (names.length?names:String(row.name||"").split(/\s+vs\.?\s+/i))
   .filter(n=>n&&!/\b(TBD|TBA)\b/i.test(n));
}
function athleteOptions(id,games){
 const options=new Map();
 function add(name,detail){
   const key=athleteId(name);
   if(!options.has(key))options.set(key,{id:key,name,detail});
 }
 if(id==="tennis"){
   for(const [tour,names] of [["ATP",topPlayers.ATP],["WTA",topPlayers.WTA]])
     names.forEach((name,i)=>add(name,tour+" #"+(i+1)));
 }else{
   // Main bouts come last in the event feed. Include headliners before undercards.
   const cards=games.filter(g=>ggRemaining(g,id)&&Date.parse(g.dateTime)>Date.now()-12*3600000)
     .sort((a,b)=>Date.parse(a.dateTime)-Date.parse(b.dateTime)).map(g=>[...(g.fights||[])].reverse());
   for(const card of cards)for(const name of participants(card[0]||{}))if(options.size<20)add(name);
   for(const fight of cards.flat())for(const name of participants(fight))if(options.size<20)add(name);
 }
 for(const t of read())if(t.league===id.toUpperCase()&&t.id.startsWith("PERSON_"))add(t.name);
 return [...fallback(id),...options.values()];
}
window.ggFavoriteAthletes=(id,g,favorites=read())=>{
 const selected=favorites.filter(t=>t.league===id.toUpperCase()&&t.id.startsWith("PERSON_"));
 if(!selected.length)return [];
 const names=new Set();
 for(const row of (id==="tennis"?g.matches:g.fights)||[]){
   if(!ggRemaining(row,id)||row.result||/^(final|completed)\b/i.test(row.detail||""))continue;
   for(const name of participants(row))names.add(athleteId(name));
 }
 return selected.filter(t=>names.has(t.id)).map(t=>t.name);
};
window.ggFavoriteEvent=(id,g,favorites=read())=>{
 if(!ggRemaining(g,id))return false;
 if(favorites.some(t=>t.league===id.toUpperCase()&&(id==="f1"||t.id==="EVENTS"||[g.homeAbbr,g.awayAbbr].includes(t.id))))return true;
 return (id==="tennis"||id==="mma")&&ggFavoriteAthletes(id,g,favorites).length>0;
};
window.ggFavoritePrompt=id=>{
 const chosen=read().some(t=>!id||t.league===id.toUpperCase());
 const events=id==="mma"||id==="tennis";
 const text=chosen?"No favorites scheduled for this date range.":events?(id==="mma"?"Choose your favorite fighters":"Choose your favorite players"):"Choose your favorite teams";
 return '<div class="gg-pick"><strong>'+text+'</strong><button type="button" data-pick-favorites="'+(id||"")+'">'+(chosen?"Manage Favorites":"Add Favorites")+'</button></div>';
};
// Keep the shortcut outside the schedule so live card updates preserve it.
const shortcut=document.createElement("button");
shortcut.type="button";
shortcut.className="gg-add-favorites";
shortcut.dataset.pickFavorites=window.ggToday?"":window.ggSelectedLeague;
shortcut.textContent="+ Add Favorites";
document.getElementById("schedule").after(shortcut);
document.addEventListener("click",event=>{
 const pick=event.target.closest("[data-pick-favorites]");
 if(!pick)return;
 document.getElementById("settingsBtn").click();
 const section=host.querySelector('[data-sport="'+pick.dataset.pickFavorites+'"]');
 if(section)section.open=true;
 requestAnimationFrame(()=>{
   const target=section||host;
   target.scrollIntoView({block:"center"});
   target.querySelector("summary")?.focus({preventScroll:true});
 });
});
function save(rows){localStorage.setItem(key,JSON.stringify(rows));notify();}async function teams(id){if(id==="tennis"){
  await (rankingRequest??=loadRankings());
  return athleteOptions(id,[]);
}
if(id==="mma")return athleteOptions(id,await ggEventSchedule(id,async url=>{const response=await fetch(url);if(!response.ok)throw Error("Schedule unavailable");return response.json()}).catch(()=>[]));
if(cache.has(id))return cache.get(id);if(id==="f1"){
  const feed=await ggF1Snapshot();
  return feed.constructors.map(t=>({id:t.name.toUpperCase().replace(/ /g,"_"),name:t.name})).sort((a,b)=>a.name.localeCompare(b.name));
}const url=GG_LEAGUES[id].teams+"?limit=500";const res=await fetch(url,{signal:typeof AbortSignal.timeout==="function"?AbortSignal.timeout(12000):undefined});if(!res.ok)throw Error("Teams unavailable");const raw=await res.json();const rows=(raw.sports?.[0]?.leagues?.[0]?.teams||[]).map(x=>x.team).filter(t=>t?.abbreviation).map(t=>({id:t.abbreviation.toUpperCase(),name:t.displayName||t.name}));if(!rows.length)throw Error("No teams");cache.set(id,rows.sort((a,b)=>a.name.localeCompare(b.name)));return cache.get(id);}
for(const id of leagues){const d=document.createElement("details");d.className="gg-favorite-league";d.dataset.sport=id;const title=document.createElement("summary");title.textContent=GG_LEAGUES[id].label;d.append(title);const search=document.createElement("input");search.type="search";search.placeholder="Find a team…";search.className="favorite-team-select";search.setAttribute("aria-label","Find "+GG_LEAGUES[id].label+" team");const list=document.createElement("div");list.className="gg-favorite-options";if(["mma","tennis"].includes(id)){
 const noun=id==="mma"?"fighter":"player";
 search.placeholder="Find a "+noun+"…";
 search.setAttribute("aria-label",search.placeholder);
 const note=document.createElement("p");
 note.className="settings-hint";
 note.textContent=id==="mma"?"Featured fighters from upcoming cards":rankingLabel();
 d.append(note);
}d.append(search,list);host.append(d);let rows=id==="tennis"?athleteOptions(id,[]):fallback(id);function refresh(){const q=search.value.trim().toLowerCase();list.replaceChildren();for(const t of rows.filter(t=>t.name.toLowerCase().includes(q)||(t.detail||"").toLowerCase().includes(q)||(normalize(q)&&normalize(t.name).includes(normalize(q))))){const b=document.createElement("button");b.type="button";b.className="gg-favorite-option";const active=window.ggIsFavorite(id,t.id);b.setAttribute("aria-pressed",String(active));b.textContent=t.name;
 if(t.detail){
   const detail=document.createElement("small");
   detail.style.marginLeft="auto";
   detail.textContent=t.detail;
   b.append(detail);
 }const mark=document.createElement("span");mark.textContent=active?"✓":"+";mark.setAttribute("aria-hidden","true");b.append(mark);b.onclick=()=>{const current=read();save(active?current.filter(x=>!(x.league===id.toUpperCase()&&x.id===t.id)):[...current,{id:t.id,name:t.name,league:id.toUpperCase()}]);refresh();const next=[...list.children].find(x=>x.firstChild?.textContent===t.name);next?.focus({preventScroll:true})};list.append(b)}}search.oninput=refresh;refresh();d.addEventListener("toggle",async()=>{if(!d.open)return;for(const other of host.querySelectorAll("details"))if(other!==d)other.open=false;try{rows=await teams(id);if(id==="tennis")d.querySelector(".settings-hint").textContent=rankingLabel();refresh()}catch{}});}
})();