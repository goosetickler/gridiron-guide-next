import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const source=readFileSync(new URL('../js/core/combined.js',import.meta.url),'utf8');
const code=source.slice(source.indexOf(' function updateCard('),source.indexOf(' function render(){'));

test('All Sports skips unchanged data but honors settings invalidation and in-place edits',()=>{
  let calls=0;
  const group={original:'same'};
  const update=vm.runInNewContext(code+'\nupdateCard',{
    context:()=>({card(){calls++;return 'same'}})
  });
  const game={id:7,networks:['ABC']};
  update(group,'nba',game);
  update(group,'nba',structuredClone(game));
  assert.equal(calls,1);
  game.networks.push('ESPN');
  update(group,'nba',game);
  assert.equal(calls,2);
  group.signature=null;
  update(group,'nba',game);
  assert.equal(calls,3);
});

test('All Sports patches live numbers and clock only when all other markup matches',()=>{
  const score=n=>'<span class="team-score" data-score-side="away">'+n+'</span>';
  const clock=t=>'<div class="game-clock-top">'+t+'</div>';
  const group={original:score(99)+clock('1st'),classList:{contains:()=>true},querySelector:s=>s};
  const writes=[];
  const patch=vm.runInNewContext(code+'\npatchLiveFields',{
    document:{createElement:()=>({content:{querySelector:s=>s.includes('home')?null:{textContent:s.includes('away')?'103':'2nd'}}})},
    ggCardRefresh:{text:(s,value)=>writes.push(value)}
  });
  const next=score(103)+clock('2nd');
  assert.equal(patch(group,next),true);
  assert.deepEqual(writes,['103','2nd']);
  assert.equal(patch(group,next+'<b>FINAL</b>'),false);
  assert.equal(patch(group,next.replace('away','home')),false);
});
