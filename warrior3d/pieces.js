'use strict';

// Orthographic projection keeps a model's appearance constant as it moves.
// Photograph it at high resolution once per viewing angle, shadow included.
class PieceStudio {
    static scale=80;
    constructor() {
        this.realm=new Realm(document.createElement('canvas'));
        const {sun,renderer,scene}=this.realm;
        if(renderer.isWebGLRenderer) {
            renderer.setPixelRatio(1);
            sun.shadow.mapSize.set(256,256);
            const floor=new THREE.Mesh(new THREE.CircleGeometry(.99,32),
                new THREE.ShadowMaterial({opacity:.36}));
            floor.rotation.x=-Math.PI/2;
            floor.receiveShadow=true;
            scene.add(floor);
        }
    }
    aim(tilt,angle) {
        const scale=PieceStudio.scale;
        this.realm.setCamera(scale,tilt,angle,0,0,2,scale*3,scale*3);
        const camera=this.realm.camera;
        camera.top+=.5;
        camera.bottom+=.5;
        camera.updateProjectionMatrix();
    }
    capture(mesh) {
        if(!mesh) return null;
        const {stage,renderer,scene,camera}=this.realm;
        const source=renderer.domElement;
        stage.add(mesh);
        const image=document.createElement('canvas');
        image.width=source.width;
        image.height=source.height;
        const ctx=image.getContext('2d');
        if(renderer.isWebGLRenderer) renderer.render(scene,camera);
        else renderer.render(scene,camera,{left:0,top:0,right:image.width,bottom:image.height});
        ctx.drawImage(source,0,0);
        stage.remove(mesh);
        mesh.geometry.dispose();
        return image;
    }
}

class PieceLayer {
    constructor(canvas) {
        this.canvas=canvas;
        this.ctx=canvas.getContext('2d');
        this.studio=new PieceStudio();
        this.images=new Map();
        this.previous=[];
        this.angle=null;
    }
    prepare(tilt,angle) {
        if(this.angle===angle) return;
        this.angle=angle;
        this.studio.aim(tilt,angle);
        this.images.clear();
    }
    image(key,build) {
        if(!this.images.has(key)) this.images.set(key,this.studio.capture(build()));
        return this.images.get(key);
    }
    knight(angle=this.angle-.73) {
        return this.image('hero:'+angle,()=>{
            const kit=new Models.Kit();
            Models.knight(kit);
            const mesh=kit.mesh();
            mesh.scale.setScalar(.62);
            mesh.rotation.y=angle;
            return mesh;
        });
    }
    beast(color,def,angle=this.angle) {
        const key=[color,def.behavior,def.chaosSpawned,enemyIsRanged(def),angle].join(':');
        return this.image(key,()=>{
            const kit=new Models.Kit();
            Models.beast(kit,color,def);
            const mesh=kit.mesh();
            mesh.rotation.y=angle;
            return mesh;
        });
    }
    // Tile-local cache dies with the tile when it leaves the terrain buffer.
    scenery(tile,taken) {
        if(!tile.images || tile.angle!==this.angle) {
            tile.angle=this.angle;
            // Even when first seen occupied, have its normal art ready for
            // the instant the unit leaves or is defeated.
            tile.images={open:this.studio.capture(Landscape.decoration(tile,false))};
        }
        if(!taken) return tile.images.open;
        if(!tile.poi) return null;
        if(!('occupied' in tile.images)) {
            tile.images.occupied=this.studio.capture(Landscape.decoration(tile,true));
        }
        return tile.images.occupied;
    }
    paint(items,scale) {
        const {canvas,ctx,previous}=this;
        const ratio=Math.min(devicePixelRatio,1.5);
        const w=Math.round(innerWidth*ratio), h=Math.round(innerHeight*ratio);
        if(canvas.width!==w || canvas.height!==h) {
            canvas.width=w;
            canvas.height=h;
            canvas.style.width=`${innerWidth}px`;
            canvas.style.height=`${innerHeight}px`;
            ctx.setTransform(ratio,0,0,ratio,0,0);
            ctx.imageSmoothingQuality='low';
        } else if(this.scale===scale && previous.length===items.length && items.every((p,i)=>
            p.image===previous[i].image && p.size===previous[i].size && p.x===previous[i].x && p.y===previous[i].y)) return;
        this.previous=items;
        this.scale=scale;
        ctx.clearRect(0,0,innerWidth,innerHeight);
        for(const {image,x,y,size=1} of items.slice().sort((a,b)=>a.y-b.y)) {
            const s=scale*size;
            ctx.drawImage(image,x-1.5*s,y-2*s,3*s,3*s);
        }
    }
}
