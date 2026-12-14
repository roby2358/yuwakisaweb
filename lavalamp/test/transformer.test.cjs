const {test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');

test('GPU attention, circulation and instanced rendering',async t=>{
  const browser=await chromium.launch({
    executablePath:process.env.CHROMIUM,
    args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']
  });
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1000,height:650}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    let seed=42;
    Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32);
    // Drive ticks manually so the two engines start at exactly the same time.
    window.requestAnimationFrame=()=>0;
  });
  await page.goto(pathToFileURL(path.resolve(__dirname,'../index.html')).href);
  assert.equal(await page.locator('canvas').getAttribute('data-engine'),'transformer');
  assert.equal(await page.locator('#cpu').isVisible(), false);
  const result=await page.evaluate(()=>{
    const ctx=canvas.getContext('webgl2');
    const original=discs;
    // Two tokens isolate both branches of the overlap law, without any
    // order-dependent interactions from the sequential reference solver.
    const comparisons=[];
    const softness=$('soft').value;
    for(const setting of [0,70,100]){
      $('soft').value=setting;
      for(const distance of [150,100,99.9,95,68,67,45]){
        discs=original.slice(0,2).map((d,i)=>({...d,x:400+i*distance,y:300,
          r:50,restArea:Math.PI*2500,heat:0,contacts:new Float32Array(40)}));
        time=0;
        gpu.reset(false);
        advance(tick);
        const positions=gpu.read(), velocities=gpu.read(1);
        time=0;
        step(tick);
        for(const [i,d] of discs.entries()){
          const j=i*4;
          comparisons.push(Math.abs(d.x-positions[j]),Math.abs(d.y-positions[j+1]),
            Math.abs(d.r-positions[j+2]),Math.abs(d.heat-positions[j+3]),
            Math.abs(d.vx-velocities[j])*tick,Math.abs(d.vy-velocities[j+1])*tick);
        }
      }
    }
    $('soft').value=softness;
    // Identical tokens must separate even with time frozen.
    discs=[0,1].map(()=>({...discs[0],x:500,y:325,r:50}));
    gpu.reset();
    const pair=gpu.read();
    const separation=Math.hypot(pair[0]-pair[4],pair[1]-pair[5]);
    discs=original;
    time=0;
    gpu.reset();
    let prev=gpu.read(), valid=true;
    const velocity=gpu.read(1);
    const settled=discs.every((d,i)=>velocity[4*i]===0 && velocity[4*i+1]===0 &&
      prev[4*i+3]===Math.fround(d.heat) && discs.slice(0,i).every((_,j)=>
        Math.hypot(prev[4*i]-prev[4*j],prev[4*i+1]-prev[4*j+1]) >
        .9*(prev[4*i+2]+prev[4*j+2])));
    const travel=discs.map(()=>[0,0]);
    for(let n=0;n<90;n++){
      for(let k=0;k<30;k++) advance(tick);
      const a=gpu.read();
      travel.forEach((v,i)=>{
        const j=i*4, x=a[j], y=a[j+1], r=a[j+2];
        valid &&= r>0 && x>=r && x+r<=width+.001 && y>=r &&
          y+r<=height+.001 && Math.abs(a[j+3])<=1;
        const dy=y-prev[j+1];
        v[dy>0?1:0]+=Math.abs(dy);
      });
      prev=a;
    }
    draw();
    const before=canvas.toDataURL();
    $('perDisc').click();
    draw();
    const changed=before!==canvas.toDataURL();
    const tinted=canvas.toDataURL();
    $('randomPalette').click();
    draw();
    const recolored=tinted!==canvas.toDataURL();
    $('count').value=90;
    populate();
    advance(tick);
    draw();
    return {settled,separation,error:ctx.getError(),max:Math.max(...comparisons),valid,changed,recolored,
      count:gpu.read().length/4,moving:travel.filter(v=>Math.min(...v)>height*.25).length};
  });
  t.diagnostic(JSON.stringify(result));
  assert.ok(result.settled);
  assert.ok(Math.abs(result.separation-100)<.001);
  assert.ok(result.max<.001);
  assert.ok(result.moving>20);
  assert.ok(result.valid && result.changed && result.recolored);
  assert.equal(result.count,90);
  assert.equal(result.error,0);
  // Pick using the live texture after movement, then follow the pointer.
  const [x,y]=await page.evaluate(()=>{
    for(let i=0;i<120;i++) advance(tick);
    return Array.from(gpu.read().slice(0,2));
  });
  await page.mouse.move(x,y);
  await page.mouse.down();
  const target=x<500?x+100:x-100;
  await page.mouse.move(target,y);
  const follow=await page.evaluate(()=>{
    const index=discs.indexOf(drag?.disc);
    for(let i=0;i<10;i++) advance(tick);
    return {index,x:gpu.read()[0]};
  });
  await page.mouse.up();
  assert.equal(follow.index,0);
  assert.ok(Math.abs(follow.x-target)<100);
  assert.deepEqual(errors,[]);
});
