import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const src=fs.readFileSync('js/core/game-leaders.js','utf8');
function setup(){
 const calls=[];
 const c={AbortSignal,GG_LEAGUES:{cfb:{summary:"https://example.org/summary"}},fetch:async url=>{
   calls.push(url);
   const data=url.endsWith('/roster')?{athletes:[{items:[{id:'2',position:{abbreviation:'TE'}}]}]}:
     {athlete:{id:url.split('/').pop(),team:{id:url.endsWith('/3')?'68':'99'},position:{abbreviation:'WR'}}};
   return {ok:true,json:async()=>data};
 }};
 vm.runInNewContext(src,c);
 return {c,calls};
}
test('college leaders use matching IDs, preserve known positions and reject mismatched teams',async()=>{
 const {c,calls}=setup();
 const raw={header:{competitions:[{competitors:[{homeAway:'away',team:{id:'68'}}]}]},leaders:[{leaders:[{leaders:[{athlete:{id:'1',position:{abbreviation:'QB'}}}]}]}]};
 for(let i=0;i<2;i++){
   const data={away:[1,2,3,4].map(athleteId=>({athleteId})),home:[{athleteId:5,position:'RB'}]};
   await c.ggCollegePositions(raw,data);
   assert.deepEqual(data.away.map(p=>p.position),['QB','TE','WR',undefined]);
   assert.equal(data.home[0].position,'RB');
 }
 assert.equal(calls.length,3);
});
test('long names keep accessible full text and no guessed position',()=>{
 const {c}=setup();
 const html=c.ggFootballLeaderIdentity({name:'Alexander Richardson Jr.'},String);
 assert.match(html,/aria-label="Alexander Richardson Jr\."/);
 assert.match(html,/A\. Richardson Jr\./);
 assert.doesNotMatch(html,/fantasy-tag/);
});
