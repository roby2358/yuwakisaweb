'use strict';

class Realm {
    constructor(canvas) {
        // Keep the field outside the scissor when a patch of fog changes.
        const context = canvas.getContext('webgl2',{alpha:true,antialias:true,preserveDrawingBuffer:true});
        if(context) {
            this.renderer = new THREE.WebGLRenderer({canvas,context,alpha:true,antialias:true});
            this.renderer.setPixelRatio(Math.min(devicePixelRatio,2));
            this.renderer.shadowMap.enabled = true;
            this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        } else {
            this.renderer = new SoftwareRenderer(canvas);
        }
        this.scene = new THREE.Scene();
        this.camera = new THREE.OrthographicCamera(-1,1,1,-1,.1,600);
        this.sun = new THREE.DirectionalLight('#ffe0ad',2.35);
        this.sun.castShadow = true;
        this.sun.shadow.mapSize.set(2048,2048);
        this.sun.shadow.normalBias = .018;
        this.sun.shadow.bias = -.00028;
        const rim = new THREE.DirectionalLight('#9bdfff',1.65);
        rim.position.set(3,4,-6);
        this.scene.add(this.sun,this.sun.target,rim,new THREE.HemisphereLight('#e2ecff','#bfa3ed',1.56));
        this.stage = new THREE.Group();
        this.scene.add(this.stage);
        this.damage = new THREE.Box2();
    }
    frame(scale,tilt,angle,x,z,shadow,margin) {
        const width=innerWidth+2*margin, height=innerHeight+2*margin;
        this.setCamera(scale,tilt,angle,x,z,shadow,width,height);
        const style=this.renderer.domElement.style;
        style.left=style.top=`${-margin}px`;
    }
    setCamera(scale,tilt,angle,x,z,shadow,width,height) {
        const w = width/scale/2, h = height/scale/2;
        if (this.width!==width || this.height!==height) {
            this.width=width;
            this.height=height;
            this.renderer.setSize(width,height);
        }
        const cam = this.camera;
        Object.assign(cam,{left:-w,right:w,top:h,bottom:-h});
        cam.position.setFromSphericalCoords(240,Math.PI/2-tilt,angle);
        cam.position.x += x;
        cam.position.z += z;
        cam.lookAt(x,0,z);
        cam.updateProjectionMatrix();
        cam.updateMatrixWorld();
        this.scale=scale;
        this.damage.set(new THREE.Vector2(0,0),new THREE.Vector2(width,height));
        this.sun.position.set(x-16,26,z+9);
        this.sun.target.position.set(x,0,z);
        const s = this.sun.shadow.camera;
        Object.assign(s,{left:-shadow,right:shadow,top:shadow,bottom:-shadow,far:90});
        s.updateProjectionMatrix();
    }
    // Coordinates in the buffered canvas, independent of CSS pan/zoom.
    screenPoint(position) {
        const p=position.clone().project(this.camera);
        return new THREE.Vector2((1+p.x)*this.width/2,(1-p.y)*this.height/2);
    }
    invalidate(position) {
        this.damage.expandByPoint(this.screenPoint(position));
    }
    get needsDraw() { return !this.damage.isEmpty(); }
    draw() {
        if(!this.needsDraw) return;
        // Allow for elevated scenery, cliff faces and cast shadows on both
        // sides of the boundary: what changed, then what can overlap it.
        const pad=4*this.scale;
        const region=this.damage.clone().expandByScalar(pad);
        const left=Math.max(0,Math.floor(region.min.x)), top=Math.max(0,Math.floor(region.min.y));
        const right=Math.min(this.width,Math.ceil(region.max.x)), bottom=Math.min(this.height,Math.ceil(region.max.y));
        this.damage.makeEmpty();
        if(right<=left || bottom<=top) return;
        const partial=left>0 || top>0 || right<this.width || bottom<this.height;
        if(partial) {
            region.min.set(left-pad,top-pad);
            region.max.set(right+pad,bottom+pad);
            for(const mesh of this.stage.children) {
                if(!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
                const sphere=mesh.geometry.boundingSphere;
                const center=mesh.localToWorld(sphere.center.clone());
                mesh.visible=region.distanceToPoint(this.screenPoint(center))<=sphere.radius*this.scale;
            }
        }
        const clip={left,top,right,bottom,partial};
        if(this.renderer.isWebGLRenderer) this.drawWebGL(clip);
        else this.renderer.render(this.scene,this.camera,clip);
        if(partial) for(const mesh of this.stage.children) mesh.visible=true;
    }
    drawWebGL({left,top,right,bottom,partial}) {
        if(partial) {
            this.renderer.setScissor(left,this.height-bottom,right-left,bottom-top);
            this.renderer.setScissorTest(true);
        }
        this.renderer.render(this.scene,this.camera);
        if(partial) this.renderer.setScissorTest(false);
    }
}

function skyIsland() {
    const {Kit,point,noise,pine,autumn,castle,knight} = Models;
    const k = new Kit();
    const grass = ['#76ac42','#8cbf38','#b6ce4b','#58a74e'];
    const cliffs = ['#464258','#65526a','#373756','#524965','#343858'];
    const stream = new Set(['-1,0','-1,1','-2,2','-2,3']);
    for(let r=-3;r<=3;r++) for(let q=-3;q<=3;q++) {
        if(Math.abs(q+r)>3) continue;
        const key = `${q},${r}`, seed = 28+q+7*r;
        const [x,z] = point(q,r);
        const water = stream.has(key);
        const high = r<0 && Math.abs(x)<2.8;
        const y = water ? .14 : high ? 1.49 : .41+Math.floor(noise(seed)*3)*.17;
        const depth = 2.06+noise(seed+41)*1.65-.16*Math.abs(x);
        const color = cliffs[Math.floor(noise(seed+60)*5)];
        k.pillar(color,x,(y-depth)/2-.12,z,.995,.98,y+depth,6);
        k.pillar('#2e304e',x,-depth-.53,z,.98,.57,.86,6);
        k.pillar(water?'#148bb6':'#795038',x,y-.31,z,1,1,.32,6);
        k.pillar(water?'#2cd2dc':grass[seed%4],x,y-.117,z,.982,1,.235,6);
        if(water) {
            for(let i=0;i<6;i++) k.box('#abfff7',x+noise(i+seed)-.5,y+.014,z+noise(i*3+seed)-.5,.32,.025,.06,0);
            continue;
        }
        for(let i=0;i<11;i++) {
            const a = i*2.4+seed, d=.32+.46*noise(i+seed);
            k.rock(['#bedf49','#599338','#ffcf35','#e8f394'][i%4],x+Math.sin(a)*d,y+.04,z+Math.cos(a)*d,.09,.05+.11*noise(a),.084);
        }
        if(high || key==='0,2') continue;
        if(['-3,2','2,0','1,1','-2,-1'].includes(key)) {
            k.at(x,y,z,.84,0,()=>autumn(k,seed));
        } else if(r<=1 || q===-3) {
            for(let i=0;i<3;i++) {
                const s = (.65+noise(i+seed)*.7)*(r===1?.66:1);
                k.at(x+.45*Math.sin(i*2),y,z+.45*Math.cos(i*2),s,0,()=>pine(k,i%2));
            }
        } else {
            for(let i=0;i<3;i++) k.rock('#938584',x+.4*Math.sin(i*2),y+.08,z+.4*Math.cos(i*2),.28,.2,.22);
        }
    }
    k.at(0,1.5,-2.8,1.02,-.11,()=>castle(k));
    k.at(1.73,.76,3,.94,-.46,()=>knight(k));
    for(let i=0;i<9;i++) k.box('#c49b65',.18+i*.11,1.43-i*.082,-1.41+i*.26,1,.18,.36,0);
    // Two curtains of water follow the two exposed edges of the river.
    const [x,z] = point(-2,3);
    for(const side of [-1,1]) for(let i=0;i<10;i++) {
        const h = 3.6+noise(i*side)*1.6;
        const dx = x+side*i*.09, dz=z+1-i*.051;
        k.box(['#6fe8ff','#1babe5','#47dbff','#398eec'][i%4],dx,.15-h/2,dz,.106,h,.15,0);
        k.rock('#d4ffff',dx,.18,dz,.1,.08+noise(i)*.12,.15);
        k.rock('#80ccff',dx,-h-.28,dz,.05,.14,.06);
    }
    for(let i=0;i<24;i++) {
        const a=i*2.4, rad=6+noise(i)*1.45, s=.11+.28*noise(i+4);
        k.rock(cliffs[i%5],Math.sin(a)*rad,-2.4-noise(i*2)*2.1,Math.cos(a)*rad,s,s*1.39,s);
    }
    return k.mesh();
}

function titleScene(realm) {
    const island = skyIsland();
    realm.stage.add(island);
    const canvas = realm.renderer.domElement;
    let angle = .34, drag = null;
    function paint() {
        const mobile = matchMedia('(max-aspect-ratio: 4/5)').matches;
        const size = mobile ? Math.min(innerWidth*.064,innerHeight*.029) : Math.min(innerWidth*.035,innerHeight*.049);
        realm.frame(size,.49,angle,0,0,10,0);
        const dx = mobile ? 0 : innerWidth*.205/size;
        island.position.set(dx*Math.cos(angle),(mobile ? innerHeight*.24/size : -1.58),-dx*Math.sin(angle));
        realm.sun.position.x += island.position.x;
        realm.sun.position.z += island.position.z;
        realm.sun.target.position.copy(island.position);
        realm.draw();
    }
    let frame=0;
    canvas.onpointerdown = e => { drag = e.clientX; canvas.setPointerCapture(e.pointerId); };
    canvas.onpointermove = e => {
        if(drag===null) return;
        angle -= (e.clientX-drag)*.009;
        drag=e.clientX;
        if(!frame) frame=requestAnimationFrame(()=>{ frame=0; paint(); });
    };
    canvas.onlostpointercapture = () => { drag=null; };
    window.addEventListener('resize',paint);
    paint();
    return () => {
        cancelAnimationFrame(frame);
        window.removeEventListener('resize',paint);
        if(realm.renderer.isWebGLRenderer) realm.renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
        realm.stage.remove(island);
        island.geometry.dispose();
        canvas.onpointerdown=canvas.onpointermove=canvas.onlostpointercapture=null;
    };
}
