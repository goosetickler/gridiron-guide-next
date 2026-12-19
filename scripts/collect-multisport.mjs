import fs from 'node:fs/promises';
const sport=process.argv[2], file='data/'+sport+(['nba','nhl'].includes(sport)?'-broadcasts':'-events')+'.json';
const now=new Date(), day=n=>new Date(now.getTime()+n*86400000).toISOString().slice(0,10), compact=n=>day(n).replaceAll('-','');
const espn='https://site.api.espn.com/apis/site/v2/sports/';
async function get(url){for(let i=0;i<3;i++){try{const r=await fetch(url,{signal:AbortSignal.timeout(25000)});if(!r.ok)throw Error('HTTP '+r.status);return await r.json()}catch(e){if(i===2)throw e;await new Promise(r=>setTimeout(r,1000*(i+1)))}}}
const arr=x=>Array.isArray(x)?x:[], uniq=x=>[...new Set(x.filter(v=>typeof v==='string'&&v.trim()).map(v=>v.trim()))];
function networks(e){return uniq([...arr(e.broadcasts),...arr(e.competitions).flatMap(c=>[...arr(c.broadcasts),...arr(c.geoBroadcasts),...arr(c.geoStreaming)])].filter(b=>!b.region||/^(us|usa|united states)$/i.test(b.region)).flatMap(b=>[...arr(b.names),b.name,b.shortName,b.media?.shortName]))}
if(sport==='tennis'){
  await import('./collect-tennis.mjs');
}else{
let old={games:[]};try{old=JSON.parse(await fs.readFile(file,'utf8'))}catch(e){if(e.code!=='ENOENT')throw e}
let rows=[];
if(sport==='nhl'){
 const j=await get('https://api-web.nhle.com/v1/schedule/'+day(-2));if(!Array.isArray(j.gameWeek))throw Error('Invalid NHL schedule');
 for(const g of j.gameWeek.flatMap(d=>arr(d.games))){const feeds=arr(g.tvBroadcasts).filter(b=>b.network&&b.countryCode&&b.market).map(b=>({network:b.network,country:b.countryCode,market:b.market}));rows.push({id:String(g.id),dateTime:g.startTimeUTC,home:g.homeTeam?.abbrev,away:g.awayTeam?.abbrev,broadcasts:uniq(feeds.map(b=>b.network)),feeds,sources:['NHL schedule API']})}
}else if(sport==='nba'){
 const events=new Map();for(let offset=-2;offset<=10;offset++){const date=compact(offset);const daily=await get(espn+'basketball/nba/scoreboard?dates='+date+'&limit=100');if(!Array.isArray(daily.events))throw Error('Invalid NBA schedule '+date);for(const e of daily.events)events.set(String(e.id),e)}
 for(const e of events.values()){
   const competitors=e.competitions?.[0]?.competitors;
   const side=name=>competitors?.find(t=>t.homeAway===name)?.team?.abbreviation;
   const home=side('home'),away=side('away');
   if(!home||!away)continue;
   rows.push({id:String(e.id),dateTime:e.date,home,away,broadcasts:networks(e),sources:['ESPN scoreboard']});
 }
 const {addOfficialTV,validateTickets}=await import('./nba-tv.mjs');
 await Promise.all([addOfficialTV(rows),validateTickets(rows,events)]);
 // A national feed alone doesn't rule out a second local broadcast.
 // Limit supplemental lookups to nearby games, plus games with no TV at all.
 for(const row of rows){
   const near=Math.abs(Date.parse(row.dateTime)-now.getTime())<=48*3600000;
   const nationalOnly=row.broadcasts.every(n=>/^(?:prime video|amazon prime|espn2?|abc|nbc|nba tv|nbcsn|peacock)$/i.test(n));
   if(row.broadcasts.length && !(near && nationalOnly))continue;
   try{
     const detail=await get(espn+'basketball/nba/summary?event='+row.id);
     if(String(detail.header?.id)!==row.id)continue;
     const names=networks(detail.header);
     if(names.length){
       row.broadcasts=uniq([...row.broadcasts,...names]);
       row.sources.push('ESPN summary');
     }
   }catch(e){console.warn('Summary unavailable',e.message);if(/HTTP (403|429)/.test(e.message))break}
 }
}else{
 const paths={mma:['mma/ufc','mma/pfl'],boxing:['boxing']}[sport];if(!paths)throw Error('Unknown sport');
 for(const p of paths){const url=espn+p+'/scoreboard?dates='+compact(-34)+'-'+compact(63)+'&limit=200';const j=await get(url);if(!Array.isArray(j.events))throw Error('Invalid '+p+' schedule');for(const e of j.events){const names=networks(e);const fights=arr(e.competitions).map(c=>({name:arr(c.competitors).map(t=>(t.athlete||t).displayName||(t.athlete||t).fullName).filter(Boolean).join(' vs '),result:(c.competitors||[]).find(t=>t.winner)?.athlete?.displayName||'',detail:c.status?.type?.detail||''})).filter(f=>f.name);rows.push({id:p+':'+e.id,dateTime:e.date,eventName:e.name||e.shortName,status:e.status?.type?.state||'pre',venue:e.venue?.fullName||e.competitions?.[0]?.venue?.fullName||'',fights,networks:names,source:url})}}
}
if(!rows.length)throw Error('Empty source response; preserving existing file');
if(rows.some(r=>!r.id||!Number.isFinite(Date.parse(r.dateTime))||(['nba','nhl'].includes(sport)?!r.home||!r.away:!r.eventName)))throw Error('Invalid rows');
const team=x=>({GS:'GSW',NY:'NYK',NO:'NOP',SA:'SAS',UTAH:'UTA',WSH:'WAS',BRK:'BKN'}[x]||x);
const match=(a,b)=>a.id===b.id||Math.abs(Date.parse(a.dateTime)-Date.parse(b.dateTime))<3*3600000&&(['nba','nhl'].includes(sport)?team(a.home)===team(b.home)&&team(a.away)===team(b.away):a.eventName?.toLowerCase()===b.eventName?.toLowerCase());
const teamSport=['nba','nhl'].includes(sport);
const mondayOffset=-((now.getUTCDay()+6)%7);
const first=day(mondayOffset-(teamSport?14:28)-1),last=day(mondayOffset+(teamSport?21:63)+1);
const inWindow=r=>r.dateTime>=first&&r.dateTime<last;
const merged=[...new Map(old.games.filter(inWindow).map(r=>[r.id,r])).values()];
for(const row of rows){const i=merged.findIndex(r=>match(r,row));if(i>=0){const prev=merged[i];if(sport==='nba'){
  // A new confirmed list supersedes stale channels. Retain existing listings on empty responses.
  if(prev.dateTime===row.dateTime && !row.broadcasts.length){
   row.broadcasts=arr(prev.broadcasts);row.sources=arr(prev.sources);
  }else if(prev.dateTime===row.dateTime && !row.sources.some(s=>s.startsWith('https://'))){
   row.broadcasts=uniq([...row.broadcasts,...arr(prev.broadcasts)]);row.sources=uniq([...row.sources,...arr(prev.sources)]);
  }
 }else if(sport==='nhl'&&!row.feeds.length){row.feeds=arr(prev.feeds);row.broadcasts=arr(prev.broadcasts)}else if(!['nba','nhl'].includes(sport)){row.id=prev.id;if(!row.networks.length)row.networks=arr(prev.networks);if(!row.fights.length)row.fights=arr(prev.fights)}merged[i]=row}else merged.push(row)}
const known=rows.filter(r=>sport==='nhl'?r.feeds.some(f=>f.country==='US'):arr(r.broadcasts||r.networks).length).length;
const coverage={total:rows.length,confirmed:known,percent:Math.round(100*known/rows.length)};
console.log(sport,JSON.stringify(coverage));await fs.mkdir('data',{recursive:true});await fs.writeFile(file,JSON.stringify({version:1,generatedAt:now.toISOString(),games:merged.filter(inWindow).sort((a,b)=>Date.parse(a.dateTime)-Date.parse(b.dateTime)),coverage},null,2)+'\n');
}
