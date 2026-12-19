import test from 'node:test';
import assert from 'node:assert/strict';
import {parseLeague,enrich,ticketChecks} from '../scripts/nba-tv.mjs';
const row={id:'1',away:'GS',home:'TOR',dateTime:'2026-12-19T00:00Z',broadcasts:['Prime Video'],sources:['ESPN']};
const b=broadcasterDisplay=>({broadcasterDisplay});
const games=[{awayTeam:{teamTricode:'GSW'},homeTeam:{teamTricode:'TOR'},gameDateTimeUTC:row.dateTime,
  broadcasters:{homeTvBroadcasters:[b('TSN')],awayTvBroadcasters:[b('NBCSBA')],nationalTvBroadcasters:[b('Prime')],awayRadioBroadcasters:[b('Radio')]}}];
const parsed=parseLeague({leagueSchedule:{gameDates:[{games}]}});
test('merge explicit US TV coverage even with a national stream',()=>{
 const g=structuredClone(row);
 assert.equal(enrich([g],parsed,[]),1);
 assert.deepEqual(g.broadcasts,['Prime Video','NBC Sports Bay Area']);
 assert.equal(enrich([g],parsed.concat(parsed),[]),0);
 assert.equal(enrich([{...g,home:'MIL'}],parsed,[]),0);
 assert.equal(enrich([{...g,dateTime:'2026-12-19T00:30Z'}],parsed,[]),0);
});
test('team publications cover a missing league feed without guessing channels',()=>{
 const g=structuredClone(row);
 assert.equal(enrich([g],[],[{team:'GSW',source:'team',games:[[row.dateTime,'GSW','TOR',['NBC Sports Bay Area']]]}]),1);
 assert.deepEqual(g.broadcasts,['NBC Sports Bay Area','Prime Video']);
});
test('ticket metadata validates the opponent and local start without changing TV',()=>{
 const g=structuredClone(row);
 const html='<div class="eventItem entry"><a href="https://www.ticketmaster.ca/example"></a><span class="m-date__month">Dec </span><span class="m-date__day">18</span><span class="m-date__year">, 2026</span><a title="More Info">Toronto Raptors vs Golden State Warriors</a><span class="start"> 7:00 PM</span>';
 const events=new Map([['1',{competitions:[{competitors:[{homeAway:'away',team:{displayName:'Golden State Warriors'}}]}]}]]);
 assert.equal(ticketChecks([g],html.replace('Warriors','Kings'),events),0);
 assert.equal(ticketChecks([g],html,events),1);
 assert.deepEqual(g.broadcasts,row.broadcasts);
});
