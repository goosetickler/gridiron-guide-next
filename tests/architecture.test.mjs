import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source = path => readFileSync(new URL('../'+path,import.meta.url),'utf8');
function setup(fetchJson=async()=>({events:[]})){
  const ctx=vm.createContext({fetchJson,getSeasonYear:()=>2026});
  vm.runInContext(source('js/core/leagues.js')+'\nconst ESPN_BASE=GG_ACTIVE_LEAGUE.scoreboard;\n'+source('js/core/games.js')+'\n'+source('js/core/card-motion.js')+'\n'+source('js/core/schedule.js')+'\n'+source('js/sports/nfl/media.js')+'\n'+source('js/sports/nfl/standings.js')+'\n'+source('js/sports/nfl/fantasy.js')+'\n'+source('js/sports/nfl/waivers.js')+'\n'+source('js/sports/nfl/adapter.js')+'\n'+source('js/sports/soccer/adapter.js'),ctx);
  return ctx;
}
const run=(ctx,code)=>vm.runInContext(code,ctx);
const event=(id,date='2026-09-10T00:20:00Z')=>({id,date,week:{number:1},season:{year:2026,type:2},status:{type:{state:'in'},period:2,displayClock:'4:32'},competitions:[{competitors:[{homeAway:'home',team:{id:'1',abbreviation:'SEA'},score:'7'},{homeAway:'away',team:{id:'2',abbreviation:'NE'},score:'0'}],broadcasts:[{names:['NBC']}],situation:{possession:'1',homeTimeouts:2}}]});
test('sport selector lists registered leagues with unique scoreboard endpoints',()=>{
  const leagues=run(setup(),'GG_LEAGUES');
  const menu=source('index.html').split('id="previewSportMenu"')[1].split('</div>')[0];
  const ids=Array.from(menu.matchAll(/data-gg-league="([^"]+)"/g),m=>m[1]);
  assert.deepEqual(ids.sort(),['cfb','epl','f1','mls','mma','nba','nfl','nhl','tennis']);
  for(const id of ids) assert.ok(leagues[id]?.scoreboard,id);
  const urls=Object.values(leagues).map(l=>l.scoreboard);
  assert.equal(new Set(urls).size,urls.length);
});
test('cache keys preserve NFL and isolate other leagues',()=>{const c=setup();assert.equal(run(c,'ggLeagueCacheKey("nfl","gridironGuide.seasonSchedule.v1")'),'gridironGuide.seasonSchedule.v1');assert.equal(run(c,'ggLeagueCacheKey("mls","gridironGuide.seasonSchedule.v1")'),'gridironGuide.mls.seasonSchedule.v1');assert.throws(()=>run(c,'ggLeagueCacheKey("unknown","x")'),/Unknown league/)});
test('NFL schedule has season request and 28 distinct weekly fallbacks',()=>{const c=setup();const urls=run(c,'buildEspnUrls()');assert.equal(urls.length,29);assert.equal(new Set(urls).size,29);assert.match(urls[0],/dates=2026$/);assert.ok(urls.some(u=>u.endsWith('seasontype=2&week=18')))});
test('normalization preserves zero scores, clock, broadcast and possession',()=>{const c=setup();const g=c.normalizeEspn({events:[event('1')]},new Set())[0];assert.equal(g.awayScore,'0');assert.equal(g.homeScore,'7');assert.equal(g.clock,'4:32');assert.equal(g.network,'NBC');assert.equal(g.possessionAbbr,'SEA');assert.equal(g.homeTimeouts,2);assert.equal(g.weekNumber,1)});
test('duplicates and invalid dates are excluded',()=>{const c=setup();assert.equal(c.normalizeEspn({events:[event('1'),event('1'),event('2','bad')]},new Set()).length,1);assert.equal(c.normalizeEspn(null,new Set()).length,0)});
test('source links are deduplicated',()=>{const c=setup();assert.equal(c.normalizeEspnSourceLinks({links:[{href:'https://example.com'}]},{links:[{href:'https://example.com'}]}).length,1)});
test('full season avoids weekly requests',async()=>{let calls=0;const c=setup(async()=>{calls++;return {events:Array.from({length:40},(_,i)=>event(String(i)))}});assert.equal((await c.fetchEspnSchedule()).length,40);assert.equal(calls,2)});
test('sparse season tolerates failed weeks and deduplicates',async()=>{let calls=0;const c=setup(async()=>{calls++;if(calls===2)throw Error('offline');return {events:[event('1')]}});assert.equal((await c.fetchEspnSchedule()).length,1);assert.equal(calls,30)});

