import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../js/sports/cfb/bracket.js',import.meta.url),'utf8');
const rounds=vm.runInNewContext(source+'\nggCfpRounds');
const final=(id,awayAbbr,homeAbbr,awayScore,homeScore,dateTime)=>({id,awayAbbr,homeAbbr,awayScore,homeScore,dateTime,status:'post'});
const first=[final('401874297','BOIS','TEX',18,44,'2026-12-19T20:30Z'),final('401874295','IU','BYU',21,31,'2026-12-19T01:00Z'),
 final('401874296','IOWA','TENN',25,24,'2026-12-19T17:00Z'),final('401874298','TTU','MIA',33,35,'2026-12-20T00:30Z')];
const pairs=r=>Array.from(r.games,g=>Array.from(g.sides,s=>s.id));
test('CFP event IDs and fixed paths advance all first-round winners',()=>{
 assert.deepEqual(pairs(rounds([...first].reverse())[1]),[['TEX','WAKE'],['BYU','UGA'],['IOWA','ND'],['MIA','UTAH']]);
});
test('CFP live leaders and unrelated event IDs cannot advance',()=>{
 const r=rounds([{...first[0],status:'in'}, {...first[1],id:'other'}]);
 assert.equal(r[0].games[0].live,true);
 assert.equal(r[0].games[0].sides[0].score,18);
 assert.ok(r[1].games.every(g=>!g.sides[0].id));
});
test('CFP neutral site home order, shutout, and championship advancement',()=>{
 const games=[...first,final('401874321','WAKE','TEX',0,10,'2027-01-02T01:00Z'),final('401874342','BYU','UGA',20,10,'2027-01-01T21:00Z'),
 final('401874320','IOWA','ND',7,14,'2027-01-01T17:00Z'),final('401874299','MIA','UTAH',10,7,'2026-12-31T00:30Z'),
 final('401874300','BYU','TEX',21,0,'2027-01-15T00:30Z'),final('401874301','ND','MIA',7,14,'2027-01-16T00:30Z')];
 const r=rounds(games);
 assert.equal(r[1].games[0].sides.find(s=>s.id==='WAKE').score,0);
 assert.equal(r[2].games[0].winner,'BYU');
 assert.deepEqual(pairs(r[2]),[['TEX','BYU'],['ND','MIA']]);
 assert.deepEqual(pairs(r[3]),[['BYU','MIA']]);
});
