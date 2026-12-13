'use strict';

// Low-poly miniatures. Coordinates are in hex radii, Y up. Bake a whole
// miniature into one draw call so dense forests are inexpensive to pan past.
const Models = (() => {
    const T = THREE;
    const shapes = new Map();
    const paint = new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: .88 });
    const gold = '#ffb733', steel = '#cde1ef', ink = '#162038', red = '#ec2936';
    const stone = '#e7cfac', slate = '#365286';
    const noise = n => {
        const v = Math.sin(n * 78.233 + 12.9898) * 43758.5453;
        return v - Math.floor(v);
    };
    const point = (q,r) => [Math.sqrt(3)*(q+r/2), 1.5*r];
    class Kit {
        constructor() {
            this.xyz = [];
            this.rgb = [];
            this.frame = new T.Matrix4();
            this.shade = 1;
        }
        at(x,y,z,s,angle,draw) {
            const parent = this.frame;
            this.frame = parent.clone().multiply(new T.Matrix4().makeRotationY(angle)
                .scale(new T.Vector3(s,s,s)).setPosition(x,y,z));
            draw();
            this.frame = parent;
        }
        part(name,build,c,x,y,z,w,h,d,tilt) {
            if (!shapes.has(name)) {
                const g = build();
                shapes.set(name, (g.index ? g.toNonIndexed() : g).attributes.position);
            }
            const a = shapes.get(name), p = new T.Vector3();
            const m = new T.Matrix4().makeRotationZ(tilt).scale(new T.Vector3(w,h,d)).setPosition(x,y,z);
            m.premultiply(this.frame);
            const color = new T.Color(c).multiplyScalar(this.shade);
            for (let i=0;i<a.count;i++) {
                p.fromBufferAttribute(a,i).applyMatrix4(m);
                this.xyz.push(p.x,p.y,p.z);
                this.rgb.push(color.r,color.g,color.b);
            }
        }
        box(c,x,y,z,w,h,d,tilt) {
            this.part('box',()=>new T.BoxGeometry(),c,x,y,z,w,h,d,tilt);
        }
        pillar(c,x,y,z,top,base,h,n) {
            const ratio = top/base;
            this.part(`${n}:${ratio}`,()=>new T.CylinderGeometry(ratio,1,1,n),c,x,y,z,base,h,base,0);
        }
        rock(c,x,y,z,w,h,d) {
            this.part('rock',()=>new T.DodecahedronGeometry(),c,x,y,z,w,h,d,x+z);
        }
        mesh() {
            const geometry = new T.BufferGeometry();
            geometry.setAttribute('position',new T.Float32BufferAttribute(this.xyz,3));
            geometry.setAttribute('color',new T.Float32BufferAttribute(this.rgb,3));
            geometry.computeVertexNormals();
            const mesh = new T.Mesh(geometry,paint);
            mesh.receiveShadow = mesh.castShadow = true;
            return mesh;
        }
    }
    function pine(k,tone) {
        k.pillar('#6f4034',0,.35,0,.075,.12,.7,6);
        const greens = tone ? ['#115455','#148265','#55af62'] : ['#123946','#14605a','#239476'];
        greens.forEach((c,i)=>k.pillar(c,0,.72+i*.41,0,0,.59-i*.09,1.12,7));
    }
    function autumn(k,seed) {
        k.pillar('#743c2e',0,.55,0,.08,.16,1.1,6);
        k.rock('#da421b',0,1.22,0,.73,.73,.66);
        for(let i=0;i<6;i++) {
            const a = seed+i*2.4;
            k.rock(i%2 ? '#ff8621':'#ffb619',.38*Math.cos(a),1.25+i*.11,.37*Math.sin(a),.49,.46,.53);
        }
    }
    function flag(k,x,y,z,s) {
        k.at(x,y,z,s,0,()=>{
            k.box('#613731',0,.63,0,.045,1.35,.045,0);
            k.rock(gold,0,1.33,0,.09,.12,.09);
            for(let i=0;i<12;i++) {
                const h = i<8 ? .52 : .52-(i-7)*.096;
                k.box(i<6 ? red:'#bc1238',.05+i*.1,.98+.07*Math.cos(i*.58),.09*Math.sin(i*.65),.108,h,.06,0);
            }
        });
    }
    function tower(k,h,r,roof) {
        k.pillar(stone,0,h/2,0,r,r*1.12,h,8);
        for(const y of [.14,h-.12,h+.08]) k.pillar('#c09e88',0,y,0,r*1.17,r*1.17,.14,8);
        for(let i=0;i<8;i++) k.at(0,0,0,1,i*Math.PI/4+Math.PI/8,()=>{
            k.box(stone,0,h+.21,r,.24,.34,.21,0);
            k.box(ink,0,h-.55,r*.97,.14,.38,.06,0);
            k.box('#ffc451',0,h-.55,r,.08,.28,.06,0);
        });
        if(!roof) return;
        k.pillar(slate,0,h+.91,0,0,r*1.4,1.92,8);
        k.pillar('#213056',0,h+.08,0,r*1.32,r*1.44,.14,8);
        k.rock(gold,0,h+1.85,0,.11,.14,.11);
    }
    function castle(k) {
        k.box(stone,0,1,0,2.64,2,1.92,0);
        k.box('#ac8274',0,.25,0,2.75,.5,2,0);
        k.box('#c48f72',0,1.91,0,2.72,.19,2,0);
        for(let i=-3;i<=3;i++) k.box(stone,i*.35,2.16,.89,.21,.36,.25,0);
        k.box('#784636',0,.66,1.03,.99,1.32,.18,0);
        k.box(ink,0,.58,1.14,.76,1.16,.14,0);
        for(let i=-2;i<=2;i++) k.box('#84402a',i*.146,.52,1.222,.116,1.04,.05,0);
        for(const side of [-1,1]) {
            k.at(side*1.26,0,.81,.82,0,()=>tower(k,2.76,.6,false));
            k.at(side*1.05,0,-.71,.9,0,()=>tower(k,3.33,.59,true));
            k.box(red,side*.68,1.42,1.04,.24,.78,.09,0);
            k.box(gold,side*.68,1.46,1.1,.11,.11,.04,.78);
            flag(k,side*1.26,2.4,.81,.69);
        }
        k.at(0,1.8,-.26,1,0,()=>tower(k,2.35,.81,true));
        flag(k,0,5.93,-.26,1.15);
    }
    function knight(k) {
        // Layered cloak, greaves, breastplate, oversized visored helm and crest.
        for(let i=-4;i<=4;i++) {
            k.box(i%2 ? '#a40e30':red,.12*i+.22,.88,-.43,.154,1.49-.05*Math.abs(i),.36,-.32);
        }
        for(const b of [-1,1]) {
            k.box(ink,.265*b,.36,0,.34,.63,.42,0);
            k.box('#475575',.29*b,.18,.06,.4,.34,.59,0);
            k.box(steel,.28*b,.47,.16,.35,.22,.29,0);
            k.box(ink,.56*b,1.02,.06,.32,.74,.4,b*.17);
            k.rock(steel,.55*b,1.35,0,.39,.32,.47);
            k.box(gold,.56*b,1.23,.12,.48,.085,.58,0);
        }
        k.pillar('#7693bc',0,1,0,.61,.42,.76,8);
        k.pillar('#452733',0,.76,0,.51,.5,.19,8);
        k.box(gold,0,.77,.49,.24,.18,.08,0);
        k.pillar(red,0,1.49,0,.57,.64,.25,9);
        k.pillar('#91a9c6',0,2,0,.62,.56,.87,10);
        k.pillar(steel,0,2.48,0,.28,.64,.31,10);
        k.pillar('#e9f4ff',0,2.31,0,.67,.68,.13,10);
        k.box(ink,0,2.14,.52,.94,.19,.18,0);
        k.box(gold,0,2.19,.634,.117,.52,.09,0);
        for(let i=-2;i<=2;i++) k.box(ink,i*.126,1.83,.57,.056,.23,.09,0);
        k.rock(red,0,2.82,-.1,.21,.37,.52);
        k.rock('#be1232',0,2.75,-.54,.21,.3,.47);
        k.rock(red,0,2.43,-.87,.17,.44,.24);
        k.at(-.8,.83,.4,1,0,()=>{
            k.box('#502c30',0,0,0,.125,.64,.13,0);
            k.box(gold,0,.23,0,.68,.12,.17,0);
            k.box(steel,0,.92,0,.24,1.32,.115,0);
            k.box('#ffffff',-.06,.92,.068,.12,1.32,.028,0);
            k.pillar(steel,0,1.71,0,0,.17,.32,4);
        });
        k.at(.71,.89,.48,1,.38,()=>{
            for (const [c,z,r] of [[gold,0,.66],['#791631',.06,.56],[red,.09,.48]]) {
                k.part('shield',()=>new T.CylinderGeometry(1,1,1,6).rotateX(Math.PI/2),c,0,0,z,r,r*1.17,.1,0);
            }
            k.box(gold,0,0,.17,.31,.31,.055,.785);
        });
    }
    function beast(k,c,def) {
        k.rock(c,0,.6,0,.55,.6,.52);
        const crowned=['boss','guard'].includes(def.behavior);
        if(crowned) k.pillar(gold,0,1,0,.52,.45,.16,8);
        if(!def.chaosSpawned) {
            k.rock('#e6aa82',0,.51,.41,.27,.17,.23);
            k.rock(ink,0,.56,.63,.085,.07,.05);
        }
        if(enemyIsRanged(def)) {
            k.box('#5d3020',-.59,.62,.28,.064,1.27,.08,.11);
            k.rock('#eb74ff',-.66,1.32,.28,.15,.24,.16);
        }
        for(const b of [-1,1]) {
            if(def.chaosSpawned) {
                k.pillar(crowned?gold:'#ffdf9b',.33*b,1.06,0,0,.18,.57,5);
                k.box('#583272',.61*b,.84,-.24,.48,.29,.18,.56*b);
            } else {
                k.rock(c,.35*b,1.02,0,.2,.25,.15);
            }
            k.box(ink,.19*b,.74,.43,.29,.18,.12,.29*b);
            k.box('#ff5421',.17*b,.72,.5,.122,.089,.03,.29*b);
            k.rock(ink,.26*b,.14,.15,.22,.18,.32);
            k.rock(c,.5*b,.49,.11,.2,.24,.21);
        }
    }
    return {Kit,point,noise,pine,autumn,castle,knight,beast,flag};
})();
