const ggEventSources={tennis:["ATP / WTA calendar","https://www.atptour.com/en/tournaments"],mma:["UFC events","https://www.ufc.com/events"],boxing:["ESPN boxing schedule","https://www.espn.com/boxing/schedule"],xgames:["X Games schedule","https://www.xgames.com/"],surfing:["World Surf League events","https://www.worldsurfleague.com/events"],dogshows:["AKC events","https://www.akc.org/sports/"],};
const ggEventSport=id=>Object.hasOwn(ggEventSources,id);
async function ggEventLiveFetch(league,k,request){
 if(!["mma","boxing"].includes(league))return [];
 const paths=league==="mma"?["mma/ufc","mma/pfl"]:["boxing"];
 const date=k.replace(/-/g,"");const results=await Promise.allSettled(paths.map(p=>request("https://site.api.espn.com/apis/site/v2/sports/"+p+"/scoreboard?dates="+date)));
 if(results.every(x=>x.status==="rejected"))throw Error("Schedule unavailable");
 const rows=[];
 for(let i=0;i<results.length;i++){const result=results[i];if(result.status!=="fulfilled")continue;for(const e of result.value.events||[]){if(!e.date||ggLocalDateKey(e.date)!==k)continue;const fights=(e.competitions||[]).map(c=>{const names=(c.competitors||[]).map(p=>(p.athlete||p).displayName||(p.athlete||p).fullName||"").filter(Boolean);const winner=(c.competitors||[]).find(p=>p.winner);return {name:names.join(" vs "),result:winner?(winner.athlete||winner).displayName||"Winner recorded":"",detail:c.status?.type?.detail||""}}).filter(f=>f.name);const networks=[...new Set((e.competitions||[]).flatMap(c=>(c.broadcasts||[]).flatMap(b=>b.names||[])))];rows.push({id:paths[i]+":"+e.id,dateTime:e.date,status:e.status?.type?.state||"pre",eventName:e.name||e.shortName||"Event",venue:e.venue?.fullName||e.competitions?.[0]?.venue?.fullName||"",fights,networks});}}
 return rows;
}

const ggEventCache=new Map();
const ggEventWatchLinks={"Tennis TV":"https://www.tennistv.com/","Tennis Channel":"https://www.tennischannel.com/","Tennis Channel Plus":"https://www.tennischannel.com/","ESPN2":"https://www.espn.com/watch/","TNT":"https://www.tntdrama.com/","TBS":"https://www.tbs.com/","truTV":"https://www.trutv.com/","HBO Max":"https://www.hbomax.com/","ABC":"https://abc.com/","AKC TV":"https://www.akc.org/sports/akc-national-championship/","Paramount+":"https://www.paramountplus.com/","ESPN+":"https://www.espn.com/watch/","DAZN":"https://www.dazn.com/en-US/","Peacock":"https://www.peacocktv.com/","Prime Video":"https://www.primevideo.com/","Netflix":"https://www.netflix.com/","NBC":"https://www.nbc.com/","FOX":"https://www.foxsports.com/","ESPN":"https://www.espn.com/watch/"};
async function ggEventSchedule(league,request){
 let cached=ggEventCache.get(league);
 if(!cached||Date.now()-cached.at>300000){cached={at:Date.now(),promise:Promise.resolve().then(()=>(["mma","tennis"].includes(league)?ggHostedFeed(league+"-events"):request("./data/"+league+"-events.json"))).then(d=>{if(d.version!==1||!Array.isArray(d.games))throw Error("Invalid event feed");return d.games}).catch(e=>{ggEventCache.delete(league);throw e})};ggEventCache.set(league,cached);}
 return cached.promise;
}
async function ggEventFetch(league,k,request,cachedGames=[]){
 const rows=(await ggEventSchedule(league,request)).filter(g=>g.dateTime&&(league==="tennis"?k>=(g.startDate||g.dateTime.slice(0,10))&&k<=(g.endDate||g.startDate||g.dateTime.slice(0,10)):ggLocalDateKey(g.dateTime)===k)&&Array.isArray(g.networks)&&(g.networks.length||league==="tennis")).map(g=>({...g,...(league==="tennis"?{dateTime:(g.startDate||g.dateTime.slice(0,10))+"T12:00:00",tour:g.tour||(g.id.startsWith("tennis/wta")?"WTA":"ATP")}:{}),fights:g.fights||[],venue:g.venue||""}));
 if(rows.length||league!=="mma")return rows;
 // ESPN only supplements a successfully loaded MMA schedule. Keep any
 // cached fights for this date if the supplemental lookup fails.
 try{return await ggEventLiveFetch(league,k,request)}
 catch{return cachedGames.filter(game=>ggLocalDateKey(game.dateTime)===k)}
}

