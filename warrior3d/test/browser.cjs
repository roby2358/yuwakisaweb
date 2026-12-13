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
        const tiles=new Set(view.tiles.values());
        const draw=view.realm.draw.bind(view.realm);
        let draws=0;
        const renderer=view.realm.renderer;
        const gl=renderer.isWebGLRenderer && renderer.getContext();
        const pixel=new Uint8Array(4);
        view.realm.draw=()=>{
            draws++;
            draw();
            // Include GPU completion; submission alone can hide a long backlog.
            if(gl) gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        };
        const start=performance.now();
        for(let i=0;i<12;i++) view.render();
        const idleMs=Math.round(performance.now()-start);
        const idleDraws=draws;
        async function sample(action) {
            await nextFrame();
            const start=performance.now(), initial=draws;
            for(let i=0;i<10;i++) {
                action(i);
                await nextFrame();
            }
            return {ms:Math.round((performance.now()-start)/10),draws:draws-initial};
        }
        const selection=await sample(i=>{
            targeting=i%2 ? null : {skill:'__melee__',validHexes:attackable};
            view.render();
        });
        const rebuilt=[...view.tiles.values()].filter(t=>!tiles.has(t)).length;
        const shortPans=()=>sample(i=>{
            view.panTo(view.panX+(i%2? -5:5),view.panY);
            view.requestCameraFrame();
        });
        const pan=await shortPans();
        const explored=state.world.revealed;
        state.world.revealed=new Set(state.world.hexes.keys());
        view.render();
        await nextFrame();
        // Time removal and restoration of the hex under a defeated unit,
        // including GPU completion, with a full terrain buffer.
        const {player,em,world}=state;
        const spot=hexNeighbors(player.q,player.r).find(({q,r})=>
            world.visible.has(hexKey(q,r)) && !em.enemies.some(e=>e.q===q && e.r===r));
        const piecePixels=()=>view.pieces.ctx.getImageData(0,0,innerWidth,innerHeight).data;
        const before=piecePixels(), initialDraws=draws;
        const foe=em.spawn(ENEMY_TYPE.DRUDGE,spot.q,spot.r,spot.q,spot.r);
        view.render();
        if(!piecePixels().some((v,i)=>v!==before[i])) throw Error('Missing enemy artwork');
        const key=hexKey(foe.q,foe.r), occupied=view.tiles.get(key);
        const deathStart=performance.now();
        em.enemies.splice(em.enemies.indexOf(foe),1);
        view.render();
        const deathMs=Math.round(performance.now()-deathStart);
        if(view.units.has(foe) || view.tiles.get(key)!==occupied || draws!==initialDraws)
            throw Error('Enemy removal should reuse the terrain');
        const changed=piecePixels().reduce((n,v,i)=>n+(Math.abs(v-before[i])>4),0);
        if(changed) throw Error(`Stale defeated unit: ${changed} channels`);
        // Fog changes still affect the terrain. Check a patched chunk against
        // the same view redrawn from scratch.
        world.visible.delete(key);
        view.render();
        const {width,height}=renderer.domElement;
        function snapshot() {
            if(!gl) return renderer.ctx.getImageData(0,0,width,height).data;
            const data=new Uint8Array(width*height*4);
            gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,data);
            return data;
        }
        const partial=snapshot();
        view.lastCamera=null;
        view.render();
        const full=snapshot();
        const differences=partial.reduce((n,value,i)=>n+(Math.abs(value-full[i])>1),0);
        if(differences) throw Error(`Fog redraw differs from full render: ${differences} channels`);
        world.visible.add(key);
        view.render();
        const largePan=await shortPans();
        const drag=await sample(i=>{
            view.panTo(view.panX+(i<5?45:-45),view.panY);
            view.requestCameraFrame();
        });
        const zoom=await sample(()=>view.zoom(1.015,720,450));
        const beforeSettle=draws;
        await new Promise(resolve=>setTimeout(resolve,150));
        if(view.lastCamera.scale!==view.scale || draws-beforeSettle!==1) throw Error('zoom did not settle once');
        state.world.revealed=explored;
        view.realm.draw=draw;
        view.scale=original;
        view.centerOn(state.player);
        view.render();
        return {idleDraws,idleMs,rebuilt,deathMs,pan,largePan,selection,drag,zoom};
    });
    console.log('12 stationary renders; mean ms/frame and total 3D draws per 10 frames:',metrics);
    assert.equal(metrics.idleDraws,0);
    assert.equal(metrics.rebuilt,0);
    assert.equal(metrics.selection.draws,0);
    assert.equal(metrics.drag.draws,0);
    assert.equal(metrics.zoom.draws,0);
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
                const [dx,dz]=Models.point(q-state.player.q,r-state.player.r);
                return {q,r,x,y,angle:Math.atan2(dx,dz),hit:view.screenToHex(x,y)};
            }
        });
        assert.deepEqual(move.hit,{q:move.q,r:move.r});
        await page.mouse.click(move.x,move.y);
        assert.deepEqual(await page.evaluate(()=>[state.player.q,state.player.r]),[move.q,move.r]);
        assert.ok(await page.evaluate(()=>view.vctx.selected && reachable.size>0 &&
            !reachable.has(hexKey(state.player.q,state.player.r)) &&
            [...reachable.values()].every(cost=>cost<=state.player.mp)));
        await page.waitForFunction(()=>{
            const {x,y}=view.hexToScreen(state.player.q,state.player.r);
            const hero=view.pieces.previous.at(-1);
            return !view.fx.sliding && hero.x===x && hero.y===y;
        });
        assert.ok(await page.evaluate(angle=>
            view.pieces.previous.at(-1).image===view.pieces.knight(angle),move.angle));
        await page.keyboard.press('m');
        await shot('overview');
        await page.keyboard.press('Escape');
        await page.mouse.click(move.x,move.y);
        await page.keyboard.press('Escape');
        assert.ok(await page.evaluate(()=>view.vctx.selected && reachable.size>0));
        const turn=await page.evaluate(()=>state.turn);
        if(process.env.MEASURE) await page.evaluate(async largeField=>{
            // Exercise a crowded turn even when the starting area is quiet.
            const {player,world,em}=state;
            const spots=hexesInRange(player.q,player.r,3).filter(({q,r})=>
                hexDistance(q,r,player.q,player.r)===3 && world.visible.has(hexKey(q,r)) &&
                world.isPassable(world.getHex(q,r)) && !world.poiAt(q,r) &&
                !em.enemies.some(e=>e.q===q && e.r===r));
            if(spots.length<4) throw Error('Not enough free hexes for turn benchmark');
            const squad=spots.slice(0,4).map(({q,r})=>em.spawn(ENEMY_TYPE.DRUDGE,q,r,q,r));
            if(largeField) world.revealed=new Set(world.hexes.keys());
            view.render();
            const renderer=view.realm.renderer;
            const gl=renderer.isWebGLRenderer && renderer.getContext();
            function finishTerrain() {
                if(gl) gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
            }
            finishTerrain();
            await new Promise(resolve=>requestAnimationFrame(resolve));
            window.turnStats={saveMs:0,draws:0,slideFrames:0};
            const save=saves.save.bind(saves), draw=view.realm.draw.bind(view.realm);
            saves.save=(...args)=>{
                const start=performance.now();
                save(...args);
                turnStats.saveMs=Math.round(performance.now()-start);
            };
            view.realm.draw=()=>{turnStats.draws++;draw();};
            document.querySelector('#end-turn').addEventListener('click',()=>{
                const start=performance.now();
                requestAnimationFrame(function ready(){
                    if(phase!=='player') return requestAnimationFrame(ready);
                    turnStats.inputReadyMs ??= Math.round(performance.now()-start);
                    if(view.fx.sliding) {
                        turnStats.slideFrames++;
                        return requestAnimationFrame(ready);
                    }
                    if(turnStats.draws) finishTerrain();
                    turnStats.turnMs=Math.round(performance.now()-start);
                    turnStats.moved=squad.filter((e,i)=>e.q!==spots[i].q || e.r!==spots[i].r).length;
                });
            },{capture:true});
        },!!process.env.LARGE_FIELD);
        await page.click('#end-turn');
        await page.waitForFunction(t=>localStorage.warrior3d_save && state.turn===t+1 && phase==='player',turn);
        if(process.env.MEASURE) {
            await page.waitForFunction(()=>turnStats.turnMs!==undefined);
            const stats=await page.evaluate(()=>turnStats);
            console.log('End turn:',stats);
            assert.ok(stats.moved>=2,'Multiple enemies should move in the benchmark');
        }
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
            computeReachable();
            view.render();
            if(!view.units.has(e)) throw Error('enemy missing from view');
            const def=state.em.getDef(e.type);
            return {...view.hexToScreen(q,r),id:e.id,hp:e.hp,hoverOffset:view.scale*view.units.get(e).size*.5,
                stats:`Might ${engine.enemyMeleeAttack(e,def)} · Defense ${engine.enemyDefense(e,def)}`};
        });
        await page.keyboard.press('a');
        assert.ok(await page.evaluate(()=>targeting?.skill==='__melee__' && !view.vctx.selected));
        await page.keyboard.press('Escape');
        assert.ok(await page.evaluate(()=>view.vctx.selected && reachable.size>0));
        await page.mouse.move(foe.x,foe.y-foe.hoverOffset);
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
