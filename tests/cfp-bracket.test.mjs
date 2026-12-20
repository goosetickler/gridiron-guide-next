import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../js/sports/cfb/bracket.js',import.meta.url),'utf8');
const rounds=vm.runInNewContext(source+'\nggCfpRounds');
const final=(awayAbbr,homeAbbr,awayScore,homeScore,dateTime)=>({awayAbbr,homeAbbr,awayScore,homeScore,dateTime,status:'post'});
const first=[final('BOIS','TEX',18,44,'2026-12-19T20:30Z'),final('IU','BYU',21,31,'2026-12-19T01:00Z'),
 final('IOWA','TENN',25,24,'2026-12-19T17:00Z'),final('TTU','MIA',33,35,'2026-12-20T00:30Z')];
const pairs=r=>Array.from(r.games,g=>Array.from(g.sides,s=>s.id));
test('CFP Eastern dates and fixed paths advance all first-round winners',()=>{
 assert.deepEqual(pairs(rounds(first)[1]),[['TEX','WAKE'],['BYU','UGA'],['IOWA','ND'],['MIA','UTAH']]);
});
test('CFP live leaders and games on other dates cannot advance',()=>{
 const r=rounds([{...first[0],status:'in'}, {...first[1],dateTime:'2026-11-10T12:00Z'}]);
 assert.equal(r[0].games[0].live,true);
 assert.equal(r[0].games[0].sides[0].score,18);
 assert.ok(r[1].games.every(g=>!g.sides[0].id));
});
test('CFP neutral site home order, shutout, and championship advancement',()=>{
 const games=[...first,final('WAKE','TEX',0,10,'2027-01-02T01:00Z'),final('BYU','UGA',20,10,'2027-01-01T21:00Z'),
 final('IOWA','ND',7,14,'2027-01-01T17:00Z'),final('MIA','UTAH',10,7,'2026-12-31T00:30Z'),
 final('BYU','TEX',21,0,'2027-01-15T00:30Z'),final('ND','MIA',7,14,'2027-01-16T00:30Z')];
 const r=rounds(games);
 assert.deepEqual(pairs(r[2]),[['TEX','BYU'],['ND','MIA']]);
 assert.deepEqual(pairs(r[3]),[['BYU','MIA']]);
});
