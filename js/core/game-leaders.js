function ggFootballLeaderIdentity(player, escape) {
 const pill = player.position ? '<span class="fantasy-tag">'+escape(player.position)+'</span>' : '';
 const name=String(player.name||"").trim();
 const short=name.replace(/^(\S)\S+\s+/u,"$1. ");
 const text=name.length>11&&short!==name
   ? '<span class="'+(name.length>15?'gg-leader-long':'gg-leader-full')+'">'+escape(name)+'</span><span class="gg-leader-short">'+escape(short)+'</span>'
   : escape(name);
 return '<div class="gg-leader-identity">'+pill+'<div class="fantasy-player-name" aria-label="'+escape(name)+'" title="'+escape(name)+'">'+text+'</div></div>';
}
// The college box score can omit positions even when the roster provides them.
const ggCollegeRosters=new Map();
function ggCollegeRoster(teamId){
 const key=String(teamId);
 if(!ggCollegeRosters.has(key)){
   const url=GG_LEAGUES.cfb.summary.replace(/summary$/,"teams/")+encodeURIComponent(key)+"/roster";
   const request=fetch(url,{signal:AbortSignal.timeout(4000)}).then(async r=>{
     if(!r.ok)throw Error("Roster unavailable");
     const positions=new Map();
     for(const group of (await r.json()).athletes||[]){
       for(const player of group.items||[group]){
         if(player.id&&player.position?.abbreviation)positions.set(String(player.id),player.position.abbreviation);
       }
     }
     return positions;
   }).catch(()=>{ggCollegeRosters.delete(key);return new Map()});
   ggCollegeRosters.set(key,request);
 }
 return ggCollegeRosters.get(key);
}
const ggCollegeAthletes=new Map();
function ggCollegePosition(team,id){
 const key=team+":"+id;
 if(!ggCollegeAthletes.has(key)){
   const url="https://site.web.api.espn.com/apis/common/v3/sports/football/college-football/athletes/"+encodeURIComponent(id);
   const request=fetch(url,{signal:AbortSignal.timeout(3000)}).then(async r=>{
     if(!r.ok)throw Error("Player unavailable");
     const {athlete}=await r.json();
     if(String(athlete?.id)===String(id)&&String(athlete?.team?.id)===String(team))return athlete.position?.abbreviation;
   }).catch(()=>{ggCollegeAthletes.delete(key)});
   ggCollegeAthletes.set(key,request);
 }
 return ggCollegeAthletes.get(key);
}
async function ggCollegePositions(raw,data){
 const teams=raw.header?.competitions?.[0]?.competitors||[];
 const known=new Map();
 for(const group of raw.leaders||[])for(const category of group.leaders||[]){
   for(const {athlete} of category.leaders||[]){
     if(athlete?.id&&athlete.position?.abbreviation)known.set(String(athlete.id),athlete.position.abbreviation);
   }
 }
 await Promise.all(["away","home"].map(async side=>{
   const players=data[side].filter(p=>p.athleteId&&!p.position);
   for(const p of players)p.position=known.get(String(p.athleteId));
   const id=teams.find(t=>t.homeAway===side)?.team?.id;
   if(!id||!players.some(p=>!p.position))return;
   const roster=await ggCollegeRoster(id);
   await Promise.all(players.map(async p=>{
     p.position||=roster.get(String(p.athleteId))||await ggCollegePosition(id,p.athleteId);
   }));
 }));
}
// Shared lightweight game leaders; never fetch for collapsed cards.
const ggLeaderCache=new Map(),ggLeaderPending=new Map();
function ggParseLeaders(raw,league,g){
 const arr=x=>Array.isArray(x)?x:[],num=x=>x!==null&&x!==undefined&&String(x).trim()!==""&&Number.isFinite(Number(x))?Number(x):null;
 const football=league==="nfl"||league==="cfb";
 const teams=arr(raw.header?.competitions?.[0]?.competitors);
 const groups=arr(raw.boxscore?.players).length?arr(raw.boxscore.players):arr(raw.rosters);
 const out={away:[],home:[]};
 for(const side of ["away","home"]){
 const team=teams.find(t=>t.homeAway===side),abbr=g[side+"Abbr"];
 const group=groups.find(t=>String(t.team?.id||"")===String(team?.team?.id||"__")||t.team?.abbreviation===abbr);
 const players=new Map();
 function add(a,stats){const athlete=a.athlete||a;if(!athlete?.displayName&&!athlete?.fullName)return;const id=String(athlete.id||athlete.displayName||athlete.fullName);const p=players.get(id)||{athleteId:athlete.id,name:(football&&athlete.displayName)||athlete.shortName||athlete.displayName||athlete.fullName,position:athlete.position?.abbreviation,stats:{}};Object.assign(p.stats,stats);players.set(id,p);}
 for(const block of arr(group?.statistics)){const labels=arr(block.labels).length?block.labels:arr(block.keys);for(const a of arr(block.athletes)){if(a.didNotPlay||a.active===false)continue;const stats={};arr(a.stats).forEach((v,i)=>{const n=num(v);if(n!==null&&labels[i]){let k=String(labels[i]).toUpperCase();if(league==="cfb"){const group=String(block.name||block.displayName||"").toLowerCase();const prefix=group.includes("passing")?"PASS ":group.includes("rushing")?"RUSH ":group.includes("receiving")?"REC ":"";if(k==="YDS"||k==="TD")k=prefix+k;}stats[k]=n}});add(a,stats);}}
 for(const a of arr(group?.roster)){const stats={};for(const st of arr(a.stats||a.statistics)){const n=num(st.value??st.displayValue);if(n!==null)stats[String(st.abbreviation||st.name||"").toUpperCase()]=n;}if(Object.keys(stats).length)add(a,stats);}
 const specs=league==="cfb"?[["PASS YDS"],["PASS TD"],["RUSH YDS"],["RUSH TD"],["REC"],["REC YDS"],["REC TD"]]:league==="nba"?[["PTS","POINTS"],["REB","REBOUNDS"],["AST","ASSISTS"],["STL","STEALS"],["BLK","BLOCKS"]]:league==="nhl"?[["G","GOALS"],["A","ASSISTS"],["PTS","POINTS"],["SOG","SHOTS"],["SV","SAVES"]]:[["G","GOALS","TOTALGOALS"],["A","ASSISTS","GOALASSISTS"],["SOT","SHOTS ON TARGET","SHOTSONTARGET"],["SH","SHOTS","TOTALSHOTS"],["SV","SAVES"]];
 const rows=[...players.values()].map(p=>{const vals=specs.map(keys=>keys.map(k=>p.stats[k]).find(v=>v!==undefined));const score=league==="cfb"?(vals[0]||0)/25+4*(vals[1]||0)+(vals[2]||0)/10+6*(vals[3]||0)+(vals[4]||0)+(vals[5]||0)/10+6*(vals[6]||0):league==="nba"?(vals[0]||0)+1.2*(vals[1]||0)+1.5*(vals[2]||0)+2*((vals[3]||0)+(vals[4]||0)):league==="nhl"?5*(vals[0]||0)+3*(vals[1]||0)+(vals[3]||0)*.3+(vals[4]||0)*.25:6*(vals[0]||0)+4*(vals[1]||0)+(vals[2]||0)+.2*(vals[3]||0)+.5*(vals[4]||0);return {...(league==="cfb"?{athleteId:p.athleteId}:{}),name:p.name,position:p.position,score,detail:vals.map((v,i)=>v===undefined?null:v+" "+specs[i][0]).filter(Boolean).join(" · ")};}).filter(p=>p.detail&&p.score>0).sort((a,b)=>b.score-a.score);
 out[side]=rows.slice(0,3);
 // Scoreboard/summary leaders fallback, including pregame season leaders.
 if(out[side].length<3){const leaderGroup=arr(raw.leaders).find(t=>t.team?.abbreviation===abbr||String(t.team?.id||"")===String(team?.team?.id||"__"));const seen=new Set(out[side].map(p=>p.name));for(const cat of arr(leaderGroup?.leaders)){for(const l of arr(cat.leaders).slice(0,1)){const name=(football&&l.athlete?.displayName)||l.athlete?.shortName||l.athlete?.displayName;if(!name||seen.has(name)||!l.displayValue)continue;seen.add(name);out[side].push({...(league==="cfb"?{athleteId:l.athlete?.id}:{}),name,position:l.athlete?.position?.abbreviation,detail:football?String(l.displayValue):String(l.displayValue)+" "+String(cat.shortDisplayName||cat.displayName||"")});if(out[side].length>=3)break;}if(out[side].length>=3)break;}}
 }
 return out;
}
async function ggLoadLeaders(league,g){
 const key=league+":"+(league==="cfb"?"position2:":league==="nfl"?"position1:":"")+g.id,storage="gg.leaders.v2."+key,ttl=g.status==="post"?86400000:g.status==="in"?60000:3600000;
 let cached=ggLeaderCache.get(key);if(!cached)try{cached=JSON.parse(localStorage.getItem(storage)||"null")}catch{}
 if(cached&&cached.status===g.status&&Date.now()-cached.at<ttl)return cached.data;
 const pendingKey=key+":"+g.status;if(ggLeaderPending.has(pendingKey))return ggLeaderPending.get(pendingKey);
 const pending=(async()=>{try{const res=await fetch(GG_LEAGUES[league].summary+"?event="+encodeURIComponent(g.id),{signal:AbortSignal.timeout(12000)});if(!res.ok)throw Error("HTTP "+res.status);const raw=await res.json(),data=ggParseLeaders(raw,league,g);if(league==="cfb")await ggCollegePositions(raw,data);const entry={at:Date.now(),status:g.status,data};if(data.away.length||data.home.length)ggLeaderCache.set(key,entry);if(g.status==="post"&&(data.away.length||data.home.length))try{(window.ggSportsCache||{write:(k,v)=>localStorage.setItem(k,v)}).write(storage,JSON.stringify(entry));const keys=Object.keys(localStorage).filter(k=>k.startsWith("gg.leaders.v2."));if(keys.length>100)for(const k of keys.slice(0,keys.length-100))localStorage.removeItem(k)}catch{}return data;}finally{ggLeaderPending.delete(pendingKey)}})();ggLeaderPending.set(pendingKey,pending);return pending;
}
