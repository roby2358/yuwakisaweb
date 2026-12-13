'use strict';

class IsometricView extends GameView {
    static healthBarOffset = .52;
    // Map the base Might range from Drudge to top-tier wildlife, capping bonuses.
    static enemyScale(might) {
        return .5+.75*Math.max(0,Math.min(1,(might-2)/(30-2)));
    }
    constructor(context,canvas) {
        super(context,canvas);
        this.realm = new Realm(document.querySelector('#realm'));
        this.scale = 34.5;
        this.tilt = .83;
        this.angle = Math.PI/9;
        this.tiles = new Map();
        this.land = new LandBatches(this.realm);
        this.pieces = new PieceLayer(document.querySelector('#pieces'));
        this.scenery = [];
        this.cameraFrame = 0;
        this.cameraSettle = 0;
        this.lastCamera = null;
        this.cursor=document.querySelector('#hex-cursor');
        this.units = new Map();
        this.facings = new WeakMap();
        canvas.addEventListener('wheel',e=>{
            e.preventDefault();
            if(this.showingWorldMap) return;
            this.zoom(Math.exp(-e.deltaY*.001),e.clientX,e.clientY);
        },{passive:false});
        window.addEventListener('keydown',e=>{
            if(e.key==='Home' && this.state.player && !this.showingWorldMap) {
                this.centerOn(this.state.player);
                this.requestCameraFrame();
            }
        });
        document.querySelector('#left-view').onclick=()=>this.rotate(-1);
        document.querySelector('#right-view').onclick=()=>this.rotate(1);
        document.querySelector('#zoom-out').onclick=()=>this.zoom(.8,innerWidth/2,innerHeight/2);
        document.querySelector('#zoom-in').onclick=()=>this.zoom(1.25,innerWidth/2,innerHeight/2);
        document.querySelector('#focus').onclick=()=>{
            this.centerOn(this.state.player);
            this.requestCameraFrame();
        };
    }
    zoom(factor,x,y) {
        const next=Math.max(23,Math.min(82,this.scale*factor));
        this.panX=x+(this.panX-x)*next/this.scale;
        this.panY=y+(this.panY-y)*next/this.scale;
        this.scale=next;
        this.requestCameraFrame();
    }
    rotate(direction) {
        const center=this.ground(innerWidth/2,innerHeight/2);
        this.angle+=direction*Math.PI/3;
        const p=this.project(...center,0);
        this.panX+=innerWidth/2-p.x;
        this.panY+=innerHeight/2-p.y;
        this.requestCameraFrame();
    }
    // Pointer and wheel events often arrive faster than the display can paint.
    // A camera change only affects the board, never the open panels or HUD.
    requestCameraFrame() {
        if(this.cameraFrame || this.showingWorldMap) return;
        this.cameraFrame=requestAnimationFrame(()=>{
            this.cameraFrame=0;
            if(this.showingWorldMap) return;
            if(!this.previewCamera()) this.drawScene();
        });
    }
    // Orthographic zoom and pan are exact 2D transforms until the viewport
    // reaches the edge of the buffered terrain. Keep labels at native size.
    previewCamera() {
        const last=this.lastCamera;
        if(!last || last.angle!==this.angle || this.fx.busy || this.realm.needsDraw) return false;
        const ratio=this.scale/last.scale;
        const dx=this.panX-last.x*ratio, dy=this.panY-last.y*ratio;
        const pad=last.margin*ratio;
        const outside=dx>pad || dy>pad || dx+innerWidth*ratio+pad<innerWidth ||
            dy+innerHeight*ratio+pad<innerHeight;
        if(outside && !last.complete) return false;
        const style=this.realm.renderer.domElement.style;
        style.transformOrigin=`${last.margin}px ${last.margin}px`;
        style.transform=`translate3d(${dx}px,${dy}px,0) scale(${ratio})`;
        this.ctx.clearRect(0,0,innerWidth,innerHeight);
        this.fx.beginFrame(performance.now());
        this.preview();
        this.drawOverlay(this.units.keys());
        clearTimeout(this.cameraSettle);
        if(ratio!==1) this.cameraSettle=setTimeout(()=>this.drawScene(),100);
        return true;
    }
    syncCamera() {
        const margin=Math.round(Math.min(256,Math.max(96,innerWidth/6)));
        const key=[this.scale,this.angle,innerWidth,innerHeight].join(':');
        const last=this.lastCamera;
        if(!last || key!==last.key || Math.abs(this.panX-last.x)>margin || Math.abs(this.panY-last.y)>margin) {
            this.lastCamera={key,x:this.panX,y:this.panY,margin,angle:this.angle,scale:this.scale};
            this.realm.frame(this.scale,this.tilt,this.angle,...this.ground(innerWidth/2,innerHeight/2),24,margin);
        }
        const dx=this.panX-this.lastCamera.x, dy=this.panY-this.lastCamera.y;
        this.realm.renderer.domElement.style.transform=`translate3d(${dx}px,${dy}px,0)`;
    }
    onScreen(q,r) {
        const {x,y}=this.hexToScreen(q,r), pad=this.scale*2;
        return x>=-pad && y>=-pad && x<=innerWidth+pad && y<=innerHeight+pad;
    }
    resize() {
        if(!this.state.player) return;
        this.panX+=(innerWidth-this.canvas.width)/2;
        this.panY+=(innerHeight-this.canvas.height)/2;
        this.fitCanvas();
        this.render();
    }
    // Same basis as Realm.frame: the ground plane projects onto right and down.
    project(x,z,h) {
        const c=Math.cos(this.angle), s=Math.sin(this.angle);
        return {
            x:this.panX+this.scale*(c*x-s*z),
            y:this.panY+this.scale*(Math.sin(this.tilt)*(s*x+c*z)-h*Math.cos(this.tilt))
        };
    }
    ground(sx,sy) {
        const a=(sx-this.panX)/this.scale, b=(sy-this.panY)/this.scale/Math.sin(this.tilt);
        return [a*Math.cos(this.angle)+b*Math.sin(this.angle),b*Math.cos(this.angle)-a*Math.sin(this.angle)];
    }
    elevation(key) {
        const world=this.state.world;
        return world.revealed.has(key) ? Landscape.height(world.hexes.get(key)) : 0;
    }
    hexToScreen(q,r) {
        return this.project(...Models.point(q,r),this.elevation(hexKey(q,r)));
    }
    centerOn(hex) {
        const pos=this.hexToScreen(hex.q,hex.r);
        this.panX+=this.canvas.width/2-pos.x;
        this.panY+=this.canvas.height/2-pos.y;
    }
    screenToHex(sx,sy) {
        // The upper half of a standing miniature can extend past its tile.
        for(const [enemy,{size}] of this.units) {
            const scale=this.scale*size;
            const p=this.hexToScreen(enemy.q,enemy.r);
            if(Math.abs(sx-p.x)<scale*.42 && sy<p.y && sy>p.y-scale*.93) {
                return {q:enemy.q,r:enemy.r};
            }
        }
        const [x,z]=this.ground(sx,sy);
        const base=pixelToHex(x*HEX_SIZE,z*HEX_SIZE);
        let best=base, altitude=-Infinity;
        for(const hex of [base,...hexNeighbors(base.q,base.r)]) {
            const h=this.elevation(hexKey(hex.q,hex.r));
            if(h<=altitude) continue;
            const d=h/Math.tan(this.tilt);
            const picked=pixelToHex((x+d*Math.sin(this.angle))*HEX_SIZE,(z+d*Math.cos(this.angle))*HEX_SIZE);
            if(picked.q===hex.q && picked.r===hex.r) {
                best=hex;
                altitude=h;
            }
        }
        return best;
    }
    preview() {
        const {hoveredHex:hex,reachable,selected,targeting,attackable}=this.vctx;
        this.cursor.hidden=true;
        this.canvas.style.cursor='grab';
        if(!hex || this.showingWorldMap) return;
        const key=hexKey(hex.q,hex.r);
        const {x,y}=this.hexToScreen(hex.q,hex.r);
        let hint='';
        if(targeting?.validHexes.has(key)) hint='Target';
        else if(!targeting) {
            if(selected && attackable?.has(key)) hint='Attack';
            else if(selected && reachable?.get(key)>0) hint=`${reachable.get(key)} MP`;
        }
        const {em}=this.state;
        const enemy=this.hud.hoveredEnemy();
        if(!hint && !enemy) return;
        const stats=enemy ? this.hud.enemyStats(enemy,em.getDef(enemy.type)) : '';
        this.cursor.textContent=[hint,stats].filter(Boolean).join(' · ');
        const pad=enemy ? Math.min(140,innerWidth/2) : 36;
        this.cursor.style.left=`${Math.max(pad,Math.min(innerWidth-pad,x))}px`;
        let top=enemy ? y-this.scale*(this.units.get(enemy)?.size ?? 1)*1.11-20 : y-this.scale*.78;
        if(enemy) {
            // Keep the warrior's bar readable when inspecting an adjacent foe.
            const {player}=this.state;
            const hero=this.hexToScreen(player.q,player.r);
            const barY=hero.y+this.scale*IsometricView.healthBarOffset;
            if(Math.abs(hero.x-x)<pad+17 && Math.abs(top-barY)<20) top=barY+20;
        }
        this.cursor.style.top=`${top<75 ? y+this.scale*.95 : top}px`;
        this.cursor.hidden=false;
        if(hint) this.canvas.style.cursor='pointer';
    }
    ring(hex,color,width,fill) {
        const {x,y}=this.hexToScreen(hex.q,hex.r), ctx=this.ctx;
        ctx.beginPath();
        for(let i=0;i<6;i++) {
            const a=i*Math.PI/3+Math.PI/6+this.angle;
            ctx.lineTo(x+Math.cos(a)*this.scale*.93,y+Math.sin(a)*this.scale*.93*Math.sin(this.tilt));
        }
        ctx.closePath();
        ctx.fillStyle=fill;
        ctx.fill();
        ctx.strokeStyle=color;
        ctx.lineWidth=width;
        ctx.stroke();
    }
    bufferedBounds() {
        const {margin,x:originX,y:originY}=this.lastCamera;
        const pad=margin+2*this.scale;
        const left=this.panX-originX-pad, top=this.panY-originY-pad;
        const right=left+innerWidth+2*pad, bottom=top+innerHeight+2*pad;
        return {left,top,right,bottom};
    }
    showLand(occupied,bounds) {
        const {world}=this.state;
        const active=new Set();
        this.scenery=[];
        const {left,top,right,bottom}=bounds;
        // A small explored island can slide freely if no geometry is clipped.
        const inset=5*this.scale;
        let complete=true;
        for(const key of this.landKeys(left,top,right,bottom)) {
            const hex=world.hexes.get(key);
            if(!hex) continue;
            const {q,r}=hex, {x,y}=this.hexToScreen(q,r);
            if(x<left || y<top || x>right || y>bottom) continue;
            if(x<left+inset || y<top+inset || x>right-inset || y>bottom-inset) complete=false;
            active.add(key);
            const visible=world.visible.has(key);
            const poi=hex.poi ? world.poiAt(q,r) : null;
            const prizeAngle=GameView.specialPrizeHex(hex) ? this.angle : null;
            const stamp=[hex.terrain,visible,hex.poi,poi?.closed,poi?.ruinState,hex.goldDeposit,hex.crop,hex.skillGem,!!hex.magicItem,prizeAngle].join(':');
            const tile=this.tiles.get(key) || {};
            if(tile.stamp!==stamp || tile.hex!==hex) {
                const groundChanged=!visible || !tile.visible || tile.terrain!==hex.terrain;
                Object.assign(tile,{hex,visible,poi,prizeAngle,stamp,terrain:hex.terrain,images:null});
                this.tiles.set(key,tile);
                if(groundChanged) this.land.change(key,tile,true);
            }
            if(!visible || !Landscape.hasDecoration(tile)) continue;
            const image=this.pieces.scenery(tile,occupied.has(key));
            if(image) this.scenery.push({q,r,image});
        }
        for(const [key,tile] of this.tiles) {
            if(active.has(key)) continue;
            this.land.change(key,tile,false);
            this.tiles.delete(key);
        }
        this.land.flush();
        this.lastCamera.complete=complete && active.size===world.revealed.size;
    }
    // Early on, scan the small revealed set. Later, bound the search by the
    // viewport's four ground-plane corners, with room for tile elevation.
    *landKeys(left,top,right,bottom) {
        const {revealed}=this.state.world;
        const corners=[[left,top],[left,bottom],[right,top],[right,bottom]].map(([sx,sy])=>{
            const [x,z]=this.ground(sx,sy);
            return pixelToHex(x*HEX_SIZE,z*HEX_SIZE);
        });
        const qs=corners.map(p=>p.q), rs=corners.map(p=>p.r);
        const minQ=Math.min(...qs)-1, maxQ=Math.max(...qs)+1;
        const minR=Math.min(...rs)-1, maxR=Math.max(...rs)+1;
        if(revealed.size<(maxQ-minQ+1)*(maxR-minR+1)) {
            yield* revealed;
            return;
        }
        for(let q=minQ;q<=maxQ;q++) for(let r=minR;r<=maxR;r++) {
            const key=hexKey(q,r);
            if(revealed.has(key)) yield key;
        }
    }
    facing(unit) {
        const {q,r}=unit;
        const last=this.facings.get(unit);
        if(last && last.q===q && last.r===r) return last.angle;
        let angle;
        if(last) {
            // Both models face +Z. Use logical hexes even during an unfinished slide.
            const [dx,dz]=Models.point(q-last.q,r-last.r);
            angle=Math.atan2(dx,dz);
        }
        this.facings.set(unit,{q,r,angle});
        return angle;
    }
    showUnit(unit,image,items,size=1) {
        const [tx,tz]=Models.point(unit.q,unit.r);
        const p=this.fx.tokenPos(unit,{x:tx,y:tz},SLIDE_MAX_JUMP/HEX_SIZE);
        const h=this.elevation(hexKey(unit.q,unit.r));
        const pos=this.project(p.x,p.y,h);
        items.push({...pos,image,size});
        this.floatGain(unit,'hp');
        return pos;
    }
    healthBar(pos,ratio,color) {
        const x=Math.round(pos.x)-15, y=Math.round(pos.y+this.scale*IsometricView.healthBarOffset);
        this.ctx.fillStyle='#111827';
        this.ctx.fillRect(x-2,y-2,34,8);
        this.ctx.fillStyle=color;
        this.ctx.fillRect(x,y,30*Math.max(0,Math.min(1,ratio)),4);
    }
    showArmy(enemies) {
        const {player,em}=this.state;
        const items=this.scenery.map(({q,r,image})=>({...this.hexToScreen(q,r),image}));
        for(const enemy of enemies) {
            const def=em.getDef(enemy.type);
            const {image,size}=this.units.get(enemy);
            const {x,y}=this.showUnit(enemy,image,items,size);
            const hp=enemy.hp/this.engine.enemyEffectiveMaxHp(enemy);
            this.healthBar({x,y},hp,'#ff6357');
            if(enemyIsRanged(def)) this.drawRangedMarker(x,y-this.scale*size*.63);
            if(enemy.stunnedNextTurn) this.drawStunOverlay(x,y-this.scale*size*.45);
        }
        const heroPos=this.showUnit(player,this.pieces.knight(this.facing(player)),items);
        this.pieces.paint(items,this.scale);
        this.floatGain(player,'aether');
        const border=player.warpShieldTurns>0?'#975bff':player.reflectTurns>0?'#ff994b':'#fff28f';
        const {x,y}=this.hexToScreen(player.q,player.r);
        this.ctx.save();
        this.ctx.beginPath();
        this.ctx.rect(x-this.scale,y,this.scale*2,this.scale);
        this.ctx.clip();
        this.ring(player,border,this.vctx.selected?3:1.5,'transparent');
        this.ctx.restore();
        this.healthBar(heroPos,player.hp/player.maxHP(),'#57ef78');
    }
    prepareEnemies({left,top,right,bottom}) {
        const {world,em}=this.state;
        const enemies=em.enemies.filter(e=>{
            this.facing(e);
            if(!world.visible.has(hexKey(e.q,e.r))) return false;
            const {x,y}=this.hexToScreen(e.q,e.r);
            return x>=left && y>=top && x<=right && y<=bottom;
        });
        this.units.clear();
        for(const enemy of enemies) {
            const def=em.getDef(enemy.type);
            const image=this.pieces.beast(this.enemyColor(enemy.type),def,this.facings.get(enemy).angle);
            const size=IsometricView.enemyScale(this.engine.enemyMeleeAttack(enemy,def));
            this.units.set(enemy,{image,size});
        }
        return enemies;
    }
    marks() {
        const v=this.vctx;
        if(v.selected && !v.targeting) {
            for(const [key,cost] of v.reachable) {
                if(cost>0) this.ring(parseHexKey(key),'#ffe088',this.scale*.042,'transparent');
            }
            for(const key of v.attackable) this.ring(parseHexKey(key),'#ff7966',2,'#ff433e44');
        }
        if(v.targeting) for(const key of v.targeting.validHexes) this.ring(parseHexKey(key),'#9cecff',2,'#42dfff42');
        if(v.threatOverlay) {
            const max=Math.max(1,...v.threatOverlay.values());
            for(const [key,t] of v.threatOverlay) this.ring(parseHexKey(key),'transparent',1,`hsla(${220-220*t/max},90%,54%,.55)`);
            this.ctx.fillStyle='#fff';
            this.ctx.font='bold 15px monospace';
            this.ctx.textAlign='center';
            this.ctx.fillText(say('hud_threat_map',{}),innerWidth/2,84);
        }
        const {quests,world}=this.state;
        if(!quests.active) return;
        const template=questTemplate(quests.active.questId);
        for(const {q,r} of template.markHexes(quests.active)) {
            const {x,y}=this.hexToScreen(q,r);
            v.questViews.drawMarks(this.ctx,x,y,this.scale,this.scale*QuestViews.MARKER_HEXES);
        }
        for(const {q,r} of template.figureHexes(quests.active)) {
            if(!world.revealed.has(hexKey(q,r))) continue;
            const {x,y}=this.hexToScreen(q,r);
            v.questViews.drawFigure(this.ctx,x,y,this.scale);
        }
    }
    drawScene() {
        clearTimeout(this.cameraSettle);
        if(!this.state.player) return;
        this.ctx.clearRect(0,0,innerWidth,innerHeight);
        if(this.showingWorldMap) return this.renderWorldMap();
        this.fx.beginFrame(performance.now());
        this.preview();
        this.syncCamera();
        this.pieces.prepare(this.tilt,this.angle);
        const bounds=this.bufferedBounds();
        const enemies=this.prepareEnemies(bounds);
        const occupied=new Set([...enemies,this.state.player].map(e=>hexKey(e.q,e.r)));
        this.showLand(occupied,bounds);
        this.drawOverlay(enemies);
    }
    drawAnimationFrame() {
        this.ctx.clearRect(0,0,innerWidth,innerHeight);
        this.fx.beginFrame(performance.now());
        this.drawOverlay(this.units.keys());
    }
    drawOverlay(enemies) {
        this.marks();
        this.showArmy(enemies);
        if(this.realm.needsDraw) this.realm.draw();
        this.drawHitFlashes();
        this.drawAttackIcons();
        this.drawFloats();
        this.kickAnim();
    }
}
