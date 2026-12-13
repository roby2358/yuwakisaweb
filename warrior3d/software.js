'use strict';

// File launches on machines without a WebGL driver use the very same scene,
// camera and meshes. Orthographic projection lets us interpolate depth linearly.
class SoftwareRenderer {
    constructor(canvas) {
        this.domElement=canvas;
        this.ctx=canvas.getContext('2d');
    }
    setSize(w,h) {
        this.domElement.width=w;
        this.domElement.height=h;
        this.pixels=this.ctx.createImageData(w,h);
        this.depth=new Float32Array(w*h);
    }
    render(scene,camera) {
        this.pixels.data.fill(0);
        this.depth.fill(Infinity);
        scene.updateMatrixWorld();
        camera.updateMatrixWorld();
        const projection=new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
        scene.traverseVisible(obj=>{
            if(!obj.isMesh) return;
            const {position,color}=obj.geometry.attributes;
            const mat=new THREE.Matrix4().multiplyMatrices(projection,obj.matrixWorld);
            const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3();
            const normal=new THREE.Vector3(), side=new THREE.Vector3();
            const light=new THREE.Vector3(-16,26,9).normalize();
            for(let i=0;i<position.count;i+=3) {
                a.fromBufferAttribute(position,i);
                b.fromBufferAttribute(position,i+1);
                c.fromBufferAttribute(position,i+2);
                normal.subVectors(b,a).cross(side.subVectors(c,a)).transformDirection(obj.matrixWorld);
                const brightness=.52+.23*normal.y+.7*Math.max(0,normal.dot(light));
                for(const p of [a,b,c]) {
                    p.applyMatrix4(mat);
                    p.x=(p.x+1)*this.pixels.width*.5;
                    p.y=(1-p.y)*this.pixels.height*.5;
                }
                this.triangle(a,b,c,color.array,i*3,brightness);
            }
        });
        this.ctx.putImageData(this.pixels,0,0);
    }
    triangle(a,b,c,rgb,idx,light) {
        const dx=b.x-a.x,dy=b.y-a.y,ex=c.x-a.x,ey=c.y-a.y;
        const det=dx*ey-dy*ex;
        if(det>=0) return;
        const {width,height,data}=this.pixels;
        const left=Math.max(0,Math.ceil(Math.min(a.x,b.x,c.x)));
        const right=Math.min(width-1,Math.max(a.x,b.x,c.x));
        const top=Math.max(0,Math.ceil(Math.min(a.y,b.y,c.y)));
        const bottom=Math.min(height-1,Math.max(a.y,b.y,c.y));
        const r=255*Math.pow(rgb[idx]*light,.455);
        const g=255*Math.pow(rgb[idx+1]*light,.455);
        const blue=255*Math.pow(rgb[idx+2]*light,.455);
        for(let y=top;y<=bottom;y++) for(let x=left;x<=right;x++) {
            const u=((x-a.x)*ey-(y-a.y)*ex)/det;
            const v=((y-a.y)*dx-(x-a.x)*dy)/det;
            if(u<0 || v<0 || u+v>1) continue;
            const z=a.z+(b.z-a.z)*u+(c.z-a.z)*v;
            const j=y*width+x;
            if(z>=this.depth[j]) continue;
            this.depth[j]=z;
            data[4*j]=r;
            data[4*j+1]=g;
            data[4*j+2]=blue;
            data[4*j+3]=255;
        }
    }
}
