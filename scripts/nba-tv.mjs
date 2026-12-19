import {readFile} from 'node:fs/promises';

const team = x => ({GS:'GSW',NY:'NYK',NO:'NOP',SA:'SAS',UTAH:'UTA',WSH:'WAS',BRK:'BKN'}[x] || x);
const key = (away,home,date) => [team(away),team(home),Date.parse(date)].join('/');
const tv = name => ({NBCSBA:'NBC Sports Bay Area','NBCS BA':'NBC Sports Bay Area',NBATV:'NBA TV',Prime:'Prime Video'}[name] || name);
const leagueUrl = 'https://cdn.nba.com/static/json/staticData/scheduleLeagueV2.json';
const unique = values => [...new Set(values.filter(Boolean))];

export function parseLeague(json) {
  const rows = [];
  for (const date of json.leagueSchedule.gameDates) {
    for (const game of date.games) {
      const away=game.awayTeam.teamTricode, home=game.homeTeam.teamTricode;
      const time=game.gameDateTimeUTC || game.gameTimeUTC;
      if (!away || !home || !Number.isFinite(Date.parse(time))) continue;
      const channels=[];
      for (const group of ['nationalTvBroadcasters','homeTvBroadcasters','awayTvBroadcasters']) {
        for (const b of game.broadcasters?.[group] || []) {
          if (b.countryCode && !['US','USA'].includes(b.countryCode)) continue;
          if (group==='homeTvBroadcasters' && home==='TOR' || group==='awayTvBroadcasters' && away==='TOR') continue;
          const label=b.broadcasterDisplay || b.broadcasterAbbreviation;
          if (typeof label==='string' && label.trim()) channels.push(tv(label.trim()));
        }
      }
      if (channels.length) rows.push({key:key(away,home,time),channels,source:leagueUrl});
    }
  }
  return rows;
}

export function enrich(rows,league,notes) {
  const verified=notes.flatMap(({source,team:club,games})=>games
    .filter(([,a,h])=>a===club || h===club)
    .map(([time,a,h,channels])=>({key:key(a,h,time),channels,source})));
  let matched=0;
  for (const row of rows) {
    const id=key(row.away,row.home,row.dateTime);
    const games=league.filter(g=>g.key===id);
    if (games.length>1) continue;
    const sources=[...games,...verified.filter(g=>g.key===id)];
    if (!sources.length) continue;
    const official=unique(sources.flatMap(s=>s.channels).map(tv));
    const extra=row.broadcasts.map(tv).filter(n=>!official.includes(n));
    row.broadcasts=unique([...official,...extra]);
    row.sources=unique([...sources.map(s=>s.source),...row.sources]);
    matched++;
  }
  return matched;
}

export async function addOfficialTV(rows) {
  const notes=JSON.parse(await readFile(new URL('../data/nba-team-tv.json',import.meta.url),'utf8'));
  let league=[];
  try {
    const response=await fetch(leagueUrl,{signal:AbortSignal.timeout(12000)});
    if (!response.ok) throw Error('HTTP '+response.status);
    league=parseLeague(await response.json());
    if (!league.some(g=>rows.some(r=>g.key===key(r.away,r.home,r.dateTime)))) throw Error('No matching NBA TV listings');
  } catch(e) {
    console.warn('::warning::NBA league schedule unavailable. Using verified team listings and ESPN. '+e.message);
  }
  console.log('Official NBA TV matches',enrich(rows,league,notes),'of',rows.length);
}

// Cross-check tipoffs against venue ticket calendars. Never infer TV rights from tickets.
const arenaURL='https://www.scotiabankarena.com/events/team/toronto-raptors';
const torontoClock=new Intl.DateTimeFormat('en-US',{timeZone:'America/Toronto',month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'});
export function ticketChecks(rows,html,events) {
  let count=0;
  for(const part of html.split('<div class="eventItem ').slice(1)){
    const opponent=part.match(/title="More Info">Toronto Raptors vs\.? ([^<]+)</)?.[1]?.trim();
    const date=part.match(/class="m-date__month">([A-Za-z]+) *<.*?class="m-date__day">(\d+)<.*?class="m-date__year">, (\d+)/);
    const time=part.match(/class="start">\s*(\d+:\d\d [AP]M)/)?.[1];
    if(!opponent||!date||!time||!part.includes('https://www.ticketmaster.ca/'))continue;
    const local=date[1]+' '+Number(date[2])+', '+date[3];
    const matches=rows.filter(r=>r.home==='TOR' && torontoClock.format(Date.parse(r.dateTime)).startsWith(local+', ') &&
      events.get(r.id)?.competitions?.[0]?.competitors?.some(t=>t.homeAway==='away'&&t.team?.displayName===opponent));
    if(matches.length!==1)continue;
    const row=matches[0];
    if(torontoClock.format(Date.parse(row.dateTime))!==local+', '+time){
      console.warn('::warning::Arena tipoff differs for NBA game '+row.id);
      continue;
    }
    row.scheduleSource=arenaURL;
    count++;
  }
  return count;
}
export async function validateTickets(rows,events){
  if(!rows.some(r=>r.home==='TOR'))return;
  try{
    const response=await fetch(arenaURL,{signal:AbortSignal.timeout(10000)});
    if(!response.ok)throw Error('HTTP '+response.status);
    console.log('Arena tickets matched',ticketChecks(rows,await response.text(),events));
  }catch(e){console.warn('Arena ticket calendar unavailable',e.message)}
}
