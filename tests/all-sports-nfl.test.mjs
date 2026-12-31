import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../js/core/combined.js',import.meta.url),'utf8');
const merge=vm.runInNewContext(source.split('\n(()=>{')[0]+'\nggTodayNflMerge');
test('All Sports stale and missing NFL games cannot reverse finals',()=>{
  const a={id:'1',status:'post'},b={id:'2',status:'final'};
  const rows=merge([{id:1,status:'pre'},{id:3,status:'in'}],[a,b]);
  assert.equal(rows.length,3);
  assert.equal(rows[0],a);
  assert.equal(rows[1],b);
  assert.equal(rows[2].status,'in');
});
test('All Sports live scores, final corrections and future games still update',()=>{
  const incoming=[{id:1,status:'post',score:21},{id:2,status:'in'},{id:3,status:'pre'}];
  const rows=merge(incoming,[{id:1,status:'post',score:20},{id:2,status:'pre'}]);
  for(const [i,row] of rows.entries())assert.equal(row,incoming[i]);
  assert.equal(rows.length,3);
});

test('All Sports sport badges partition the selected day All list and reset on date changes',()=>{
  const counts=vm.runInNewContext(source.split('\n(()=>{')[0]+'\nggTodaySportCounts');
  const monday=counts([{id:'nfl'},{id:'nba'},{id:'nba'},{id:'nhl'}]);
  assert.equal(monday.get('nfl'),1);
  assert.equal(monday.get('nba'),2);
  assert.equal([...monday.values()].reduce((a,b)=>a+b,0),4);
  assert.equal(counts([{id:'nhl'}]).has('nfl'),false);
  assert.equal(counts([]).size,0);
});
