import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const load=path=>readFileSync(new URL('../js/'+path+'.js',import.meta.url),'utf8');
const bracket=vm.runInNewContext(load('sports/nfl/bracket')+'\nggNflBracket');
const markup=vm.runInNewContext(load('core/bracket')+'\nggBracketMarkup');
const field={AFC:['A','B','C','D','E','F','G'],NFC:['H','I','J','K','L','M','N']};
const game=(week,away,home,winner)=>({week,away,home,winner});
const wild=[game(1,'G','B','G'),game(1,'F','C','C'),game(1,'E','D','D')];
const pair=g=>Array.from(g.sides,x=>x.id);
test('Wild Card pairs 7/2, 6/3 and 5/4 with a bye for 1',()=>{
 const rounds=bracket(field,'AFC',[]);
 assert.deepEqual(pair(rounds[0].games[0]),['A']);
 assert.deepEqual(Array.from(rounds[1].games,pair),[['G','B'],['F','C'],['E','D']]);
});
test('Wait for every final before NFL reseeding, then host lowest survivor',()=>{
 const incomplete=[...wild.slice(0,2),{...wild[2],winner:null,live:true}];
 assert.equal(pair(bracket(field,'AFC',incomplete)[2].games[0])[0],null);
 assert.deepEqual(Array.from(bracket(field,'AFC',wild)[2].games,pair),[['G','A'],['D','C']]);
});
test('Conference winners advance and Super Bowl home order comes from schedule',()=>{
 const games=[game(3,'B','A','B'),game(3,'J','H','H')];
 assert.deepEqual(pair(bracket(field,'NFC',games)[4].games[0]),['B','H']);
 games.push(game(5,'H','B','H'));
 assert.deepEqual(pair(bracket(field,'AFC',games)[4].games[0]),['H','B']);
});
test('Generic renderer supports a 16-team regional draw and zero scores',()=>{
 const games=Array.from({length:8},(_,i)=>({sides:[{id:i+1,score:0},{id:16-i}]}));
 const html=markup([{title:'East',games}],id=>'School '+id,String);
 assert.equal(html.match(/gg-match/g).length,8);
 assert.match(html,/School 16/);
 assert.match(html,/<strong>0<\/strong>/);
});
test('Regional bracket connects eight opening games through a single regional final',()=>{
 const rounds=[8,4,2,1].map(n=>({title:String(n),games:Array.from({length:n},()=>({sides:[{},{}]}))}));
 const html=markup(rounds,String,String);
 assert.equal(html.match(/gg-links/g).length,3);
 assert.equal(html.match(/gg-match/g).length,15);
 assert.ok(html.includes('M0 6.25H50V12.5H100'));
 assert.ok(html.includes('M0 18.75H50V12.5H100'));
});
