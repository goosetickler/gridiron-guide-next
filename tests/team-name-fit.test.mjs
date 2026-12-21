import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const context={window:{}};
vm.runInNewContext(readFileSync(new URL('../js/core/team-card.js',import.meta.url),'utf8'),context);
const {ggTeamNameWidth:width,window:{ggTeamCard}}=context;
test('card labels preserve full names and escape punctuation',()=>{
  assert.match(ggTeamCard.label('Brighton & Hove Albion'),/>Brighton &amp; Hove Albion<\/span>/);
  assert.match(ggTeamCard.label('Trail Blazers'),/>Trail Blazers<\/span>/);
});
test('card sizing allows at most two balanced lines at word boundaries',()=>{
  assert.ok(Math.abs(width('Maple Leafs')-width('Maple'))<.001);
  assert.ok(width('New England Revolution')>=width('Revolution'));
  assert.ok(width('New York City FC')>width('York'));
  assert.ok(width('Timberwolves')>width('Wolves'));
});
