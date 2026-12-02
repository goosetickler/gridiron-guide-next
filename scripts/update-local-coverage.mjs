import fs from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

const FEED = new URL('../local-coverage-2026.json', import.meta.url);
const SPORTS_MAPS = process.env.COVERAGE_SOURCE_URL || 'https://thesportsmaps.com/nfl/';

const clean = s => String(s ?? '').trim();
const upperGame = s => clean(s).toUpperCase().replace(/\s+/g, '');

function walk(value, out = []) {
  if (Array.isArray(value)) value.forEach(v => walk(v, out));
  else if (value && typeof value === 'object') {
    const keys = Object.keys(value).map(k => k.toLowerCase());
    const hasGame = keys.some(k => /game|matchup/.test(k));
    const hasPlace = keys.some(k => /market|city|county|zip/.test(k));
    const hasNetwork = keys.some(k => /network|channel/.test(k));
    if (hasGame && hasPlace && hasNetwork) out.push(value);
    Object.values(value).forEach(v => walk(v, out));
  }
  return out;
}

function extractJsonBlobs(html) {
  const blobs = [];
  for (const m of html.matchAll(/<script[^>]*type=["']application\/json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try { blobs.push(JSON.parse(m[1])); } catch {}
  }
  for (const m of html.matchAll(/(?:window\.[A-Za-z0-9_$]+|const\s+[A-Za-z0-9_$]+)\s*=\s*(\{[\s\S]{50,}?\});/g)) {
    try { blobs.push(JSON.parse(m[1])); } catch {}
  }
  return blobs;
}

function normalizeRecord(r) {
  const get = (...names) => {
    for (const n of names) if (r[n] != null) return r[n];
    const lower = Object.fromEntries(Object.entries(r).map(([k,v]) => [k.toLowerCase(), v]));
    for (const n of names) if (lower[n.toLowerCase()] != null) return lower[n.toLowerCase()];
    return '';
  };
  const market = clean(get('market','dma','city'));
  const network = clean(get('network','channel')).toUpperCase();
  const game = upperGame(get('game','matchup'));
  const station = clean(get('station','callsign','affiliate'));
  const week = clean(get('week','weekNumber'));
  const slot = clean(get('slot','window')).toUpperCase();
  if (!market || !/^(CBS|FOX)$/.test(network) || !game || !week) return null;
  const normalizedSlot = slot.includes('LATE') ? `${network}:LATE` : slot.includes('EARLY') ? `${network}:EARLY` : '';
  if (!normalizedSlot) return null;
  return { market, network, game, station, week, slot: normalizedSlot };
}


const TEAM_CODES = Object.fromEntries('Cardinals:ARI Falcons:ATL Ravens:BAL Bills:BUF Panthers:CAR Bears:CHI Bengals:CIN Browns:CLE Cowboys:DAL Broncos:DEN Lions:DET Packers:GB Texans:HOU Colts:IND Jaguars:JAX Chiefs:KC Raiders:LV Chargers:LAC Rams:LAR Dolphins:MIA Vikings:MIN Patriots:NE Saints:NO Giants:NYG Jets:NYJ Eagles:PHI Steelers:PIT Seahawks:SEA 49ers:SF Buccaneers:TB Titans:TEN Commanders:WSH'.split(' ').map(v=>v.split(':')));
function text(html) {
 return html.replace(/<[^>]*>/g,' ').replace(/&#(x[0-9a-f]+|\d+);/gi,(_,n)=>String.fromCodePoint(n[0].toLowerCase()==='x'?parseInt(n.slice(1),16):Number(n))).replace(/&amp;/g,'&').replace(/&(?:nbsp|ndash|mdash);/g,' ').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/\s+/g,' ').trim();
}
function matchup(value) {
 const parts = text(value).split(/\s+(?:at|@)\s+/i);
 if(parts.length!==2)return null;
 const teams=parts.map(v=>TEAM_CODES[v.split(' ').at(-1)]);
 return teams.every(Boolean)&&teams[0]!==teams[1]?teams.join('@'):null;
}
const MARKET_ALIASES={'New York City':'New York','Minneapolis-Saint Paul':'Minneapolis-St. Paul','Washington, DC':'Washington'};
export function parseCoverage(html) {
 const title=text(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]||'');
 const week=title.match(/\bWeek\s+(\d{1,2})\b/i)?.[1];
 if(!week||Number(week)<1||Number(week)>18)return [];
 const singleWindows=new Map();
 const windows=html.match(/window\.SM_GAME_WINDOWS\s*=\s*(\{[^<]+?\})\s*;/)?.[1];
 if(windows){
  let data;try{data=JSON.parse(windows)}catch{throw new Error('Invalid single-window metadata')}
  for(const [path,groups]of Object.entries(data)){
   if(!path.includes('_Week'+week+'_'))continue;
   const network=path.match(/_(CBS|FOX)_Single\.json$/)?.[1];if(!network)continue;
   for(const [window,group]of Object.entries(groups)){
    if(!['early','late'].includes(window))continue;
    for(const game of group.games||[]){
     const key=matchup(game);if(key)singleWindows.set(network+':'+key,network+':'+window.toUpperCase());
    }
   }
  }
 }
 const rows=[];
 for(const match of html.matchAll(/<table\b[^>]*class=["'][^"']*\bnfl-top-markets\b[^"']*["'][^>]*>([\s\S]*?)<\/table>/gi)){
  let slots=[];
  for(const row of match[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)){
   const cells=[...row[1].matchAll(/<(th|td)\b[^>]*>([\s\S]*?)<\/\1>/gi)].map(m=>text(m[2]));
   if(cells[0]==='TV market'){slots=cells.slice(1);continue}
   if(!slots.length||cells.length!==slots.length+1)continue;
   const market=MARKET_ALIASES[cells[0]]||cells[0];
   for(let i=0;i<slots.length;i++){
    const game=matchup(cells[i+1]),header=slots[i].match(/^(CBS|FOX)\s+(Early|Late|Single)$/i);
    if(!game||!header)continue;
    const network=header[1].toUpperCase(),window=header[2].toUpperCase();
    const slot=window==='SINGLE'?singleWindows.get(network+':'+game):network+':'+window;
    if(slot)rows.push({market,network,game,station:'',week,slot});
   }
  }
 }
 return rows;
}

async function main() {
  const current = JSON.parse(await fs.readFile(FEED, 'utf8'));
  const res = await fetch(SPORTS_MAPS, { signal: AbortSignal.timeout(30000), headers: { 'user-agent': 'StreamlineCoverageUpdater/1.0' } });
  if (!res.ok) throw new Error(`coverage source ${res.status}`);
  const html = await res.text();
  const tableRecords = parseCoverage(html);
  const candidates = tableRecords.length ? tableRecords : extractJsonBlobs(html).flatMap(blob => walk(blob)).map(normalizeRecord).filter(Boolean);
  if(tableRecords.length && new Set(tableRecords.map(r=>r.market)).size < 100) throw new Error('Incomplete market table; published coverage preserved');

  // Fail-safe: never erase confirmed assignments when the upstream page exposes no
  // machine-readable coverage payload. This keeps the app correct rather than guessing.
  if (!candidates.length) {
    current.checkedAt = new Date().toISOString();
    current.automation = 'checked; no machine-readable assignments found; existing confirmed data preserved';
    await fs.writeFile(FEED, JSON.stringify(current, null, 2) + '\n');
    return;
  }

  const weeks = structuredClone(current.weeks || {});
  // Replace the refreshed week's assignments so withdrawn slots cannot linger.
  for(const week of new Set(candidates.map(c=>c.week))) weeks[week]={markets:{}};
  for (const c of candidates) {
    weeks[c.week] ||= { markets: {} };
    weeks[c.week].markets ||= {};
    weeks[c.week].markets[c.market] ||= {};
    weeks[c.week].markets[c.market][c.slot] = {
      game: c.game,
      station: c.station,
      source: SPORTS_MAPS
    };
  }
  const next = {
    ...current,
    updatedAt: new Date().toISOString(),
    checkedAt: new Date().toISOString(),
    source: SPORTS_MAPS,
    automation: `imported ${candidates.length} structured assignments`,
    weeks
  };
  await fs.writeFile(FEED, JSON.stringify(next, null, 2) + '\n');
}

if(process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch(err => { console.error(err); process.exit(1); });
