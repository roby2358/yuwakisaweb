const { test } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');

test('lamp opens offline and discs circulate in both directions', async t => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']
  });
  t.after(() => browser.close());
  const page = await browser.newPage({viewport:{width:1000,height:650}});
  const errors = [];
  page.on('pageerror', error => errors.push(error));
  // Keep the starting layout and generated palettes reproducible across runs.
  await page.addInitScript(()=>{
    let seed=42;
    Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32);
  });
  await page.goto(pathToFileURL(path.resolve(__dirname,'../index.html')).href+'?engine=cpu');
  assert.match(await page.locator('canvas').getAttribute('data-engine'), /^cpu-/);
  assert.equal(await page.locator('#cpu').isVisible(), true);
  assert.deepEqual(errors, []);
  await page.click('#play');
  assert.equal(await page.evaluate(() => paused), true);
  if (process.env.SNAPSHOT) await page.screenshot({path:process.env.SNAPSHOT});
  await page.getByRole('button',{name:'About'}).click();
  assert.equal(await page.locator('#about').isVisible(),true);
  await page.click('[aria-controls="settings"]');
  assert.equal(await page.locator('#about').isVisible(),false);
  await page.click('#settings #palette');
  await page.click('#colors [data-name="Orchid"]');
  assert.equal(await page.locator('#palette').textContent(),'Orchid');
  assert.equal(await page.locator('#colors').isVisible(),false);
  assert.equal(await page.locator('#settings').isVisible(),true);
  const mode = page.getByRole('button',{name:'One color per disc'});
  const snapshot = () => page.evaluate(()=>{draw();return canvas.toDataURL()});
  const original = await snapshot();
  await mode.click();
  assert.equal(await mode.getAttribute('aria-pressed'),'true');
  assert.ok(await snapshot() !== original);
  if(process.env.SNAPSHOT) await page.locator('canvas').screenshot({path:process.env.SNAPSHOT});
  await mode.click();
  assert.ok(await snapshot() === original);
  await mode.click();
  const generate = page.locator('nav').getByRole('button',{name:'Random palette'});
  await generate.click();
  const first = await page.evaluate(()=>colors);
  assert.equal(first.length,8);
  assert.ok(first.every(hex=>/^[0-9a-f]{6}$/i.test(hex)));
  await generate.click();
  assert.notDeepEqual(await page.evaluate(()=>colors),first);
  assert.equal(await page.locator('#palette').textContent(),'Random');
  assert.equal(await page.locator('#colors [data-name="Random"]').count(),1);
  const cooling = page.locator('#cooling');
  assert.equal(await cooling.inputValue(), '50');
  await cooling.fill('100');
  assert.equal(await page.locator('#settings label:has(#cooling) output').textContent(), '100%');
  await cooling.fill('50');
  const moving = await page.evaluate(() => {
    const travel = discs.map(() => ({up:0,down:0}));
    for(let i=0;i<2700;i++){
      step(1/90);
      discs.forEach((d,j)=>{
        travel[j].up+=Math.max(0,d.oldY-d.y);
        travel[j].down+=Math.max(0,d.y-d.oldY);
      });
    }
    return travel.filter(d=>Math.min(d.up,d.down)>height*.25).length;
  });
  assert.ok(moving>20, `Only ${moving} discs reversed direction and traveled a quarter height`);
});

test('thermal expansion changes area and net lift proportionally', () => {
  const html = require('node:fs').readFileSync(path.resolve(__dirname,'../index.html'),'utf8');
  const source = html.split('<script>')[1].split('function renderer')[0];
  const document = {getElementById:()=>({value:100}),querySelector:()=>null};
  const sample = new Function('document','restArea','heat',source+`
    width=height=1000;
    meanArea=100;
    const d={restArea,heat,x:500,y:500,vx:0,vy:0,phase:0,rate:0,contacts:new Float32Array(40)};
    discs=[d];
    updateArea(d);
    step(tick);
    return [Math.PI*d.r*d.r,-d.vy];
  `);
  const [cold,down]=sample(document,100,-1);
  const [neutral,still]=sample(document,100,0);
  const [hot,up]=sample(document,100,1);
  const [large,lift]=sample(document,200,1);
  assert.deepEqual([cold,neutral,hot,large].map(Math.round),[75,100,125,250]);
  assert.ok(down<0 && still===0 && up>0);
  assert.ok(Math.abs(lift/up-2)<1e-8);
});

test('bottom heating drops immediately with inverse-square distance from the offset source', () => {
  const html = require('node:fs').readFileSync(path.resolve(__dirname,'../index.html'),'utf8');
  const heat = new Function(html.slice(html.indexOf('function bottomHeat'),html.indexOf('function step(dt)'))+'return bottomHeat')();
  assert.equal(heat(0),1);
  assert.ok(heat(.001)<heat(0));
  assert.ok(Math.abs(heat(.1)-4/9)<1e-12);
  assert.equal(heat(.2),.25);
  assert.ok(Math.abs(heat(.6)-.0625)<1e-12);
});