// ESPN's event start includes prelims. Keep alerts on that start and show
// separately published main-card times in the viewer's local time zone.
function ggMmaInfo(game){
 const name=game.eventName||"";
 const number=/^UFC\s+(\d+)\b/i.exec(name)?.[1];
 if(number==="335")return {ufc:true,url:"https://www.ufc.com/event/ufc-335",opening:"Early prelims",main:"2026-12-13T02:00:00Z"};
 if(/^PFL Lyon\b/i.test(name)&&game.dateTime.startsWith("2026-12-19")){
   return {url:"https://pflmma.com/news/pfl-lyon-full-card-confirmed-for-december-19-at-ldlc-arena",espnApp:true,opening:"Prelims",main:"2026-12-19T20:00:00Z"};
 }
 if(/^PFL\b/i.test(name)||/mma\/pfl\b/.test(game.source||game.id))return {url:"https://pflmma.com/"};
 if(/^UFC\b/i.test(name)||/mma\/ufc\b/.test(game.source||game.id)){
   return {ufc:true,url:number?"https://www.ufc.com/event/ufc-"+number:"https://www.ufc.com/events"};
 }
 return {url:"https://www.espn.com/mma/schedule"};
}

// The published schedule supplies viewing options. Only the selected day's
// singles matches determine whether a tournament is live or finished in Today.
async function ggTodayEvents(league,day,request,previous=[]){
 // Some scoreboard hosts reject browser requests while the alternate
 // ESPN endpoint still provides the same event and competition IDs.
 async function scoreboard(url){
   if(!url.startsWith("https://site.api.espn.com/"))return request(url);
   const read=async endpoint=>{
     const data=await request(endpoint);
     if(!Array.isArray(data?.events))throw Error("Invalid event scoreboard");
     return data;
   };
   try{return await read(url)}
   catch{return read(url.replace("site.api.","site.web.api."))}
 }
 const games=await ggEventFetch(league,day,scoreboard,previous);
 if(!games.length||!["mma","tennis"].includes(league))return games;
 const prior=new Map(previous.filter(g=>g.status==="post").map(g=>[g.id,g]));
 if(league==="mma"){
   if(!games.some(g=>g.status!=="post"&&Date.parse(g.dateTime)<=Date.now()))return games.map(g=>prior.get(g.id)||g);
   const live=await ggEventLiveFetch(league,day,scoreboard).catch(()=>[]);
   const key=name=>String(name).toLowerCase().replace(/[^a-z0-9]/g,"");
   return games.map(g=>{
     if(g.status==="post")return g;
     if(prior.has(g.id))return prior.get(g.id);
     const match=live.find(e=>e.id===g.id||key(e.eventName)===key(g.eventName));
     if(!match||!["post","in"].includes(match.status))return g;
     return {...g,status:match.status,fights:match.fights.length?match.fights:g.fights};
   });
 }
 const feeds=new Map();
 async function singles(tour){
   const url="https://site.api.espn.com/apis/site/v2/sports/tennis/"+tour.toLowerCase()+"/scoreboard?dates="+day.replaceAll("-","");
   if(!feeds.has(url))feeds.set(url,scoreboard(url).then(data=>data.events||[]).catch(()=>[]));
   return feeds.get(url);
 }
 return Promise.all(games.map(async g=>{
   const matches=new Map((g.matches||[]).map(m=>[m.id,m]));
   for(const m of prior.get(g.id)?.matches||[])if(m.status==="post")matches.set(m.id,m);
   const tours=new Set([g.tour,...(g.matches||[]).map(m=>m.tour)].filter(t=>["ATP","WTA"].includes(t)));
   for(const tour of tours){
     for(const event of await singles(tour)){
       const courts=(event.groupings||[]).filter(x=>/singles/i.test(x.grouping?.slug||x.grouping?.displayName)).flatMap(x=>x.competitions||[]);
       if(g.id!=="tennis/"+tour.toLowerCase()+":"+event.id&&!courts.some(c=>matches.has(tour+":"+c.id)))continue;
       for(const c of courts){
         const id=tour+":"+c.id,old=matches.get(id),type=c.status?.type;
         if(!type||!c.id||c.timeValid===false||!c.date)continue;
         const players=c.competitors||[],winner=players.find(p=>p.winner),other=players.find(p=>p!==winner);
         const name=old?.name||players.map(p=>p.athlete?.displayName).filter(Boolean).join(" vs ");
         if(!name||/\b(TBD|TBA)\b/i.test(name))continue;
         const status=type.completed||type.state==="post"?"post":type.state;
         if(old?.status==="post"&&status!=="post")continue;
         const score=(winner?.linescores||[]).map((s,i)=>{
           const b=other?.linescores?.[i]?.value;
           return Number.isFinite(s.value)&&Number.isFinite(b)&&(s.value||b)?s.value+"–"+b:"";
         }).filter(Boolean).join(" ");
         matches.set(id,{...old,id,tour,name,dateTime:c.date,status,round:c.round?.displayName||old?.round,
           result:winner?.athlete?.displayName||old?.result||"",score:score||old?.score||""});
       }
     }
   }
   const daily=[...matches.values()].filter(m=>m.dateTime&&ggLocalDateKey(m.dateTime)===day);
   if(!daily.length)return {...g,status:g.status==="post"?"post":"pre",matches:[]};
   const status=daily.some(m=>m.status==="in")?"in":daily.every(m=>m.status==="post")?"post":"pre";
   return {...g,matches:daily,status,dateTime:daily[0].dateTime};
 }));
}
