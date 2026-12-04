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
 if(!cached||Date.now()-cached.at>300000){cached={at:Date.now(),promise:Promise.resolve().then(()=>(["mma","tennis"].includes(league)?ggHostedFeed(league+"-events"):request("./data/"+league+"-events.json"))).then(d=>d.version===1&&Array.isArray(d.games)?d.games:[]).catch(e=>{ggEventCache.delete(league);if(league==="tennis")throw e;return []})};ggEventCache.set(league,cached);}
 return cached.promise;
}
async function ggEventFetch(league,k,request){
 const rows=(await ggEventSchedule(league,request)).filter(g=>g.dateTime&&(league==="tennis"?k>=(g.startDate||g.dateTime.slice(0,10))&&k<=(g.endDate||g.startDate||g.dateTime.slice(0,10)):ggLocalDateKey(g.dateTime)===k)&&Array.isArray(g.networks)&&(g.networks.length||league==="tennis")).map(g=>({...g,...(league==="tennis"?{dateTime:(g.startDate||g.dateTime.slice(0,10))+"T12:00:00",tour:g.tour||(g.id.startsWith("tennis/wta")?"WTA":"ATP")}:{}),fights:g.fights||[],venue:g.venue||""}));
 if(rows.length||league!=="mma")return rows;
 return ggEventLiveFetch(league,k,request).catch(()=>[]);
}
