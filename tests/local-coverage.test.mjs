import test from 'node:test';
import assert from 'node:assert/strict';
import {parseCoverage,coverageWeek,validateCoverage} from '../scripts/update-local-coverage.mjs';
const html=`<h1>Week 13 NFL TV Coverage Maps by Market &amp; County</h1>
<script>window.SM_GAME_WINDOWS = {"/game_data/NFL/2026/2026_Week13_FOX_Single.json":{"early":{"games":["San Francisco 49ers at New York Giants"]},"late":{"games":["Philadelphia Eagles at Arizona Cardinals"]}}};</script>
<table class="nfl-top-markets"><thead><tr><th>TV market</th><th>CBS Early</th><th>CBS Late</th><th>FOX Single</th></tr></thead><tbody>
<tr><th><a>New York City</a></th><td>Bengals at Browns</td><td>Bills at Patriots</td><td>49ers at Giants</td></tr>
<tr><th>Phoenix</th><td>Commanders at Titans</td><td>—</td><td>Eagles at Cardinals</td></tr>
<tr><td colspan="4">All other markets, A–Z</td></tr></tbody></table>`;
test('current HTML table produces team codes, aliases and exact single-game windows',()=>{
 const rows=parseCoverage(html);assert.equal(rows.length,5);
 assert.ok(rows.some(r=>r.market==='New York'&&r.game==='SF@NYG'&&r.slot==='FOX:EARLY'));
 assert.ok(rows.some(r=>r.market==='Phoenix'&&r.game==='PHI@ARI'&&r.slot==='FOX:LATE'));
 assert.ok(rows.some(r=>r.game==='WSH@TEN'&&r.slot==='CBS:EARLY'));
 assert.ok(rows.every(r=>r.week==='13'&&r.station===''));
});
test('unknown kickoff metadata, missing week and unknown teams never invent assignments',()=>{
 assert.ok(!parseCoverage(html.replace(/<script>[\s\S]*?<\/script>/,'')).some(r=>r.network==='FOX'));
 assert.equal(parseCoverage(html.replace('Week 13 NFL TV','NFL TV')).length,0);
 assert.ok(!parseCoverage(html.replaceAll('Bengals at Browns','Unknown at Browns')).some(r=>r.game==='CIN@CLE'));
});
test('doubleheader headers and missing assignments work without single-window metadata',()=>{
 const rows=parseCoverage(html.replaceAll('FOX Single','FOX Late'));
 assert.ok(rows.some(r=>r.game==='SF@NYG'&&r.slot==='FOX:LATE'));
 assert.ok(!rows.some(r=>r.game.includes('undefined')));
});

test('partial and empty sources preserve the published feed',async()=>{
 const {mkdtemp,writeFile,readFile,rm}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os');const {join}=await import('node:path');const {createServer}=await import('node:http');const {spawn}=await import('node:child_process');
 const {realpath}=await import('node:fs/promises');const root=await realpath(await mkdtemp(join(tmpdir(),'coverage-')));await import('node:fs/promises').then(fs=>fs.mkdir(join(root,'scripts')));
 await writeFile(join(root,'scripts/update-local-coverage.mjs'),await readFile(new URL('../scripts/update-local-coverage.mjs',import.meta.url)));
 const original={season:2026,updatedAt:'2026-11-23T22:47:00Z',weeks:{12:{markets:{Saved:{'CBS:EARLY':{game:'CIN@CLE'}}}}}};
 let body=html;const server=createServer((req,res)=>res.end(body));await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const run=()=>new Promise(resolve=>{const p=spawn(process.execPath,[join(root,'scripts/update-local-coverage.mjs')],{env:{...process.env,COVERAGE_SOURCE_URL:'http://127.0.0.1:'+server.address().port}});p.on('close',resolve)});
 try{
 await writeFile(join(root,'local-coverage-2026.json'),JSON.stringify(original));assert.equal(await run(),coverageWeek()?1:0);
 assert.deepEqual(JSON.parse(await readFile(join(root,'local-coverage-2026.json'))),original);
 body='<html>No assignments</html>';assert.equal(await run(),coverageWeek()?1:0);
 const retained=JSON.parse(await readFile(join(root,'local-coverage-2026.json')));assert.deepEqual(retained.weeks,original.weeks);assert.equal(retained.updatedAt,original.updatedAt);
 }finally{server.close();await rm(root,{recursive:true,force:true})}
});

test('weekly rollover covers retries and January, then stops',()=>{
 const at=d=>coverageWeek(new Date(d+'T12:00:00Z'));
 assert.equal(at('2026-12-15').week,'14');
 for(const day of [16,17,18,20]) assert.deepEqual(at('2026-12-'+day),{week:'15',path:'nfl-12202026.html'});
 assert.deepEqual(at('2027-01-06'),{week:'18',path:'nfl-01102027.html'});
 assert.equal(at('2027-01-13'),null);
});
test('reject stale, truncated, conflicting or single-network updates',()=>{
 const rows=Array.from({length:210},(_,i)=>({market:'M'+i,network:'CBS',slot:'CBS:LATE',week:'15',game:'DAL@LAR'}));
 assert.throws(()=>validateCoverage(rows,'15'),/FOX/);
 rows.push({...rows[0],network:'FOX',slot:'FOX:LATE',game:'NYJ@ARI'});
 assert.equal(validateCoverage(rows,'15'),rows);
 assert.throws(()=>validateCoverage(rows,'16'),/stale/);
 assert.throws(()=>validateCoverage(rows.slice(0,105),'15'),/Incomplete/);
 assert.throws(()=>validateCoverage([...rows,{...rows[0],game:'CLE@NYG'}],'15'),/Conflicting/);
});