test('shared game identity preserves legacy ID and isolates leagues',()=>{const c=setup();const g=c.normalizeEspn({events:[event('1')]},new Set())[0];assert.equal(g.id,'1');assert.equal(g.gameKey,'nfl:1');assert.equal(g.sportId,'football');assert.equal(run(c,'ggGameIdentity("mls","1")'),'mls:1')});
test('invalid first occurrence does not suppress valid game',()=>{const c=setup();assert.equal(c.normalizeEspn({events:[event('1','bad'),event('1')]},new Set()).length,1)});
test('daily groups sort local calendar dates and ignore invalid dates',()=>{const c=setup();assert.equal(run(c,'ggGroupGamesByDate([{dateTime:new Date(2026,8,11,12)},{dateTime:new Date(2026,8,10,12)},{dateTime:"bad"}]).map(g=>g.key).join()'),'2026-09-10,2026-09-11')});
test('FLIP skips offscreen and subpixel movements',()=>{const c=setup();assert.equal(c.ggVisibleFlipOffset({top:100,bottom:200},{top:150,bottom:250},800),-50);assert.equal(c.ggVisibleFlipOffset({top:900,bottom:1000},{top:950,bottom:1050},800),null);assert.equal(c.ggVisibleFlipOffset({top:100,bottom:200},{top:100.5,bottom:200.5},800),null)});
test('FLIP animates only displaced visible siblings',()=>{const c=setup();const calls=[];const active={animate(){throw Error('active card animated')}};const sibling={animate(frames,timing){calls.push({frames,timing});return 'animation'}};const animations=[];c.ggAnimateDisplacedCards([{el:active,old:{top:10,bottom:50},next:{top:20,bottom:60}},{el:sibling,old:{top:100,bottom:200},next:{top:150,bottom:250}}],active,800,{duration:240},animations);assert.equal(calls.length,1);assert.equal(calls[0].frames[0].transform,'translateY(-50px)');assert.equal(animations[0],'animation')});

test('NFL weekly groups preserve empty weeks and chronological order',()=>{const c=setup();const weeks=c.ggNflScheduleWeeks([{seasonType:2,weekNumber:2,dateTime:'2026-09-17T00:00:00Z'}]);assert.equal(weeks.length,25);assert.deepEqual(Array.from(weeks.slice(-4),w=>w.key),['3:1','3:2','3:3','3:5']);assert.equal(weeks[0].key,'1:1');assert.equal(weeks.find(w=>w.key==='2:2').hasGames,true);assert.equal(weeks.find(w=>w.key==='2:1').hasGames,false)});
test('current NFL week advances exactly six hours after last kickoff',()=>{const c=setup();const games=[{seasonType:2,weekNumber:1,dateTime:'2026-09-10T00:00:00Z'},{seasonType:2,weekNumber:2,dateTime:'2026-09-17T00:00:00Z'}];const weeks=c.ggNflScheduleWeeks(games);assert.equal(c.ggNflCurrentWeek(weeks,games,Date.parse('2026-09-10T05:59:59Z')).key,'2:1');assert.equal(c.ggNflCurrentWeek(weeks,games,Date.parse('2026-09-10T06:00:00Z')).key,'2:2');assert.equal(c.ggNflCurrentWeek(c.ggNflScheduleWeeks([]),[],0),null)});
test('schedule registry dispatches weekly and daily modes',()=>{const c=setup();assert.equal(c.ggScheduleGroups('nfl',[]).length,25);assert.equal(c.ggScheduleGroups('mls',[{dateTime:new Date(2026,8,10,12)}])[0].key,'2026-09-10');assert.throws(()=>c.ggScheduleGroups('bad',[]),/Unknown league/)});
test('NFL unknown kickoff never invents watch providers',()=>{const c=setup();assert.equal(c.getProviderKeysForGame({kickoffTbd:true,network:'TBD'}).length,0)});
test('NFL radio information-only station prioritizes subscription audio',()=>{const c=setup();c.teamShortName=(name)=>name;c.radioStationForAbbr=abbr=>abbr==='JAX'?{short:'Station',name:'Station',type:'radio-info'}:null;assert.equal(c.radioOptionsForGame({homeAbbr:'JAX',awayAbbr:'NE'})[0].label,'NFL+ Audio')});

