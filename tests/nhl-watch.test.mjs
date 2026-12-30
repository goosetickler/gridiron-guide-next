import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

function choices({zip='',market='',source='',enabled=['espn','peacock','prime'],preferred='auto',home='CGY',away='SJ',feeds=[['NBCSCA','A']]}={}){
  const storage={'zip.v3':zip,'market.v1':market,'marketSource.v1':source};
  const ctx=vm.createContext({
    localStorage:{getItem:k=>storage[k.replace('gridironGuide.directv.','')]},
    document:{
      querySelector:s=>({classList:{contains:()=>enabled.includes(s.split('"')[1])}}),
      getElementById:()=>({value:preferred,addEventListener(){}})
    }
  });
  ctx.window=ctx;
  for(const file of ['tv-bundles','team-media'])vm.runInContext(fs.readFileSync('js/core/'+file+'.js','utf8'),ctx);
  const game={homeAbbr:home,awayAbbr:away,nhlFeeds:feeds.map(([network,market])=>({network,market,country:'US'}))};
  return Array.from(ctx.ggBundles.extend(ctx.ggTeamSportProviders('nhl',game),'nhl'));
}
test('San Diego ranks out-of-market ESPN+ first and retains NBC',()=>{
 const list=choices({zip:'92101'});
 assert.deepEqual(list.map(p=>p.label),['ESPN+','NBCSCA']);
 assert.match(list[0].url,/espn.com\/watch\/catalog\/.*\/nhl$/);
 assert.match(list[1].url,/nbcsports.com\/watch/);
 assert.equal(choices({zip:'92101',enabled:['peacock']})[0].label,'NBCSCA');
});
test('Peacock requires matching market and enabled preference',()=>{
 assert.equal(choices({zip:'95113'})[0].label,'Peacock');
 assert.equal(choices({zip:'92101',market:'San Francisco',source:'location estimate'})[0].label,'Peacock');
 assert.equal(choices({market:'Philadelphia',home:'PHI',feeds:[['NBCSP','H']]})[0].label,'Peacock');
 assert.equal(choices({market:'San Francisco',enabled:['espn']})[0].label,'NBCSCA');
 assert.equal(choices()[0].label,'NBCSCA');
});
test('either local team, nearby markets and national coverage prevent inferred ESPN+',()=>{
 for(const opts of [{home:'ANA',zip:'92101'},{market:'Las Vegas'},{feeds:[['NBCSCA','A'],['TNT','N']],market:'Boston'}])
   assert.ok(!choices(opts).some(p=>p.label==='ESPN+'));
});
test('regional partners prefer a stream over a guide without duplicating the feed',()=>{
 const opts={market:'Seattle-Tacoma',home:'SEA',feeds:[['KING','H'],['Prime Video','H']]};
 assert.deepEqual(choices(opts).map(p=>p.label),['Prime Video','KING']);
 assert.equal(choices({...opts,enabled:[],feeds:[['KING','H']]})[0].label,'KING');
 assert.equal(choices({home:'DET',feeds:[['DSN','H']]})[0].url,'https://www.mlb.com/tv/dsn');
});
test('an enabled preference wins between regional options without a market',()=>{
 const game={feeds:[['NESN','H'],['Prime Video','A']],home:'BOS',away:'DAL',preferred:'prime'};
 assert.equal(choices(game)[0].label,'Prime Video');
 assert.equal(choices({...game,enabled:[]})[0].label,'NESN');
});