test('saved state restores only when version matches while colors persist separately across breaking version changes', () => {
  const html = require('node:fs').readFileSync(path.resolve(__dirname,'../index.html'),'utf8');
  const snippet = html.slice(html.indexOf('// Increment ONLY'),html.indexOf('function updateLabel'));
  const store = new Map();
  const localStorage = {
    getItem: k => store.has(k) ? store.get(k) : null,
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k)
  };
  const sliders = [{id:'speed',valueAsNumber:2},{id:'count',valueAsNumber:25}];
  const document = {querySelectorAll: () => sliders};
  const randomStops = ['112233','223344','334455','445566','556677','445566','334455','223344'];
  const harness = new Function('document','localStorage','randomStops',`
    const audible=true, tone={value:'Glass Rain'}, perDisc=true, paused=true, selectedPalette='Random', palettes={Random:randomStops};
    ${snippet}
    return {version,storageKey,colorStorageKey,loadSettings,saveSettings,loadColors,saveColors};
  `)(document, localStorage, randomStops);

  assert.notEqual(harness.storageKey, harness.colorStorageKey);
  assert.deepEqual(harness.loadSettings(), {});
  assert.deepEqual(harness.loadColors(), {});

  harness.saveSettings();
  harness.saveColors();
  const saved = JSON.parse(store.get(harness.storageKey));
  const savedColors = JSON.parse(store.get(harness.colorStorageKey));
  assert.equal(saved.version, harness.version);
  assert.equal(saved.speed, 2);
  assert.equal(saved.palette, undefined);
  assert.deepEqual(savedColors, {palette:'Random', random:randomStops});
  assert.deepEqual(harness.loadSettings(), saved);
  assert.deepEqual(harness.loadColors(), savedColors);

  // Changing the version resets restored settings to defaults while preserving saved colors.
  store.set(harness.storageKey, JSON.stringify({...saved, version: harness.version + 1}));
  assert.deepEqual(harness.loadSettings(), {});
  assert.equal(store.has(harness.storageKey), false);
  assert.deepEqual(harness.loadColors(), savedColors);

  // Unversioned legacy settings also reset without touching saved colors.
  const {version: _, ...unversioned} = saved;
  store.set(harness.storageKey, JSON.stringify(unversioned));
  assert.deepEqual(harness.loadSettings(), {});
  assert.equal(store.has(harness.storageKey), false);
  assert.deepEqual(harness.loadColors(), savedColors);
});

test('settings and the last random palette survive reload until Reset',async t=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--disable-webgl']});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:375,height:667}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(pathToFileURL(path.resolve(__dirname,'../index.html')).href);
  const settings='[aria-controls="settings"]';
  const state=()=>page.evaluate(()=>({
    sliders:sliders.map(i=>i.valueAsNumber),count:discs.length,paused,perDisc,
    palette:selectedPalette,colors,random:palettes.Random
  }));
  const defaults=await state();
  await page.click('#play');
  await page.click('#randomPalette');
  await page.click(settings);
  for(const [id,n] of Object.entries({speed:2,lift:120,cooling:65,soft:33,count:25}))
    await page.fill('#'+id,String(n));
  await page.click('#perDisc');
  const custom=await state();
  assert.equal(custom.count,25);
  await page.reload();
  assert.deepEqual(await state(),custom);
  await page.click(settings);
  await page.click('#palette');
  await page.click('[data-name="Lagoon"]');
  await page.reload();
  assert.equal((await state()).palette,'Lagoon');
  await page.click(settings);
  await page.click('#palette');
  await page.click('[data-name="Random"]');
  assert.deepEqual(await state(),custom);
  await page.click('#defaults');
  assert.deepEqual(await state(),defaults);
  await page.reload();
  assert.deepEqual(await state(),defaults);
  await page.evaluate(()=>{
    localStorage.setItem(storageKey,JSON.stringify({version,count:999}));
    localStorage.setItem(colorStorageKey,JSON.stringify({random:['bad'],palette:'Random'}));
  });
  await page.reload();
  assert.deepEqual(await state(),defaults);
  await page.click('#randomPalette');
  const keptColors=await state();
  await page.evaluate(()=>localStorage.setItem(storageKey,JSON.stringify({version:version+1,speed:2,count:25,paused:true,perDisc:true})));
  await page.reload();
  assert.deepEqual(await state(),{...defaults,palette:'Random',colors:keptColors.colors,random:keptColors.random});
  assert.equal(await page.evaluate(()=>localStorage.getItem(storageKey)),null);
  await page.click(settings);
  await page.click('#defaults');
  assert.deepEqual(await state(),defaults);
  assert.equal(await page.evaluate(()=>localStorage.getItem(colorStorageKey)),null);
  await page.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw Error('blocked')}}));
  await page.reload();
  await page.click('#randomPalette');
  assert.equal((await state()).palette,'Random');
  await page.click(settings);
  await page.click('#defaults');
  assert.deepEqual(await state(),defaults);
  assert.deepEqual(errors,[]);
});

