import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const src=fs.readFileSync('js/core/sports-cache.js','utf8');
const html=fs.readFileSync('index.html','utf8');
const key=vm.runInNewContext(html.slice(html.indexOf('const ggDiscovery='),html.indexOf('ggSportsCache.init'))+';ggDiscovery.cacheKey');
function date(offset){
 const d=new Date();
 return new Date(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate()-(d.getDay()+6)%7+offset*7)).toISOString().slice(0,10);
}
function setup(values={}){
 let fail=false;
 const db=Object.assign(Object.create({
   getItem(k){return this[k]??null},removeItem(k){delete this[k]},
   setItem(k,v){if(fail){fail=false;throw Object.assign(Error(),{name:'QuotaExceededError'})}this[k]=v}
 }),values);
 const window={};
 vm.runInNewContext(src,{window,localStorage:db,document:{addEventListener(){}}});
 window.ggSportsCache.init(key);
 return {db,cache:window.ggSportsCache,quota(){fail=true}};
}
const row={games:[{id:1}],saved:1};
test('per-sport inclusive boundaries and session-only browsing',()=>{
 const {db,cache}=setup();
 for(const [id,n] of Object.entries({nba:2,nhl:2,tennis:2,epl:3,mls:3,mma:4,cfb:4}))
 for(const sign of [-1,1])for(const delta of [0,1]){
   const k=key(id,date(sign*(n+delta)));
   cache.save(k,row);
   assert.equal(!!db[k],!delta);
   assert.equal(cache.session.get(k),row);
 }
});
test('remove stale weeks and old schemas while retaining preferences and full seasons',()=>{
 const keep={'gridironGuide.favoriteTeams.v1':'["PIT"]','gridironGuide.followedGames.v1':'["1"]','gridironGuide.preferredProvider.v1':'auto','gridironGuide.seasonSchedule.v1':JSON.stringify(row),'gg.f1db.feed.v1':'{"sessions":[1]}'};
 const obsolete=key('tennis',date(0)).replace('events7','events6');
 const {db}=setup({...keep,[obsolete]:JSON.stringify(row),[key('nba',date(-3))]:JSON.stringify(row)});
 for(const k in keep)assert.equal(db[k],keep[k]);
 assert(!db[obsolete]&&!db[key('nba',date(-3))]);
});
test('oldest record evicted first under soft limit',()=>{
 const {db,cache}=setup();
 for(const n of [2,1,3])cache.save(key('mma',date(n)),{games:['x'.repeat(390000)],saved:n});
 assert(!db[key('mma',date(1))]&&db[key('mma',date(2))]&&db[key('mma',date(3))]);
});
test('quota retry and preservation of prior copy if no eviction possible',()=>{
 const {db,cache,quota}=setup();
 const k=key('nhl',date(0));
 cache.save(k,row);quota();cache.save(k,{games:[],saved:2});
 assert.equal(JSON.parse(db[k]).saved,1);
 cache.save(key('nba',date(0)),row);quota();cache.save(k,{games:[],saved:3});
 assert.equal(JSON.parse(db[k]).saved,3);
});
test('failed and partial refreshes preserve the saved week',async()=>{
 const {db,cache}=setup(),day=date(0),k=key('nba',day);
 cache.save(k,row);
 for(const partial of [false,true]){
 const context={league:'nba',day,cacheKey:()=>k,readCache:()=>row,activeRequest:null,navigator:{onLine:true},schedule:{querySelector:()=>null},shiftDay:(_,i)=>i,generation:0,ggDiscovery:{begin:()=>()=>{}},ggScheduleRequest(){},ggSoccerWeekFetch:async()=>{throw Error()},ggEventSport:()=>false,ggSoccerFetch:async(_,i)=>{if(!partial||i)throw Error();return []},ggLocalDateKey:()=>0,saveCache:(_,x)=>cache.save(k,x),games:row.games,render(){},refreshOfficial(){},scheduleNotice(){},console:{warn(){},error(){}}};
 const fn=html.slice(html.indexOf('async function load(quiet'),html.indexOf('async function load(quiet')+6000);
 const end=fn.indexOf('activeRequest=null',fn.indexOf('finally'));
 const stop=fn.indexOf('}}',end);
 vm.runInNewContext(fn.slice(0,stop+2),context);
 await context.load(true,true);
 assert.equal(JSON.parse(db[k]).saved,1);
 }
});
