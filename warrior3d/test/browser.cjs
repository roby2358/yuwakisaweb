// NODE_PATH must contain playwright; set CHROMIUM_PATH or install @sparticuz/chromium.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');

// Fixed camera scale for comparing the same field across renderer changes.
async function measureField(page) {
    const metrics = await page.evaluate(async()=>{
        const original=view.scale;
        view.scale=34.5;
        view.centerOn(state.player);
        view.render();
        const nextFrame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
        await nextFrame();
        const tiles=new Set([...view.tiles.values()].map(t=>t.mesh));
        const draw=view.realm.draw.bind(view.realm);
        let draws=0;
        view.realm.draw=()=>{draws++;draw();};
        const start=performance.now();
        for(let i=0;i<12;i++) view.render();
        const idleMs=Math.round(performance.now()-start);
        const idleDraws=draws;
        deselectPlayer();
        view.render();
        selectPlayer();
        view.render();
        const rebuilt=[...view.tiles.values()].filter(t=>!tiles.has(t.mesh)).length;
        await nextFrame();
        async function shortPans() {
            const before=performance.now();
            for(let i=0;i<10;i++) {
                view.panTo(view.panX+(i%2? -5:5),view.panY);
                view.drawScene();
                await nextFrame();
            }
            return Math.round((performance.now()-before)/10);
        }
        const panMs=await shortPans();
        const explored=state.world.revealed;
        state.world.revealed=new Set(state.world.hexes.keys());
        view.render();
        await nextFrame();
        const largePanMs=await shortPans();
        state.world.revealed=explored;
        view.realm.draw=draw;
        view.scale=original;
        view.centerOn(state.player);
        view.render();
        return {idleDraws,idleMs,rebuilt,panMs,largePanMs};
    });
    console.log('12 stationary renders, selection toggle, mean pan frame:',metrics);
    assert.equal(metrics.idleDraws,0);
    assert.equal(metrics.rebuilt,0);
}
async function run() {
    const browser = await chromium.launch({
        executablePath:process.env.CHROMIUM_PATH || await require('@sparticuz/chromium').default.executablePath(),
        args:process.env.SOFTWARE ? ['--no-sandbox','--disable-webgl'] :
            ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']
    });
    const page = await browser.newPage({viewport:{width:1440,height:900}});
    const errors = [];
    page.on('pageerror',e=>{ console.error(e); errors.push(e.message); });
    page.on('console',e=>{ if(e.type()==='error') errors.push(e.text()); });
    const shot = name=>page.screenshot({path:path.join(process.env.TMPDIR || process.cwd(),(process.env.SOFTWARE?'cpu-':'')+name+'.png')});
    try {
        await page.addInitScript(()=>{
            let seed=456;
            Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
        });
        await page.goto(pathToFileURL(path.resolve(__dirname,'../index.html')).href);
        await shot('title');
        assert.equal(await page.evaluate(()=>view.realm.renderer instanceof SoftwareRenderer),!!process.env.SOFTWARE);
        await page.setViewportSize({width:390,height:844});
        await shot('phone');
        await page.setViewportSize({width:1440,height:900});
        await page.click('#guide');
        await page.click('#manual button');
        await page.click('#audio');
        await page.click('#intro-new');
        assert.equal(await page.evaluate(()=>view.scale),34.5);
        await shot('field');
        if(process.env.MEASURE) await measureField(page);
        assert.deepEqual(errors,[]);
        await page.click('#right-view');
        await page.click('#zoom-in');
        await page.click('#zoom-out');
        await page.click('#focus');
        assert.ok(await page.evaluate(()=>[...state.world.revealed].every(key=>{
            const {q,r}=parseHexKey(key);
            const {x,y}=view.hexToScreen(q,r);
            const picked=view.screenToHex(x,y);
            return picked.q===q && picked.r===r;
        })));
        await page.mouse.move(720,450);
        await page.mouse.wheel(0,-160);
        await page.mouse.down();
        await page.mouse.move(760,500);
        await page.mouse.up();
        const move=await page.evaluate(()=>{
            for(const [key,cost] of reachable){
                if(cost!==1) continue;
                const {q,r}=parseHexKey(key);
                if(state.world.hexes.get(key).poi) continue;
                const {x,y}=view.hexToScreen(q,r);
                return {q,r,x,y,hit:view.screenToHex(x,y)};
            }
        });
        assert.deepEqual(move.hit,{q:move.q,r:move.r});
        await page.mouse.click(move.x,move.y);
        assert.deepEqual(await page.evaluate(()=>[state.player.q,state.player.r]),[move.q,move.r]);
        await page.keyboard.press('m');
        await shot('overview');
        await page.keyboard.press('Escape');
        await page.click('#end-turn');
        await page.waitForFunction(()=>localStorage.warrior3d_save);
        assert.equal(await page.evaluate(()=>localStorage.getItem('warrior_save')),null);
        await page.reload();
        await page.click('#intro-continue');
        assert.deepEqual(await page.evaluate(()=>[state.player.q,state.player.r]),[move.q,move.r]);
        await page.setViewportSize({width:390,height:844});
        await shot('phone-map');
        for(const panel of ['char','skills','inv','quest']) {
            await page.click('#btn-'+panel);
            assert.ok(await page.isVisible('#'+panel+'-panel'));
            await page.click('#btn-collapse');
        }
        await page.setViewportSize({width:1280,height:800});
        await page.waitForFunction(()=>view.canvas.width===1280);
        const foe=await page.evaluate(()=>{
            const [key]=[...reachable].find(([key,cost])=>cost===1 && !state.world.hexes.get(key).poi);
            const {q,r}=parseHexKey(key);
            const e=state.em.spawn(ENEMY_TYPE.DRUDGE,q,r,q,r);
            state.world.visible.delete(key);
            view.render();
            if(view.units.has(e)) throw Error('enemy visible in fog');
            state.world.visible.add(key);
            selectPlayer();
            view.render();
            if(!view.units.has(e)) throw Error('enemy missing from view');
            const def=state.em.getDef(e.type);
            return {...view.hexToScreen(q,r),id:e.id,hp:e.hp,
                stats:`Might ${engine.enemyMeleeAttack(e,def)} · Defense ${engine.enemyDefense(e,def)}`};
        });
        await page.mouse.move(foe.x,foe.y-26);
        assert.equal(await page.textContent('#hex-cursor'),`Attack · ${foe.stats}`);
        assert.ok((await page.textContent('#ctx-entity')).includes(foe.stats));
        await shot('fight');
        await page.mouse.click(foe.x,foe.y);
        assert.ok(await page.evaluate(({id,hp})=>{
            const enemy=state.em.enemies.find(e=>e.id===id);
            return !enemy || enemy.hp<hp;
        },foe));
        assert.deepEqual(errors,[]);
        console.log('Passed: launch, guide, sound, rotation, zoom, pan, move, map, save, continue, panels, fog and combat.');
    } finally {await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
