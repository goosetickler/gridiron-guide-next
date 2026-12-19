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
  assert.deepEqual(JSON.parse(storage.get('gridironGuide.enabledProviders.settings.v5')),['hulu','fubo','sling','apple']);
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
  const storage=new Map([['gridironGuide.bundles.v1','1'],['gridironGuide.appleTV.v1','1'],['gridironGuide.enabledProviders.settings.v5','["fox"]']]);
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