test('ambient arrangements render quietly and remember sound preferences',async t=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:375,height:667}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(pathToFileURL(path.resolve(__dirname,'../index.html')).href+'?engine=cpu');
  assert.equal(await page.evaluate(()=>!!audio),false);
  assert.equal(await page.inputValue('#volume'),'50');
  const levels=await page.evaluate(async()=>{
    const levels=[];
    for(const name of Object.keys(arrangements)) for(const volume of [50,100]){
      const ctx=new OfflineAudioContext(2,12*24000,24000);
      const track=createAmbient(ctx);
      track.choose(name);
      track.volume(volume);
      const data=(await ctx.startRendering()).getChannelData(0);
      levels.push(data.reduce((peak,v)=>Math.max(peak,Math.abs(v)),0));
    }
    return levels;
  });
  assert.equal(levels.length,10);
  for(let i=0;i<levels.length;i+=2){
    const mid=levels[i], max=levels[i+1];
    assert.ok(mid>.001 && mid<.18 && max<1,String(levels));
    assert.ok(max/mid>2.8 && max/mid<2.85,String(levels));
  }
  await page.click('#sound');
  await page.waitForFunction(()=>audio?.state==='running');
  await page.click('[aria-controls="settings"]');
  await page.selectOption('#tone','Glass Rain');
  await page.fill('#volume','38');
  await page.click('#sound');
  await page.waitForFunction(()=>audio.state==='suspended');
  await page.click('#sound');
  await page.reload();
  assert.equal(await page.evaluate(()=>audible),true);
  assert.equal(await page.inputValue('#tone'),'Glass Rain');
  assert.equal(await page.inputValue('#volume'),'38');
  await page.click('canvas');
  await page.waitForFunction(()=>audio.state==='running');
  assert.equal(await page.getAttribute('#sound','aria-pressed'),'true');
  await page.click('[aria-controls="settings"]');
  await page.click('#defaults');
  assert.equal(await page.getAttribute('#sound','aria-pressed'),'false');
  assert.equal(await page.inputValue('#tone'),'Warm Glow');
  assert.equal(await page.inputValue('#volume'),'50');
  assert.deepEqual(errors,[]);
});

test('blocked autoplay can resume from the speaker without muting',async t=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM,
    args:['--autoplay-policy=document-user-activation-required']});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.addInitScript(()=>localStorage.setItem('lavalamp.settings','{"version":1,"audible":true}'));
  await page.goto(pathToFileURL(path.resolve(__dirname,'../index.html')).href+'?engine=cpu');
  assert.equal(await page.evaluate(()=>audio.state),'suspended');
  await page.getByRole('button',{name:'Resume sound'}).click({timeout:3000});
  await page.waitForFunction(()=>audio.state==='running' && audible,null,{timeout:3000});
  assert.equal(await page.isVisible('#settings'),false);
  await page.click('#sound');
  assert.equal(await page.evaluate(()=>audible),false);
});

test('Shuffle plays complete rounds without repeats and cancels on manual selection',async t=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.goto(pathToFileURL(path.resolve(__dirname,'../index.html')).href+'?engine=cpu');
  await page.click('[aria-controls="settings"]');
  await page.selectOption('#tone','Shuffle');
  await page.reload();
  assert.equal(await page.inputValue('#tone'),'Shuffle');
  const {names,played,delays,canceled}=await page.evaluate(()=>{
    const played=[], delays=[];
    let timer;
    const ctx={currentTime:30,createConstantSource(){
      return timer={start(){},stop(end){
        if(end!==undefined) delays.push(end-ctx.currentTime);
      }};
    }};
    const choose=createToneSelector(ctx,name=>played.push(name));
    choose('Warm Glow');
    choose('Shuffle');
    choose('Shuffle');
    for(let i=1;i<50;i++) timer.onended();
    choose('Soft Keys');
    return {names:Object.keys(arrangements),played,delays,canceled:timer.onended===null};
  });
  assert.equal(played.pop(),'Soft Keys');
  assert.ok(canceled);
  assert.equal(delays.length,50);
  assert.ok(delays.every(d=>d>=180 && d<=300));
  assert.ok(new Set(delays).size>1);
  for(let i=1;i<played.length;i++) assert.notEqual(played[i],played[i-1]);
  for(let i=1;i<played.length;i+=5)
    assert.deepEqual(played.slice(i,i+5).sort(),names.slice().sort());
});
