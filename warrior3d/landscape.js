'use strict';

const Landscape = (() => {
    const {Kit,noise,pine,autumn,castle,flag} = Models;
    const heights=[-.18,.08,.39,.44,.14,.14,.08,.14,.39,.02,.32,.09,.11,.08,.39,.14,.14,.12,.1,.1];
    const colors=['#259ec7','#82b84b','#caa146','#837e89','#388345','#99837a','#9bc748','#4e9945','#edbb4b'];
    const height=hex=>heights[hex.terrain];
    const grassChance=.125;
    const rockChance=.10;
    const prizeColor=hex=>new THREE.Color(hex).multiplyScalar(1.55);
    const starGold=prizeColor('#ffdf52'), skillBlue=prizeColor('#76f6ff'), coinGold=prizeColor('#ffd23e');
    const villageHouse = {walls:'#f5cc92',roof:'#bc4123'};
    const wiseManHut = {walls:'#ae753e',roof:'#603719'};
    function hut(k,{walls,roof}) {
        k.box(walls,0,.35,0,.8,.7,.8,0);
        k.box('#664032',0,.24,.41,.25,.48,.05,0);
        k.box('#ffe473',.25,.4,.41,.16,.17,.04,0);
        k.box('#624144',.29,1,-.19,.16,.69,.18,0);
        k.at(0,.99,0,1,Math.PI/4,()=>k.pillar(roof,0,0,0,0,.86,.77,4));
    }
    function landmark(k,poi) {
        switch(poi.type) {
            case POI.HAVEN:
                k.at(0,0,0,.29,-.24,()=>castle(k));
                break;
            case POI.VILLAGE:
                k.at(-.4,0,-.19,.72,0,()=>hut(k,villageHouse));
                k.at(.31,0,.24,.88,-.24,()=>hut(k,villageHouse));
                break;
            case POI.HUT: hut(k,wiseManHut); break;
            case POI.GARRISON:
            case POI.GARRISON_BUILD:
                k.box('#af8562',0,.41,0,.9,.82,.93,0);
                flag(k,0,.81,0,.65);
                break;
            case POI.RUIN:
                for(const b of [-1,1]) k.pillar('#dfc29d',.38*b,.43,0,.16,.21,.86,7);
                if(poi.ruinState!=='explored') k.box('#af947b',0,.99,0,1.23,.26,.45,0);
                break;
            case POI.SCROLL:
                k.box('#fff3bf',0,.53,0,.57,.75,.13,-.25);
                for(const b of [-1,1]) k.box('#c57924',b*.099,.53+b*.38,0,.75,.14,.22,-.25);
                k.rock('#ec2c29',0,.53,.12,.12,.12,.11);
                break;
            case POI.BREACH:
            case POI.MAW:
                if(poi.closed) break;
                k.part('portal',()=>new THREE.TorusGeometry(.61,.124,6,12),'#fa41cc',0,.73,0,1,1.2,1,0);
                k.rock('#530550',0,.74,0,.6,.75,.2);
                break;
        }
    }
    const forests=new Set([TERRAIN.FOREST,TERRAIN.SPECIAL_FOREST,TERRAIN.DISTRESSED_FOREST]);
    function scatter(k,t,s) {
        if(t===TERRAIN.MOUNTAIN) {
            k.pillar('#888493',0,.68,0,0,.89,1.46,6);
            k.pillar('#eefaff',0,1.16,0,0,.33,.54,6);
            return;
        }
        if(forests.has(t)) {
            const trees=1+Math.floor(noise(s+.5)*3);
            const radius=trees===1 ? 0 : .4;
            for(let i=0;i<trees;i++) {
                const angle=i*2*Math.PI/trees;
                k.at(radius*Math.sin(angle),0,radius*Math.cos(angle),.42+noise(i+s)*.32,0,
                    ()=>noise(i+s*2)>.87 ? autumn(k,s) : pine(k,i%2));
            }
            return;
        }
        const rocky=[TERRAIN.HILLS,TERRAIN.SPECIAL_HILLS,TERRAIN.DISTRESSED_HILLS,
            TERRAIN.QUARRY,TERRAIN.DISTRESSED_QUARRY].includes(t);
        for(let i=0;i<5;i++) {
            if(rocky && noise(s+i+.5)>=rockChance) continue;
            const x=.61*Math.sin(i*2.4+s),z=.61*Math.cos(i*2.4+s);
            if(t===0) k.box('#6bdbf2',x,.01,z,.18+noise(i+s)*.28,.016,.038,0);
            else if(rocky) k.rock('#9b8168',x,.04,z,.2,.08+.23*noise(i+s),.18);
            else if(isChaosTerrain(t)) k.pillar('#b6568c',x,.16,z,0,.13,.6,5);
            else if(noise(s+i)>1-grassChance) {
                k.pillar('#578832',x,.08,z,0,.066,.17,4);
                k.pillar('#649b39',x+.08,.05,z,0,.043,.12,4);
                if(i%2) k.rock('#ffdd58',x,.15,z,.055,.05,.055);
            }
        }
    }
    // Upright sparkle with a faceted front facing local +Z.
    function prizeStar() {
        const rim=[[1,0],[.22,.22],[0,1],[-.22,.22],[-1,0],[-.22,-.22],[0,-1],[.22,-.22]];
        const vertices=[];
        for(let i=0;i<rim.length;i++) {
            const [x,y]=rim[i], [u,v]=rim[(i+1)%rim.length];
            vertices.push(0,0,.25, x,y,0, u,v,0);
            vertices.push(0,0,-.2, u,v,0, x,y,0);
        }
        return new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    }
    function shade(hex) {
        return .83+noise(hex.q+hex.r*103)*.26;
    }
    function ground(k,tile) {
        const {hex,visible}=tile, t=hex.terrain;
        k.shade = (visible ? 1 : .31)*shade(hex);
        k.pillar('#40394b',0,-.85,0,.993,.99,1.42,6);
        k.pillar(t===0?'#197197':'#906044',0,-.24,0,.995,.995,.24,6);
        k.pillar(colors[t] || TERRAIN_COLORS[t],0,-.085,0,.976,.995,.17,6);
        if(!visible) scenery(k,tile,false);
        else if(!forests.has(t)) scatter(k,t,hex.q+hex.r*103);
    }
    function scenery(k,{hex,poi,prizeAngle,visible},occupied) {
        if(occupied && poi && (poi.type===POI.HAVEN || poi.type===POI.VILLAGE)) {
            k.at(-.48,0,-.33,.56,-.12,()=>landmark(k,poi));
        }
        if(!occupied) {
            if(prizeAngle!==null) k.at(0,.96,0,1,prizeAngle,()=>
                k.part('prizeStar',prizeStar,starGold,0,0,0,.52,.88,.45,0));
            else if(hex.skillGem) k.rock(skillBlue,0,.55,0,.31,.54,.31);
            else if(poi) landmark(k,poi);
            else if(hex.goldDeposit && !hex.crop) {
                for(let i=0;i<4;i++) k.pillar(coinGold,0,.07+.13*i,0,.36,.36,.116,10);
            } else if(!hex.crop && (!visible || forests.has(hex.terrain))) scatter(k,hex.terrain,hex.q+hex.r*103);
            if(hex.crop) {
                const x=poi?-.52:0;
                k.rock('#ff8120',x,.38,.32,.32,.31,.32);
                k.rock('#479436',x,.72,.32,.18,.11,.12);
            }
        }
    }
    function decoration(tile,occupied) {
        const k=new Kit();
        k.shade=shade(tile.hex);
        scenery(k,tile,occupied);
        return k.xyz.length ? k.mesh() : null;
    }
    function hasDecoration({hex,poi,prizeAngle}) {
        return poi || prizeAngle!==null || hex.skillGem || hex.goldDeposit || hex.crop || forests.has(hex.terrain);
    }
    return {height,ground,decoration,hasDecoration};
})();

