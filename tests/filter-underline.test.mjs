import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';

const source=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('All Sports loads the underline tracker before mounting its filters',()=>{
  const scripts=Array.from(source('index.html').matchAll(/<script src="\.\/js\/core\/(dock|combined)\.js/g),m=>m[1]);
  assert.deepEqual(scripts,['dock','combined']);
  assert.match(source('js/core/combined.js'),/scope\.onExit\(ggTrackIndicator\(nav\)\)/);
});

const chrome=[process.env.CHROME_BIN,'/usr/bin/google-chrome','/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(file=>file&&existsSync(file));
test('All Sports underline slides to Live and Results and respects reduced motion',
  {skip:chrome?false:'Set CHROME_BIN to run the browser test'},()=>{
  const dir=mkdtempSync(join(tmpdir(),'gg-underline-'));
  try{
    const page=join(dir,'test.html');
    // Mount an empty row before its buttons, as the combined view does.
    writeFileSync(page,`<!doctype html><style>${source('css/dock.css')}
      .preview-filters{display:flex;width:380px}button{width:90px}button:last-child{width:110px}
    </style><div id="mobileDock"><nav class="preview-filters"></nav></div>
    <button id="ggHome"></button><button id="ggInbox"></button><button id="settingsBtn"></button>
    <script>${source('js/core/dock.js')}</script>
    <pre></pre><script>
    (async()=>{
      const row=document.createElement('nav');
      row.className='preview-filters combined-filters';
      document.querySelector('#mobileDock').append(row);
      const stop=ggTrackIndicator(row);
      const buttons=['All','Live','Favorites','Results'].map(label=>{
        const b=document.createElement('button');b.textContent=label;row.append(b);return b;
      });
      const x=()=>new DOMMatrix(getComputedStyle(row,'::after').transform).m41;
      const samples=[];
      for(const index of [0,1,0,3]){
        buttons.forEach((b,i)=>b.classList.toggle('active',i===index));
        await Promise.resolve();
        const start=x();
        const animations=row.getAnimations({subtree:true});
        const slide=animations.find(a=>a.transitionProperty==='transform');
        // Seek deterministically so slow CI machines cannot miss the middle frame.
        if(slide)slide.currentTime=slide.effect.getTiming().duration/2;
        const middle=x();
        animations.forEach(a=>a.finish());
        const rect=buttons[index].getBoundingClientRect();
        samples.push({start,middle,end:x(),target:rect.left-row.getBoundingClientRect().left+rect.width*.14});
      }
      stop();
      document.querySelector('pre').textContent=JSON.stringify(samples);
    })();
    </script>`);
    for(const reduced of [false,true]){
      const html=execFileSync(chrome,['--headless','--disable-background-networking','--no-first-run',
        '--user-data-dir='+dir,'--window-size=420,800','--dump-dom',
        ...(reduced?['--force-prefers-reduced-motion']:[]),pathToFileURL(page).href],
        {encoding:'utf8',timeout:20000,stdio:['ignore','pipe','pipe']});
      const samples=JSON.parse(html.match(/<pre>(.+?)<\/pre>/)[1]);
      for(const [i,{start,middle,end,target}] of samples.entries()){
        assert.ok(Math.abs(end-target)<0.1,JSON.stringify(samples));
        if(reduced)assert.equal(start,end);
        else if(i){
          assert.ok(Math.abs(start-samples[i-1].end)<0.1);
          assert.ok((middle-start)*(end-middle)>0,JSON.stringify(samples));
        }
      }
    }
  }finally{rmSync(dir,{recursive:true,force:true})}
});
