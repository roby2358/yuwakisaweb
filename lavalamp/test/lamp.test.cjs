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
  await page.evaluate(()=>localStorage.setItem(storageKey,'{"random":["bad"],"palette":"Random","count":999}'));
  await page.reload();
  assert.deepEqual(await state(),defaults);
  await page.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw Error('blocked')}}));
  await page.reload();
  await page.click('#randomPalette');
  assert.equal((await state()).palette,'Random');
  await page.click(settings);
  await page.click('#defaults');
  assert.deepEqual(await state(),defaults);
  assert.deepEqual(errors,[]);
});
