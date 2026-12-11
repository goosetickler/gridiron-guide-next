import fs from 'node:fs/promises';

const file='data/tennis-events.json';
const now=new Date();
const eastern=date=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'}).format(new Date(date));
const day=n=>eastern(+now+n*86400000);
const today=day(0);
const mondayOffset=-((now.getUTCDay()+6)%7);
const first=day(mondayOffset-15),last=day(mondayOffset+35);
const previous=JSON.parse(await fs.readFile(file,'utf8').catch(e=>{
  if(e.code==='ENOENT')return '{"games":[]}';
  throw e;
}));
const events=new Map();
const tennisTV='https://support.tennistv.com/hc/en-us/articles/21142679835420-What-can-I-watch-on-Tennis-TV';
const unlocked='https://www.wtatennis.com/streaming/125';
const unique=items=>[...new Set(items.filter(Boolean))];
function providers(row){
  const name=row.eventName;
  const next=/next gen atp finals/i.test(name);
  const wta125=row.tour.includes('WTA') && (/\b125\b/i.test(name+' '+row.category)||/^(Workday Canberra International|Open Arena Les Sables d.Olonne|Perth Tennis International 1|Quito Open|Open BLS de Limoges|Open Angers Loire Trélazé)$/i.test(name));
  const stream=row.tour.includes('ATP') && (next||/\b(?:250|500|1000)\b/.test(row.category)||/ATP Finals|Brisbane International|ASB Classic|Adelaide International|BNP Paribas Open|Dubai Duty Free Tennis Championships|Hong Kong Tennis Open|Open Occitanie|Dallas Open|ABN Amro Open|Qatar ExxonMobil Open|Delray Beach Open|Rio Open|Chile Open|Abierto Mexicano|Argentina Open/i.test(name));
  const wtaStream=row.tour.includes('WTA') && !wta125 && /^(Hobart International|Brisbane International.*|ASB Classic|Adelaide International|Transylvania Open.*|Mubadala Abu Dhabi Open.*|Qatar Ladies Open|Dubai Duty Free Tennis Championships|WTA Finals|Mérida Open)$/i.test(name);
  if(wtaStream)row.wtaSource='https://www.wtatennis.com/news/4295643/wta-ventures-tennis-channel-extend-us-media-deal-through-2032';
  row.networks=unique([next&&'Tennis TV',...row.reportedNetworks,wta125&&'WTA Unlocked',stream&&'Tennis TV',wtaStream&&'Tennis Channel App']);
  if(next && row.startDate.startsWith('2026')){
    row.watchUrl='https://www.tennistv.com/tournaments/next-gen-atp-finals';
    row.endDate='2026-12-13';
    row.venue='Reggio Calabria, Italy';
    row.surface='Indoor hard court';
  }
  if(wta125||stream)row.rightsSource=row.watchUrl||(wta125?unlocked:tennisTV);
  if(wtaStream&&!stream)row.rightsSource=row.wtaSource;
  if(row.networks.length){
    row.broadcastConfidence=row.reportedNetworks.includes(row.networks[0])?'reported':'rights';
    row.broadcastSource=row.broadcastConfidence==='reported'?row.source:row.rightsSource;
  }
}
const countryNames=new Intl.DisplayNames(['en'],{type:'region',fallback:'none'});
const regions=new Map([['Turkey','TR'],['Czech Republic','CZ'],['Great Britain','GB'],['Chinese Taipei','TW'],['South Korea','KR']]);
regions.set('USA','US');
const isoRegions='AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'.split(' ');
for(const code of isoRegions)regions.set(countryNames.of(code),code);
function matchRow(c,tour){
  const players=c.competitors||[];
  if(!c.id||players.length!==2||players.some(p=>!p.athlete?.displayName||/\b(TBD|TBA)\b/i.test(p.athlete.displayName)))return;
  const state=c.status?.type;
  if(/cancel/i.test(state?.name))return;
  const finished=state?.completed||state?.state==='post';
  const winner=players.find(p=>p.winner===true);
  const opponent=players.find(p=>p!==winner);
  const scores=[];
  if(finished&&winner){
    for(const [i,set] of (winner.linescores||[]).entries()){
      const other=opponent.linescores?.[i]?.value;
      if(Number.isFinite(set.value)&&Number.isFinite(other)&&(set.value||other))scores.push(set.value+'–'+other);
    }
  }
  const detail=state?.description||'';
  return {id:tour+':'+c.id,tour,round:c.round?.displayName||'',name:players.map(p=>p.athlete.displayName).join(' vs '),
    dateTime:c.timeValid===false?null:c.date,status:finished?'post':state?.state||'pre',
    players:finished?players.map(p=>({name:p.athlete.displayName,country:regions.get(p.athlete.flag?.alt),sets:(p.linescores||[]).map(({value,tiebreak})=>({value,tiebreak}))})):undefined,
    winnerCountry:finished?regions.get(winner?.athlete?.flag?.alt):undefined,
    result:finished?winner?.athlete.displayName||'':'',score:scores.join(' '),detail:/retir|walkover|default/i.test(detail)?detail:''};
}
function ingest(e,tour,source){
  if(!e.id||!e.name||!Number.isFinite(Date.parse(e.date)))return;
  const startDate=eastern(e.date);
  const key=e.name.toLowerCase()+'|'+startDate;
  const groups=e.groupings||[];
  const singles=groups.filter(g=>/singles/i.test(g.grouping?.slug||g.grouping?.displayName)).flatMap(g=>g.competitions||[]);
  const matches=singles.map(c=>matchRow(c,tour)).filter(Boolean);
  const feeds=[e,...singles,...(e.competitions||[])].flatMap(c=>[...(c.broadcasts||[]),...(c.geoBroadcasts||[]),...(c.geoStreaming||[])]);
  const reported=feeds.filter(b=>/^(us|usa|united states)$/i.test(b.region||b.countryCode||b.market?.countryCode||''))
    .flatMap(b=>[...(b.names||[]),b.name,b.media?.shortName]).filter(n=>/^(ABC|NBC|FOX|ESPN[23+]?|TNT|TBS|truTV|HBO Max|Tennis Channel|Tennis TV)$/i.test(n));
  const row=events.get(key)||{id:'tennis/'+tour.toLowerCase()+':'+e.id,eventName:e.name,dateTime:e.date,startDate,endDate:startDate,
    tour,category:e.type?.text||e.category?.name||'',venue:e.venue?.fullName||singles[0]?.venue?.fullName||'',source,networks:[],reportedNetworks:[],matches:[],fights:[]};
  if(e.endDate){
    const end=e.endDate.length===10?e.endDate:eastern(e.endDate);
    if(end>row.endDate)row.endDate=end;
  }
  row.tour=unique([...row.tour.split('/'),tour]).join('/');
  row.reportedNetworks=unique([...row.reportedNetworks,...reported]);
  row.matches.push(...matches);
  events.set(key,row);
}
for(const tour of ['ATP','WTA']){
  const url='https://site.api.espn.com/apis/site/v2/sports/tennis/'+tour.toLowerCase()+'/scoreboard?dates='+first.replaceAll('-','')+'-'+last.replaceAll('-','')+'&limit=200';
  for(let attempt=1;attempt<=3;attempt++){
    try{
      const response=await fetch(url,{signal:AbortSignal.timeout(25000)});
      if(!response.ok)throw Error('HTTP '+response.status);
      const data=await response.json();
      if(!Array.isArray(data.events)||!data.events.length||data.events.length>=200)throw Error('Incomplete '+tour+' calendar');
      for(const event of data.events)ingest(event,tour,url);
      break;
    }catch(error){
      if(attempt===3)throw error;
      await new Promise(resolve=>setTimeout(resolve,1000*attempt));
    }
  }
}
const old=new Map(previous.games.map(g=>[g.id,g]));
const games=[];
for(const row of events.values()){
  const prev=old.get(row.id);
  old.delete(row.id);
  const matches=new Map((prev?.matches||[]).filter(m=>m.status==='post').map(m=>[m.id,m]));
  for(const match of row.matches){
    const prior=matches.get(match.id);
    if(!prior||match.status==='post'&&match.result&&(!prior.score||match.score))matches.set(match.id,match);
  }
  row.matches=[...matches.values()].sort((a,b)=>Number(a.status==='post')-Number(b.status==='post')||
    (a.status==='post'?-1:1)*String(a.dateTime||'').localeCompare(String(b.dateTime||'')));
  providers(row);
  if(row.endDate>=first&&row.startDate<=last)games.push(row);
}
if(!games.length)throw Error('Empty tennis schedule');
for(const g of old.values())if(g.endDate>=first&&g.startDate<=last&&g.endDate<today)games.push(g);
for(const g of games){
  g.status=g.endDate<today?'post':g.matches?.some(m=>m.status==='in')?'in':'pre';
}
games.sort((a,b)=>a.startDate.localeCompare(b.startDate));
const confirmed=games.filter(g=>g.reportedNetworks?.length).length;
const coverage={total:games.length,confirmed,percent:Math.round(100*confirmed/games.length),
  withViewingOption:games.filter(g=>g.networks.length).length,completedMatches:games.flatMap(g=>g.matches||[]).filter(m=>m.status==='post').length};
console.log(coverage);
await fs.writeFile(file+'.tmp',JSON.stringify({version:1,generatedAt:now.toISOString(),games,coverage},null,2)+'\n');
await fs.rename(file+'.tmp',file);