test('NFL standings count wins ties and division games without duplicates',()=>{const c=setup();const teams=[{id:'A',name:'A'},{id:'B',name:'B'}];const divisions={AFC:{East:['A','B']}};const game={id:'1',seasonType:2,seasonYear:2026,awayAbbr:'A',homeAbbr:'B',awayScore:7,homeScore:0};const tie={...game,id:'2',homeScore:7};const result=c.ggNflDivisionStandings([game,game,tie,{...game,id:'3',seasonType:1}],teams,divisions,2026,()=>true,()=>true);assert.equal(result.completed,2);assert.equal(result.groups[0].entries[0].overall.join(','),'1,0,1');assert.equal(result.groups[0].entries[1].division.join(','),'0,1,1')});
test('NFL fantasy receiving scoring and actual TE position',()=>{const c=setup();const summary={boxscore:{players:[{team:{abbreviation:'SEA'},statistics:[{name:'receiving',labels:['REC','YDS','TD'],athletes:[{athlete:{id:'1',displayName:'Test Player',position:{abbreviation:'TE'}},stats:['5','60','1']}]}]}]}};const p=c.extractFantasyLeadersFromEspnSummary(summary)[0];assert.equal(p.position,'TE');assert.equal(p.points,17);assert.equal(c.ggNflFantasyScore(p,.5),14.5);assert.equal(c.ggNflFantasyScore(p,0),12)});
test('NFL fantasy roster parsing recognizes tight ends and kickers',()=>{const c=setup();const rows=c.fantasyRosterEntries({athletes:[{id:'1',displayName:'A',position:{name:'Tight End'}},{id:'2',displayName:'B',position:{abbreviation:'PK'}}]});assert.equal(rows.map(x=>x.position).join(','),'TE,K')});
test('waiver validation rejects wrong seasons and invalid weeks',()=>{const c=setup();const p={name:'A',team:'SEA',position:'RB',rostered:'Low'};const data={season:2026,weeks:{'12':{players:[p]}}};assert.equal(c.validWaiverPayload(data),true);assert.equal(c.validWaiverPayload(data,2027),false);assert.equal(c.validWaiverPayload({...data,weeks:{'19':{players:[p]}}}),false);assert.equal(c.ggNflWaiverWeek('2:12'),12);assert.equal(c.ggNflWaiverWeek('3:1'),null)});
test('fantasy cache prefixes preserve NFL and isolate soccer',()=>{const c=setup();assert.equal(run(c,'ggLeagueCacheKey("nfl","gridironGuide.realFantasy.v4.")'),'gridironGuide.realFantasy.v4.');assert.equal(run(c,'ggLeagueCacheKey("mls","gridironGuide.realFantasy.v4.")'),'gridironGuide.mls.realFantasy.v4.')});

test('NFL week fallback preserves 2026 boundaries and uses game season in later years',()=>{const c=setup();assert.equal(c.ggNflWeekKey({dateTime:'2026-09-06T00:00:00Z'}),'2:1');assert.equal(c.ggNflWeekKey({dateTime:'2027-09-12T00:00:00Z',seasonYear:2027}),'2:2');assert.equal(c.ggNflWeekKey({dateTime:'invalid'}),'');assert.equal(c.ggNflWeekKey({dateTime:'invalid',seasonType:3,weekNumber:5}),'3:5')});
test('NFL network classification prioritizes explicit streaming and parent networks',()=>{const c=setup();assert.equal(c.classifyBroadcastNetwork({network:'Netflix'}),'NETFLIX');assert.equal(c.classifyBroadcastNetwork({network:'Peacock'}),'PEACOCK_EXCLUSIVE');assert.equal(c.classifyBroadcastNetwork({network:'NBC / Peacock'}),'NBC');assert.equal(c.classifyBroadcastNetwork({network:'CBS 2'}),'CBS')});
test('Sunday Ticket window excludes postseason and non-Sunday games',()=>{const c=setup();const g={network:'CBS',dateTime:new Date(2026,10,29,13),seasonType:2};assert.equal(c.isSundayTicketWindow(g),true);assert.equal(c.isSundayTicketWindow({...g,seasonType:3}),false);assert.equal(c.isSundayTicketWindow({...g,dateTime:new Date(2026,10,30,13)}),false)});
test('broadcast names deduplicate primary and alternate feeds',()=>{const c=setup();assert.equal(c.getBroadcastNames({network:'NBC',broadcasts:[{name:'NBC'},{shortName:'Peacock'}]}).join(','),'NBC,Peacock')});

