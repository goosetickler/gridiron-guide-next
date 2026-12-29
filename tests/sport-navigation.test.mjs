import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=readFileSync(new URL('../js/core/sport-navigation.js',import.meta.url),'utf8');

test('switching sports releases old listeners and timers without disabling the new view',()=>{
  const timers=new Set();
  const create=vm.runInNewContext(source+'\nggSportScope',{
    AbortController,
    setInterval(fn){timers.add(fn);return fn},
    clearInterval(fn){timers.delete(fn)}
  });
  const button=new EventTarget();
  const calls=[];
  let previous;
  for(const sport of ['nba','nhl','today','f1','today']){
    previous?.dispose();
    const view=create();
    view.listen(button,'click',()=>calls.push(sport));
    view.every(()=>calls.push('refresh '+sport),30000);
    previous=view;
  }
  button.dispatchEvent(new Event('click'));
  for(const refresh of timers)refresh();
  assert.deepEqual(calls,['today','refresh today']);
  previous.dispose();
  assert.equal(timers.size,0);
});
