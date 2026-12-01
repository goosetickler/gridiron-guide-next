import fs from 'node:fs/promises';
const sport=process.argv[2], file='data/'+sport+(['nba','nhl'].includes(sport)?'-broadcasts':'-events')+'.json';
const now=new Date(), day=n=>new Date(now.getTime()+n*86400000).toISOString().slice(0,10), compact=n=>day(n).replaceAll('-','');
const espn='https://site.api.espn.com/apis/site/v2/sports/';
async function get(url){for(let i=0;i<3;i++){try{const r=await fetch(url,{signal:AbortSignal.timeout(25000)});if(!r.ok)throw Error('HTTP '+r.status);return await r.json()}catch(e){if(i===2)throw e;await new Promise(r=>setTimeout(r,1000*(i+1)))}}}
const arr=x=>Array.isArray(x)?x:[], uniq=x=>[...new Set(x.filter(v=>typeof v==='string'&&v.trim()).map(v=>v.trim()))];
function networks(e){return uniq([...arr(e.broadcasts),...arr(e.competitions).flatMap(c=>[...arr(c.broadcasts),...arr(c.geoBroadcasts),...arr(c.geoStreaming)])].filter(b=>!b.region||/^(us|usa|united states)$/i.test(b.region)).flatMap(b=>[...arr(b.names),b.name,b.shortName,b.media?.shortName]))}
// US tournament-level rights are fallback candidates, not match assignments.
function tennisPriority(name,category=''){
 const n=name.toLowerCase();
 if(/australian open|roland.garros|french open|wimbledon|\bus open\b/.test(n))return 'slam';
 if(/next gen|atp finals|wta finals|tour finals/.test(n))return 'finals';
 if(/1000|indian wells|bnp paribas open|miami open|monte.carlo|madrid open|mutua madrid|italian open|internazionali|canadian open|national bank open|cincinnati|shanghai masters|paris masters|rolex paris|qatar total|dubai duty free|china open|wuhan open/.test(n+' '+category.toLowerCase()))return '1000';
 if(/\b500\b/.test(category)||/adelaide international|rotterdam|acapulco|dubai|brisbane international/.test(n))return '500';
 if(/\b250\b/.test(category)||/asb classic|hobart international|auckland|adelaide international/.test(n))return '250';
 return 'other';
}
function tennisRights(r){
 const n=r.eventName.toLowerCase(),year=Number(r.startDate.slice(0,4));
 if(year<2026||year>2027)return null; // review rights annually
 if(/\bus open\b/.test(n))return {providers:['ESPN'],source:'https://www.usopen.org/en_US/about/tv_intl.html'};
 if(/australian open|wimbledon/.test(n))return {providers:['ESPN'],source:'https://en.wikipedia.org/wiki/Sports_broadcasting_contracts_in_the_United_States'};
 if(/roland.garros|french open/.test(n))return {providers:['TNT','HBO Max'],source:'https://en.wikipedia.org/wiki/Sports_broadcasting_contracts_in_the_United_States'};
 if(r.priority==='slam')return null;
 const atp=r.tour?.includes('ATP'),wta=r.tour?.includes('WTA');
 if(['1000','finals','500','250'].includes(r.priority)){
 const providers=[];if(['1000','finals'].includes(r.priority)||wta&&/adelaide|hobart|asb classic|auckland|brisbane/.test(n))providers.push('Tennis Channel');if(atp)providers.push('Tennis TV');if(providers.length)return {providers,source:providers[0]==='Tennis TV'?'https://support.tennistv.com/hc/en-us/articles/21142679835420-What-can-I-watch-on-Tennis-TV':'https://www.wtatennis.com/news/4295643/wta-ventures-tennis-channel-extend-us-media-deal-through-2032'};
 }
 return null;
}
function usTennisNetworks(e){
 const allowed=/^(ABC|NBC|CBS|FOX|ESPN(?:2|3|\+| Select| Unlimited)?|TNT|TBS|truTV|HBO Max|Tennis Channel(?: 2)?|Tennis TV)$/i;
 return networks(e).filter(n=>allowed.test(n));
}
let old={games:[]};try{old=JSON.parse(await fs.readFile(file,'utf8'))}catch(e){if(e.code!=='ENOENT')throw e}
let rows=[];
if(sport==='nhl'){
 const j=await get('https://api-web.nhle.com/v1/schedule/'+day(-2));if(!Array.isArray(j.gameWeek))throw Error('Invalid NHL schedule');
 for(const g of j.gameWeek.flatMap(d=>arr(d.games))){const feeds=arr(g.tvBroadcasts).filter(b=>b.network&&b.countryCode&&b.market).map(b=>({network:b.network,country:b.countryCode,market:b.market}));rows.push({id:String(g.id),dateTime:g.startTimeUTC,home:g.homeTeam?.abbrev,away:g.awayTeam?.abbrev,broadcasts:uniq(feeds.map(b=>b.network)),feeds,sources:['NHL schedule API']})}
}else if(sport==='nba'){
 const events=new Map();for(let offset=-2;offset<=10;offset++){const date=compact(offset);const daily=await get(espn+'basketball/nba/scoreboard?dates='+date+'&limit=100');if(!Array.isArray(daily.events))throw Error('Invalid NBA schedule '+date);for(const e of daily.events)events.set(String(e.id),e)}const j={events:[...events.values()]};
 for(const e of j.events){const c=e.competitions?.[0],home=c?.competitors?.find(t=>t.homeAway==='home')?.team?.abbreviation,away=c?.competitors?.find(t=>t.homeAway==='away')?.team?.abbreviation;if(!home||!away)continue;let names=networks(e);if(!names.length){try{const detail=await get(espn+'basketball/nba/summary?event='+e.id);names=uniq([...names,...networks({competitions:detail.header?.competitions})])}catch(e){console.warn('Summary unavailable',e.message)}}rows.push({id:String(e.id),dateTime:e.date,home,away,broadcasts:names,sources:['ESPN scoreboard/summary']})}
}else{
 const paths={mma:['mma/ufc','mma/pfl'],boxing:['boxing'],tennis:['tennis/atp','tennis/wta']}[sport];if(!paths)throw Error('Unknown sport');
 for(const p of paths){const url=espn+p+'/scoreboard?dates='+compact(-7)+'-'+compact(90)+'&limit=200';const j=await get(url);if(!Array.isArray(j.events))throw Error('Invalid '+p+' schedule');for(const e of j.events){const names=sport==='tennis'?usTennisNetworks(e):networks(e);const fights=arr(e.competitions).map(c=>({name:arr(c.competitors).map(t=>(t.athlete||t).displayName||(t.athlete||t).fullName).filter(Boolean).join(' vs '),result:(c.competitors||[]).find(t=>t.winner)?.athlete?.displayName||'',detail:c.status?.type?.detail||''})).filter(f=>f.name);rows.push({id:p+':'+e.id,dateTime:e.date,eventName:e.name||e.shortName,status:e.status?.type?.state||'pre',venue:e.venue?.fullName||e.competitions?.[0]?.venue?.fullName||'',fights,networks:names,source:url,...(sport==='tennis'?{priority:tennisPriority(e.name||e.shortName||'',String(e.type?.text||e.category?.name||'')),endDate:e.endDate?.slice(0,10)}:{})})}}
}
if(sport==="tennis"){for(const r of rows){r.tour=r.id.startsWith("tennis/wta")?"WTA":"ATP";r.startDate=r.dateTime.slice(0,10);if(/next gen atp finals/i.test(r.eventName)&&r.startDate.startsWith("2026")){Object.assign(r,{startDate:"2026-12-09",endDate:"2026-12-13",venue:"Reggio Calabria, Italy",surface:"Indoor hard court",networks:uniq([...r.networks,"Tennis Channel","Tennis TV"]),broadcastSource:"https://support.tennistv.com/hc/en-us/articles/21142679835420-What-can-I-watch-on-Tennis-TV"});}}}
if(sport==='tennis'){
 const rank={slam:0,1000:1,finals:1,500:2,250:3,other:4};
 const ordered=[...rows].sort((a,b)=>rank[a.priority]-rank[b.priority]||Date.parse(a.dateTime)-Date.parse(b.dateTime));
 for(const r of ordered.filter(r=>['slam','1000','finals'].includes(r.priority)).slice(0,24)){
   const [,tour,id]=r.id.split(/\/|:/);
   if(!tour||!id)continue;
   try{
     const detail=await get(espn+'tennis/'+tour+'/summary?event='+encodeURIComponent(id));
     const found=usTennisNetworks({broadcasts:detail.broadcasts,competitions:[...arr(detail.header?.competitions),...arr(detail.competitions)]});
     if(found.length){r.networks=uniq([...r.networks,...found]);r.broadcastConfidence='reported';r.broadcastSource=espn+'tennis/'+tour+'/summary?event='+id;}
   }catch(e){console.warn('Tennis detail unavailable',r.eventName,e.message);}
 }
 for(const r of rows){
   const rights=tennisRights(r);
   if(r.networks.length&&!r.broadcastConfidence)r.broadcastConfidence=r.broadcastSource?'rights':'reported';
   if(rights){r.expectedNetworks=rights.providers;r.rightsSource=rights.source;if(!r.networks.length){r.networks=rights.providers;r.broadcastConfidence='rights';r.broadcastSource=rights.source;}}
 }
}
if(!rows.length)throw Error('Empty source response; preserving existing file');
if(rows.some(r=>!r.id||!Number.isFinite(Date.parse(r.dateTime))||(['nba','nhl'].includes(sport)?!r.home||!r.away:!r.eventName)))throw Error('Invalid rows');
const team=x=>({GS:'GSW',NY:'NYK',NO:'NOP',SA:'SAS',UTAH:'UTA',WSH:'WAS',BRK:'BKN'}[x]||x);
const match=(a,b)=>a.id===b.id||Math.abs(Date.parse(a.dateTime)-Date.parse(b.dateTime))<3*3600000&&(['nba','nhl'].includes(sport)?team(a.home)===team(b.home)&&team(a.away)===team(b.away):a.eventName?.toLowerCase()===b.eventName?.toLowerCase());
const merged=old.games.filter(r=>Date.parse(r.dateTime)>=Date.parse(day(-30)));
for(const row of rows){const i=merged.findIndex(r=>match(r,row));if(i>=0){const prev=merged[i];if(sport==='nba')row.broadcasts=uniq([...row.broadcasts,...arr(prev.broadcasts)]);else if(sport==='nhl'&&!row.feeds.length){row.feeds=arr(prev.feeds);row.broadcasts=arr(prev.broadcasts)}else if(!['nba','nhl'].includes(sport)){if(sport==="tennis"){row.tour=row.tour===prev.tour?row.tour:prev.tour?[...new Set((prev.tour+"/"+row.tour).split("/"))].join("/"):row.tour;row.endDate=row.endDate||prev.endDate;row.expectedNetworks=row.expectedNetworks||prev.expectedNetworks;row.rightsSource=row.rightsSource||prev.rightsSource;if(!row.networks.length&&prev.networks?.length)row.broadcastConfidence=prev.broadcastConfidence||'unknown';if(row.broadcastConfidence==='rights'&&prev.broadcastConfidence==='reported'&&prev.networks?.length){row.networks=prev.networks;row.broadcastConfidence='reported';row.broadcastSource=prev.broadcastSource;}row.surface=row.surface||prev.surface;row.venue=row.venue||prev.venue;row.broadcastSource=row.broadcastSource||prev.broadcastSource;}row.id=prev.id;if(!row.networks.length)row.networks=arr(prev.networks);if(!row.fights.length)row.fights=arr(prev.fights)}merged[i]=row}else merged.push(row)}
const known=rows.filter(r=>sport==='nhl'?r.feeds.some(f=>f.country==='US'):arr(r.broadcasts||r.networks).length).length;
const confirmed=sport==='tennis'?rows.filter(r=>r.broadcastConfidence==='reported').length:known;
const coverage={total:rows.length,confirmed,percent:Math.round(100*confirmed/rows.length),...(sport==='tennis'?{withViewingOption:known,rightsFallback:rows.filter(r=>r.broadcastConfidence==='rights').length,priorityTotal:rows.filter(r=>r.priority!=='other').length}: {})};
console.log(sport,JSON.stringify(coverage));await fs.mkdir('data',{recursive:true});await fs.writeFile(file,JSON.stringify({version:1,generatedAt:now.toISOString(),games:merged.sort((a,b)=>Date.parse(a.dateTime)-Date.parse(b.dateTime)),coverage},null,2)+'\n');