test('soccer normalization keeps zero score, clock and isolated identity',()=>{const c=setup();const e=event('1');e.competitions[0].status={type:{state:'in'},displayClock:"67'"};const g=c.ggSoccerNormalize({events:[e,e]},'mls');assert.equal(g.length,1);assert.equal(g[0].gameKey,'mls:1');assert.equal(g[0].awayScore,'0');assert.equal(g[0].clock,"67'")});
test('soccer providers never invent NFL access',()=>{const c=setup();assert.equal(c.ggSoccerProviders({broadcasts:[]}).length,0);assert.equal(c.ggSoccerProviders({broadcasts:['Apple TV','Apple TV']}).length,1);assert.equal(c.ggSoccerProviders({broadcasts:['Peacock']})[0].label,'Peacock')});
test('soccer date query spans adjacent dates at month boundary',()=>{const c=setup();assert.equal(c.ggSoccerDateRange('2026-12-01'),'20261130-20261202')});
test('soccer fetch isolates league and local date',async()=>{const c=setup();let url;const e=event('2',new Date(2026,10,28,12).toISOString());const games=await c.ggSoccerFetch('epl','2026-11-28',async u=>{url=u;return {events:[e]}});assert.match(url,/soccer\/eng\.1\/scoreboard/);assert.equal(games.length,1);assert.equal(games[0].leagueId,'epl')});

test('team radio colors work with scoped icons and fall back when the palette is unavailable',()=>{
  const ctx=vm.createContext({window:{addEventListener(){}},document:{addEventListener(){}}});
  vm.runInContext(source('js/core/media-popover.js'),ctx);
  const station={league:'nba',abbr:'TOR',colors:[]};
  assert.equal(ctx.ggRadioTint(station),'');
  vm.runInContext(source('js/core/team-icons.js'),ctx);
  assert.match(ctx.ggRadioTint(station),/--radio-primary:#[0-9a-f]{6}/i);
  assert.equal(ctx.ggRadioTint({label:'SiriusXM'}),'');
  assert.equal(ctx.ggRadioTint({league:'cfb',abbr:'UNKNOWN'}),'');
});

test('NHL and NBA recover when ranges and the primary daily feed fail',async()=>{
 const c=setup();
 for(const league of ['nhl','nba']){
  const games=await c.ggSoccerFetch(league,'2026-11-28',async url=>{
   if(new URL(url).hostname!=='site.web.api.espn.com'||!url.endsWith('?dates=20261128'))throw Error('Unavailable');
   return {events:[event('2',new Date(2026,10,28,12).toISOString())]};
  });
  assert.equal(games.length,1);
  assert.equal(games[0].leagueId,league);
 }
});

test('NFL joins January, repairs a missing week and accepts a flex without duplicates',async()=>{
  const calls=[];
  const regular=Array.from({length:40},(_,i)=>event(String(i)));
  const game=(id,week,date)=>({...event(id,date),week:{number:week}});
  const c=setup(async url=>{
    calls.push(url);
    if(url.endsWith('dates=2026'))return {events:[...regular,game('a',17,'2027-01-01T01:15Z')]};
    if(url.endsWith('dates=2027'))return {events:[game('b',17,'2027-01-03T18:00Z'),{...event('other','2027-09-01'),season:{year:2027,type:2}}]};
    assert.match(url,/seasontype=2&week=17$/);
    return {events:[game('b',17,'2027-01-04T01:20Z'),game('c',17,'2027-01-05T01:15Z')]};
  });
  const games=await c.fetchEspnSchedule([],['a','b','c'].map(id=>[id,'',17]));
  assert.equal(calls.length,3);
  assert.equal(games.length,43);
  assert.equal(games.find(g=>g.id==='b').dateTime,'2027-01-04T01:20Z');
});

test('NFL preserves TBD times and routes the 2026 postseason finale to the Super Bowl slot',()=>{
  const c=setup();
  const pending=event('week18','2027-01-10T05:00Z');
  pending.status.type.shortDetail='TBD';
  const sb={...event('sb','2027-02-14T23:30Z'),season:{year:2026,type:3},week:{number:4}};
  const games=c.normalizeEspn({events:[pending,sb]},new Set());
  assert.equal(games[0].kickoffTbd,true);
  assert.equal(c.ggNflWeekKey(games[1]),'3:5');
});