// Ground, low details and fogged scenery stay in spatial batches.
// Visible trees, buildings and rewards can yield to a unit independently.
class LandBatches {
    static side=4;
    constructor(realm) {
        this.realm=realm;
        this.groups=new Map();
        this.dirty=new Set();
    }
    change(key,tile,active) {
        const {hex}=tile;
        const side=LandBatches.side;
        const q=Math.floor(hex.q/side)*side, r=Math.floor(hex.r/side)*side;
        const id=hexKey(q,r);
        let group=this.groups.get(id);
        if(!group) {
            const [x,z]=Models.point(q+(side-1)/2,r+(side-1)/2);
            group={id,x,z,tiles:new Map(),mesh:null};
            this.groups.set(id,group);
        }
        if(active) group.tiles.set(key,tile);
        else group.tiles.delete(key);
        this.dirty.add(group);
        const [x,z]=Models.point(hex.q,hex.r);
        this.realm.invalidate(new THREE.Vector3(x,Landscape.height(hex),z));
    }
    flush() {
        for(const group of this.dirty) {
            if(group.mesh) {
                this.realm.stage.remove(group.mesh);
                group.mesh.geometry.dispose();
            }
            if(!group.tiles.size) {
                this.groups.delete(group.id);
                continue;
            }
            const kit=new Models.Kit();
            for(const tile of group.tiles.values()) {
                const {hex}=tile, [x,z]=Models.point(hex.q,hex.r);
                kit.at(x-group.x,Landscape.height(hex),z-group.z,1,0,()=>Landscape.ground(kit,tile));
            }
            group.mesh=kit.mesh();
            group.mesh.position.set(group.x,0,group.z);
            this.realm.stage.add(group.mesh);
        }
        this.dirty.clear();
    }
}
