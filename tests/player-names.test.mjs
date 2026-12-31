import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const source=readFileSync(new URL('../js/core/game-leaders.js',import.meta.url),'utf8');
const parse=vm.runInNewContext(source+'\nggParseLeaders');
const team={abbreviation:'A'}, game={awayAbbr:'A',homeAbbr:'B'};
const athlete={id:'1',fullName:'Martin Ødegaard',displayName:'M. Ødegaard',shortName:'Ødegaard'};

test('box scores and rosters prefer the full player name',()=>{
  for(const [league,label] of Object.entries({nba:'PTS',nhl:'G',mls:'G',epl:'G',cfb:'REC'})){
    const boxscore={players:[{team,statistics:[{labels:[label],athletes:[{athlete,stats:['3']}]}]}]};
    const rosters=[{team,roster:[{athlete,stats:[{abbreviation:label,value:3}]}]}];
    for(const raw of [{boxscore},{rosters}]){
      assert.equal(parse(raw,league,game).away[0]?.name,athlete.fullName,league);
    }
  }
});

test('season leaders use full, display, then short names and skip nameless entries',()=>{
  const players=[athlete,{displayName:'Bukayo Saka',shortName:'B. Saka'},{shortName:'C. Gakpo'}];
  const leaders=[{},...players].map(athlete=>({leaders:[{athlete,displayValue:'8'}]}));
  for(const league of ['cfb','nfl','nba','nhl','epl','mls']){
    const rows=parse({leaders:[{team,leaders}]},league,game).away;
    assert.deepEqual(Array.from(rows,p=>p.name),['Martin Ødegaard','Bukayo Saka','C. Gakpo'],league);
  }
});
