import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

test('US bundles use exact channels, package and saved settings',()=>{
  const plan={value:'both',addEventListener(){}};
  const storage=new Map([['gridironGuide.enabledProviders.settings.v5','["hulu"]']]);
  const window={};
  const document={getElementById:id=>id==='slingPlan'?plan:{value:'sling'},
    querySelector:selector=>({classList:{contains:()=>!selector.includes('fubo')}})};
  vm.runInNewContext(readFileSync(new URL('../js/core/tv-bundles.js',import.meta.url),'utf8'),
    {window,document,localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}});
  const {keys,extend}=window.ggBundles;
  assert.deepEqual(JSON.parse(storage.get('gridironGuide.enabledProviders.settings.v5')),['hulu','fubo','sling','apple','hbomax']);
  assert.deepEqual([...keys(['ESPN','ESPN2'])],['fubo','sling']);
  assert.equal(keys(['FOX','ABC','NBC','CBS','ESPN+','Apple TV','Tennis Channel Plus','TBD']).length,0);
  assert.equal(extend([{label:'ESPN',regional:true}]).length,1);
  assert.equal(extend([{label:'ESPN'}])[0].key,'sling');
  assert.deepEqual([...keys(['USA Net'])],['sling']);
  assert.deepEqual([...keys(['Tennis Channel'])],['fubo']);
  assert.deepEqual([...keys(['NBA TV','NBC Sports Network'])],['fubo']);
  assert.equal(keys(['NBA League Pass','Spectrum SportsNet','Prime Video']).length,0);
  plan.value='blue';
  assert.deepEqual([...keys(['ESPN'])],['fubo']);
  plan.value='orange';
  assert.deepEqual([...keys(['NFL Network','FS1'])],['fubo']);
});

test('Apple TV preference persists and only affects matching feeds',()=>{
  const storage=new Map([['gridironGuide.hboMax.v1','1'],['gridironGuide.bundles.v1','1'],['gridironGuide.appleTV.v1','1'],['gridironGuide.enabledProviders.settings.v5','["fox"]']]);
  const window={};
  let active=false;
  const document={getElementById:id=>id==='slingPlan'?{addEventListener(){}}:{value:'apple'},
    querySelector:()=>({classList:{contains:()=>active}})};
  vm.runInNewContext(readFileSync(new URL('../js/core/tv-bundles.js',import.meta.url),'utf8'),
    {window,document,localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}});
  const feeds=[{label:'FOX'},{label:'Apple TV'}];
  assert.equal(storage.get('gridironGuide.enabledProviders.settings.v5'),'["fox"]');
  assert.deepEqual(window.ggBundles.extend(feeds),[feeds[0]]);
  active=true;
  assert.equal(window.ggBundles.extend(feeds)[0],feeds[1]);
  assert.equal(window.ggBundles.extend([feeds[0]]).length,1);
});

test('CFP simulcasts require a listed event ID and TNT, and HBO Max can be disabled',()=>{
  const window={};
  let active=true;
  const document={getElementById:id=>id==='slingPlan'?{addEventListener(){}}:{value:'hbomax'},
    querySelector:s=>({classList:{contains:()=>active&&s.includes('hbomax')}})};
  vm.runInNewContext(readFileSync(new URL('../js/core/tv-bundles.js',import.meta.url),'utf8'),
    {window,document,localStorage:{getItem:()=>null,setItem(){}}});
  const {extend,channel,namesFor,fallback}=window.ggBundles;
  assert.equal(new URL(channel('ABC').url).hostname,'abc.com');
  for(const id of ['401874297','401874298','401874299','401874320','401874300']){
    const game={id,broadcasts:['TNT']};
    const feeds=namesFor(game,'cfb').map(channel);
    assert.deepEqual([...feeds].map(p=>p.key),['tnt','tbs','trutv','hbomax']);
    active=true;
    assert.equal(extend(feeds)[0].key,'hbomax');
    active=false;
    assert.equal(extend(feeds).length,3);
    assert.deepEqual([...namesFor({...game,id:'401874295'},'cfb')],['TNT']);
    assert.deepEqual([...namesFor(game,'nba')],['TNT']);
    assert.deepEqual([...namesFor({...game,broadcasts:['ABC']},'cfb')],['ABC']);
  }
  assert.equal(fallback(['TBD','Local 12']),'Local 12');
});

test('Fubo routes eligible Premier League broadcasts to its US league schedule',()=>{
  const window={};
  let enabled=true;
  const document={getElementById:id=>id==='slingPlan'?{addEventListener(){}}:{value:'fubo'},
    querySelector:()=>({classList:{contains:()=>enabled}})};
  vm.runInNewContext(readFileSync(new URL('../js/core/tv-bundles.js',import.meta.url),'utf8'),
    {window,document,localStorage:{getItem:()=>null,setItem(){}}});
  const url=(label,league='epl')=>window.ggBundles.extend([{label}],league).find(p=>p.key==='fubo')?.url;
  for(const name of ['NBC','NBCSN','Telemundo','Universo','NBC Universo'])
    assert.equal(url(name),'https://www.fubo.tv/welcome/leagues/3605402');
  for(const name of ['Peacock','USA Net','USA Network'])assert.equal(url(name),undefined);
  assert.equal(url('FS1','mls'),'https://www.fubo.tv/welcome/gamefinder');
  enabled=false;
  assert.equal(url('NBCSN'),undefined);
});

test('NBA NBC simulcasts prioritize enabled Peacock without changing regional or other sports feeds',()=>{
  let enabled=true;
  const ctx=vm.createContext({document:{
    getElementById:()=>({value:'fubo',addEventListener(){}}),
    querySelector:s=>({classList:{contains:()=>!s.includes('peacock')||enabled}})
  }});
  ctx.window=ctx;
  for(const file of ['core/tv-bundles','sports/nba/media'])
    vm.runInContext(readFileSync(new URL('../js/'+file+'.js',import.meta.url),'utf8'),ctx);
  const choices=(...broadcasts)=>ctx.ggBundles.extend(ctx.ggNbaProviders({broadcasts}),'nba');
  const labels=list=>Array.from(list,p=>p.label);
  assert.deepEqual(labels(choices('NBC')),['Peacock','NBC']);
  assert.equal(choices('NBA on NBC')[0].url,'https://www.peacocktv.com/sports/nba');
  assert.equal(choices('NBC')[1].url,'https://www.nbcsports.com/watch/schedule');
  assert.deepEqual(labels(choices('NBCSN','Peacock')),['Peacock','NBCSN','Fubo']);
  assert.equal(choices('NBC Sports Network')[1].url,'https://www.nbcsports.com/watch/schedule');
  assert.deepEqual(labels(choices('NBCSCA')),['NBC Sports California']);
  assert.deepEqual(labels(ctx.ggBundles.extend([{label:'NBC'}],'nhl')),['NBC']);
  enabled=false;
  assert.deepEqual(labels(choices('NBC','Peacock')),['NBC']);
  assert.deepEqual(labels(choices('NBCSN')),['Fubo','NBCSN']);
});
