import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=readFileSync(new URL('../js/core/event-sports.js',import.meta.url),'utf8');
function fixture(game,live=[]){
  const ctx={ggLocalDateKey:d=>d.slice(0,10),ggEventFetch:async()=>[game],ggEventLiveFetch:async()=>live};
  vm.runInNewContext(source.slice(source.indexOf('async function ggTodayEvents')),ctx);
  return ctx.ggTodayEvents;
}
test('All Sports separates completed tennis sessions from the next day',async()=>{
  const load=fixture({id:'tennis/wta:1',tour:'WTA',status:'in',matches:[{id:'WTA:2',status:'in',dateTime:'2026-12-19T10:00Z'}]});
  const request=async()=>({events:[{id:1,groupings:[{grouping:{slug:'singles'},competitions:[2,3].map(id=>({
    id,date:id===2?'2026-12-19T10:00Z':'2026-12-20T11:00Z',status:{type:{state:id===2?'post':'pre'}},
    competitors:['A','B'].map(displayName=>({athlete:{displayName}}))
  }))}]}]});
  const sat=await load('tennis','2026-12-19',request,[]);
  assert.equal(sat[0].status,'post');
  assert.equal(sat[0].matches.length,1);
  assert.equal((await load('tennis','2026-12-20',request,[]))[0].status,'pre');
  assert.equal((await load('tennis','2026-12-19',async()=>{throw Error()},sat))[0].status,'post');
});
test('All Sports updates scheduled MMA cards without losing provider info',async()=>{
  const game={id:'scheduled',eventName:'PFL Lyon',status:'pre',dateTime:'2020-01-01T12:00Z',networks:['ESPN+']};
  const load=fixture(game,[{eventName:game.eventName,status:'post',fights:[{result:'Winner'}]}]);
  const [card]=await load('mma','2020-01-01',null,[]);
  assert.equal(card.status,'post');
  assert.equal(card.fights[0].result,'Winner');
  assert.equal(card.networks[0],'ESPN+');
  assert.equal((await fixture(game)('mma','2020-01-01',null,[card]))[0].status,'post');
});
test('All Sports retries blocked event requests on the alternate scoreboard host',async()=>{
  const load=fixture({id:'tennis/wta:1',tour:'WTA',status:'in',matches:[]});
  const hosts=[];
  const [card]=await load('tennis','2026-12-19',async url=>{
    hosts.push(new URL(url).hostname);
    if(hosts.length===1)throw new TypeError('Failed to fetch');
    return {events:[{id:1,groupings:[{grouping:{slug:'singles'},competitions:[
      {id:2,date:'2026-12-19T11:00Z',status:{type:{completed:true}},competitors:['A','B'].map(displayName=>({athlete:{displayName}}))}
    ]}]}]};
  },[]);
  assert.deepEqual(hosts,['site.api.espn.com','site.web.api.espn.com']);
  assert.equal(card.status,'post');
});
