const T=THREE, V=T.Vector3, TAU=Math.PI*2
const {sin,cos,abs,sqrt,max,min,floor}=Math
let seed=7283
function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
const range=(a,b)=>a+(b-a)*rand()
const pick=a=>a[floor(rand()*a.length)]
const scene=new T.Scene(),camera=new T.PerspectiveCamera(54,1,.08,320)
const renderer=new T.WebGLRenderer({antialias:true,canvas:document.querySelector('canvas')})
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFSoftShadowMap
const sun=new T.DirectionalLight(0xffecd0,2.05),skyLight=new T.HemisphereLight(0xfff7fa,0xffd6c2,1.58)
scene.add(sun,skyLight,sun.target)
sun.castShadow=true
sun.shadow.mapSize.set(2048,2048)
Object.assign(sun.shadow.camera,{left:-23,right:23,top:23,bottom:-23,near:.5,far:95})
sun.shadow.bias=-.00024
sun.shadow.normalBias=.028
scene.fog=new T.FogExp2(0xb8eafb,.012)
const material=new T.MeshStandardMaterial({vertexColors:true,flatShading:true,side:T.DoubleSide,roughness:1})
const boxGeo=new T.BoxGeometry(),gemGeo=new T.DodecahedronGeometry(1),chunkGeo=new T.IcosahedronGeometry(1)
const cyls=new Map()
// Bake small shapes into a single vertex buffer per independently moving object.
class Model{
 constructor(){this.points=[];this.colors=[]}
 tri(a,b,c,col){
  this.points.push(...a,...b,...c)
  const color=new T.Color(col)
  for(let j=0;j<3;j++)this.colors.push(color.r,color.g,color.b)
 }
 shape(geo,pos,scale,rot,col){
  const p=geo.attributes.position,v=new V(),q=rot.isQuaternion?rot:new T.Quaternion().setFromEuler(new T.Euler(...rot))
  const color=new T.Color(col)
  for(let i=0;i<(geo.index?geo.index.count:p.count);i++){
   v.fromBufferAttribute(p,geo.index?geo.index.getX(i):i).multiply(scale).applyQuaternion(q).add(pos)
   this.points.push(v.x,v.y,v.z)
   this.colors.push(color.r,color.g,color.b)
  }
 }
 box(x,y,z,w,h,d,c){this.shape(boxGeo,new V(x,y,z),new V(w,h,d),[0,0,0],c)}
 tilted(x,y,z,w,h,d,c,r){this.shape(boxGeo,new V(x,y,z),new V(w,h,d),r,c)}
 gem(x,y,z,w,h,d,c){this.shape(gemGeo,new V(x,y,z),new V(w,h,d),[0,0,0],c)}
 rock(x,y,z,w,h,d,c){this.shape(chunkGeo,new V(x,y,z),new V(w,h,d),[rand(),rand(),rand()],c)}
 pole(a,b,r,t,color,n){
  const k=[r,t,n].join('/')
  if(!cyls.has(k))cyls.set(k,new T.CylinderGeometry(t,r,1,n))
  const v=new V(...b).sub(new V(...a)),q=new T.Quaternion().setFromUnitVectors(new V(0,1,0),v.clone().normalize())
  this.shape(cyls.get(k),new V(...a).addScaledVector(v,.5),new V(1,v.length(),1),q,color)
 }
 mesh(){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(this.points,3))
  g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3))
  g.computeVertexNormals()
  const m=new T.Mesh(g,material)
  m.castShadow=m.receiveShadow=true
  return m
 }
}
function mount(m,x,y,z){
 const mesh=m.mesh()
 mesh.position.set(x,y,z)
 scene.add(mesh)
 return mesh
}
const bark=0x96532f, dark=0x512d27,rope=0xf2c176,red=0xed4825
const greens=[0x569f21,0x85bd22,0x279042,0x37972d,0x17753e]
const stones=[0x76747a,0x8a8581,0x676773,0x9a9180,0x605f68]
function frond(m,x,y,z,angle,len,rise,drop,width,c,split){
 function point(t,w){
  const side=w*width*sin(t*Math.PI)**.6
  return [x+cos(angle)*len*t-sin(angle)*side,y+rise*t-drop*t*t-abs(w)*width*.36*sin(t*Math.PI),z+sin(angle)*len*t+cos(angle)*side]
 }
 const steps=split?9:3
 for(let i=0;i<steps;i++){
  const a=i/steps,b=(i+1)/steps
  for(const side of [-1,1]){
   const p=point(a,0),q=point(b,0),r=point(a,side),s=point(b,side)
   if(split&&i>1&&i<steps-1&&rand()<.6){
    const v=point(a+.024,.42*side)
    m.tri(p,q,v,c);m.tri(q,s,v,c);m.tri(v,s,point(a+.04,side),c)
   }else{m.tri(p,q,r,c);m.tri(r,q,s,c)}
  }
 }
}
function palm(m,x,y,z,h,lean){
 const at=t=>[x+lean*t*t,y+t*h,z+.35*sin(t*3)]
 for(let i=0;i<11;i++){
  const r=h*(.056-.0024*i)
  m.pole(at(i/11),at((i+1)/11),r,r*.84,i%3===0?0x854527:0xa65c32,8)
  m.pole(at((i+.88)/11),at((i+1)/11),r*.91,r*.94,0x70412b,8)
 }
 const [a,b,d]=at(1)
 for(let i=0;i<14;i++){
  const top=i>7
  frond(m,a,b,d,i*2.4,h*range(.45,.64),h*(top?.65:.32),h*(top?.59:range(.47,.62)),h*.111,
   pick(top?[0x95ca1d,0x69b721,0x3aa52c]:[0x107839,0x218e30,0x48ac24]),true)
 }
 for(let i=0;i<5;i++)m.gem(a+.31*cos(i*1.26),b-.26+rand()*.19,d+.31*sin(i*1.26),.22,.26,.22,0x72351b)
}
function plant(m,x,y,z,h){
 for(let j=0;j<9;j++)frond(m,x,y,z,j*2.4,h*range(.45,.97),h*1.4,h*range(.42,1.35),h*.18,pick(greens),false)
}
function log(m,x,y,z,a,l,r){
 const at=t=>[x+l*t*cos(a),y+r,z+l*t*sin(a)]
 m.pole(at(-.5),at(.5),r,r*.95,bark,8)
 m.pole(at(-.51),at(.51),r*.8,r*.8,rope,8)
}
function explorer(){
 const root=new T.Group(),body=new Model()
 // boots and trouser cuffs pivot independently
 const legs=[],arms=[]
 for(const side of [-1,1]){
  const leg=new Model()
  leg.box(0,-.16,0,.208,.32,.25,0x204257)
  leg.box(0,-.36,0,.164,.18,.195,0xc47341)
  leg.box(0,-.51,-.035,.216,.19,.312,0x643320)
  leg.box(0,-.59,-.035,.226,.06,.322,0x38252b)
  leg.box(0,-.426,0,.222,.065,.245,0x975328)
  const l=leg.mesh()
  l.position.set(side*.132,.62,0);legs.push(l);root.add(l)
  const arm=new Model()
  arm.box(0,-.14,0,.19,.255,.267,0x149890)
  arm.box(0,-.29,0,.196,.073,.273,0xffebc8)
  arm.box(0,-.39,0,.154,.215,.2,0xcd774b)
  arm.gem(0,-.529,0,.109,.123,.135,0xeb965b)
  const hand=arm.mesh()
  hand.position.set(side*.339,1.089,0);hand.rotation.z=side*.125
  arms.push(hand);root.add(hand)
 }
 body.box(0,.853,0,.537,.556,.337,0x108884)
 body.box(0,.646,0,.55,.085,.366,dark)
 body.gem(0,1.421,-.02,.381,.368,.35,0xf2a261)
 body.gem(0,1.493,.056,.418,.388,.363,0x46252a)
 for(let i=0;i<11;i++){
  let a=i*.347
  body.gem(.322*cos(a),1.37+sin(i*4)*.047,.26*sin(a),.103,.176,.125,0x512a23)
 }
 for(const side of [-1,1]){
  body.gem(side*.355,1.4,-.076,.08,.098,.065,0xe69257)
  body.gem(side*.139,1.424,-.319,.033,.057,.03,0x342022)
  body.box(side*.2,.927,0,.08,.42,.415,bark)
 }
 body.pole([0,1.117,0],[0,1.237,0],.376,.312,red,10)
 body.tilted(-.421,1.082,.176,.39,.116,.066,red,[0,.28,.35])
 body.tri([-.55,1.08,.24],[-.56,.971,.24],[-.79,1.04,.29],red)
 // canvas rucksack, pocket straps and bedroll
 body.box(0,.895,.278,.518,.516,.23,0x73391c)
 body.box(0,.892,.31,.477,.452,.232,0xbc6324)
 body.box(0,.821,.434,.344,.196,.065,0xe5892e)
 body.box(0,1.006,.433,.472,.163,.059,0xe89639)
 for(const s of [-1,1]){
  body.box(s*.147,.904,.471,.054,.365,.026,0x73351e)
  body.box(s*.147,.91,.488,.065,.05,.02,0xffc950)
  body.box(s*.299,.784,.276,.111,.22,.166,bark)
 }
 body.pole([-.34,1.144,.321],[.34,1.144,.321],.105,.105,0x3d7772,10)
 for(const s of [-1,1])body.pole([s*.17,1.144,.321],[s*.22,1.144,.321],.111,.111,dark,10)
 for(const [h,r,t,c] of [[1.589,.595,.605,0xba6c27],[1.62,.605,.36,0xffc556],[1.646,.392,.372,0xe34622],[1.733,.372,.32,0xffbf4a]]){
  body.pole([0,h,0],[0,h+(h===1.733?.144:h===1.646?.09:.035),0],r,t,c,16)
 }
 body.pole([0,1.877,0],[0,1.91,0],.32,.238,0xffd26a,16)
 root.add(body.mesh())
 scene.add(root)
 return {root,legs,arms}
}
