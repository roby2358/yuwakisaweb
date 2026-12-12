function inland(x,z){
 return 19-Math.hypot(x+15,(z+8)*.635)+.65*sin(.53*z)+.66*cos(.34*x+.33*z)+3*Math.exp(-((z+21)**2)/32)
}
function height(x,z){
 const d=inland(x,z)
 const hill=max(0,d-6)
 return min(.56,d*.22)+.035*sin(x*1.3+z)*sin(.72*z)+hill*(.17+.11*sin(.43*x)*cos(.31*z))
}
function green(x,z){
 return inland(x,z)>5.85+.72*sin(1.15*z+.61*x)+.32*cos(2*x-z)
}
const world=new Model(),nodes=[],obstacles=[],buildings={},sparks=[],gulls=[]
function ground(){
 const field=new Model(),size=.56
 function vertex(i,j){
  const x=i*size+sin(i*13+j*41)*.15,z=j*size+sin(j*21+i*8)*.15
  return [x,height(x,z),z]
 }
 function triangle(a,b,c){
  const x=(a[0]+b[0]+c[0])/3,z=(a[2]+b[2]+c[2])/3
  const grass=green(x,z)
  const col=grass?new T.Color(0x89c338).lerp(new T.Color(0x50aa38),.5+.45*sin(x)*cos(z*.77)):
   new T.Color(0xffda91).lerp(new T.Color(0xdfa95e),max(0,1-inland(x,z)*.74))
  field.tri(a,b,c,col.multiplyScalar(range(.945,1.045)))
 }
 for(let i=-71;i<20;i++)for(let j=-80;j<50;j++){
  if(inland(i*size,j*size)<-2)continue
  const a=vertex(i,j),b=vertex(i+1,j),c=vertex(i,j+1),d=vertex(i+1,j+1)
  triangle(a,c,b);triangle(c,d,b)
 }
 const mesh=mount(field,0,0,0)
 mesh.castShadow=false
}
function sea(){
 const g=new T.PlaneGeometry(320,320,188,188).rotateX(-Math.PI/2)
 const dist=[]
 for(let i=0;i<g.attributes.position.count;i++)dist.push(-inland(g.attributes.position.getX(i),g.attributes.position.getZ(i)))
 g.setAttribute('depth',new T.Float32BufferAttribute(dist,1))
 const uniforms={t:{value:0},light:{value:new T.Color(1,1,1)}}
 const water=new T.Mesh(g,new T.ShaderMaterial({
  uniforms,vertexShader:`attribute float depth; varying float d; varying vec3 p;uniform float t;
  void main(){ p=position; d=depth; p.y=.046*sin(p.x*2.+p.z+t*1.6)+.027*cos(p.z*2.4-t);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
  fragmentShader:`varying vec3 p;varying float d;uniform float t;uniform vec3 light;
  float hash(vec2 a){return fract(sin(dot(a,vec2(21.3,53.9)))*4776.31);}
  void main(){
   vec2 coord=p.xz+vec2(sin(p.z*5.+t)*.09,sin(p.x*2.+t)*.085);
   float depth=d+.16*sin(coord.x*3.+coord.y*1.3)+.12*sin(coord.y*6.);
   vec3 col=mix(vec3(.35,.95,.77),vec3(.008,.68,.72),smoothstep(0.,2.6,depth));
   col=mix(col,vec3(.004,.32,.66),smoothstep(2.,14.,depth));
   col=mix(col,vec3(.018,.23,.54),smoothstep(12.,50.,depth));
   float wave=depth+.22*sin(t*1.7+coord.y*2.);
   if(wave<.22||abs(wave-.65)<.053||abs(wave-1.6)<.033)col=mix(col,vec3(.92,1.,1.),.87);
   vec2 uv=coord*vec2(1.5,6.);uv.x+=t*.36;
   float r=hash(floor(uv)),f=sin(t*1.65+r*461.);
   if(r>.78&&abs(fract(uv.y)-.5)<.12&&abs(fract(uv.x)-.5)<.24+.19*f)col+=vec3(.45,.64,.65)*(.48+.52*f);
   col=mix(col,vec3(.54,.87,.97),smoothstep(37.,160.,length(cameraPosition-p))*.75);
   gl_FragColor=vec4(col*light,1.);
   #include <colorspace_fragment>
  }`
 }))
 scene.add(water)
 return uniforms
}
function sky(){
 const uniforms={high:{value:new T.Color(0x44b8f8)},low:{value:new T.Color(0xbfeeff)}}
 const dome=new T.Mesh(new T.SphereGeometry(215,36,24),new T.ShaderMaterial({
  uniforms,side:T.BackSide,vertexShader:`varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec3 dir;uniform vec3 high,low;void main(){
  gl_FragColor=vec4(mix(low,high,smoothstep(-.02,.29,normalize(dir-cameraPosition).y)),1.);
  #include <colorspace_fragment>
  }`
 }))
 scene.add(dome)
 const clouds=new Model()
 for(let i=0;i<32;i++){
  let a=TAU*i/32,y=range(6,19)
  for(let j=-4;j<=4;j++){
   const r=range(2,5)*(1-abs(j)*.15)
   clouds.gem(sin(a)*93+j*2,y+r*.33,cos(a)*93,r*1.8,r,r*1.3,0xffffff)
  }
 }
 const cloud=mount(clouds,0,0,0)
 cloud.material=new T.MeshBasicMaterial({color:0xffffff,fog:false})
 cloud.castShadow=false
 for(let i=0;i<9;i++){
  const m=new Model()
  for(const s of [-1,1]){
   m.tri([0,0,0],[.46*s,.23,0],[0,0,.19],0x37475a)
   m.tri([.28*s,.14,.08],[.46*s,.23,0],[.88*s,.063,.05],0x37475a)
  }
  gulls.push(mount(m,0,0,0))
 }
 return {uniforms,cloud}
}
function bluff(x,z,w,h){
 for(let i=0;i<11;i++){
  const a=i*2.4,r=w*sqrt(i/11),y=h*(1-.6*i/11)*range(.74,1.14)
  const u=x+cos(a)*r,v=z+sin(a)*r
  world.rock(u,.12,v,w*.55,y*1.19,w*.54,pick(stones))
  world.gem(u,.8*y,v,w*.49,y*.22,w*.48,pick(greens))
  if(i%2===0)palm(world,u,.91*y,v,range(1.7,3.5),range(-1,1))
 }
}
function sailingBoat(x,z,s){
 world.pole([x,.04,z],[x,s*.45,z],s*.65,s,bark,8)
 world.pole([x,.4,z],[x,3*s,z],.06,.04,dark,7)
 world.tri([x-.09,2.88*s,z],[x-.1,.63*s,z],[x-1.27*s,.7*s,z],0xfff6cf)
 world.tri([x+.09,2.5*s,z],[x+.1,.66*s,z],[x+.94*s,.81*s,z],0xff673b)
}
let tent
function camp(){
 const m=new Model(),x=-3.75,z=-7.8
 // Ridge tent: overlapping canvas fly, stitched edge, shadowed doorway
 for(const s of [-1,1]){
  m.tilted(s*.884,1.24,0,3.13,.095,3.54,0xe94b21,[0,0,-s*.943])
  m.tilted(s*.884,1.24,1.68,3.13,.12,.21,0xffb542,[0,0,-s*.943])
  m.tri([0,2.48,1.38],[1.76*s,0,1.38],[0,0,1.38],0xf98929)
  m.tri([0,2.26,1.41],[1*s,.01,1.41],[0,0,1.41],0x442731)
  m.tri([0,2.26,1.44],[.86*s,.09,1.44],[1.16*s,.6,1.62],0xffc356)
  for(const d of [-1,1]){
   m.pole([s*1.17,.79,d*1.66],[s*2.27,.05,d*1.99],.019,.019,rope,6)
   m.pole([s*2.27,0,d*1.99],[s*2.33,.36,d*2.02],.055,.055,dark,7)
  }
 }
 m.pole([0,2.53,-1.91],[0,2.53,1.98],.074,.074,bark,8)
 m.pole([0,0,1.76],[0,2.8,1.76],.057,.057,bark,8)
 m.box(0,.073,1.66,1.8,.08,1,0xbd5934)
 m.box(0,.117,1.97,1.81,.02,.11,rope)
 tent=mount(m,x,height(x,z)-.1,z)
 tent.rotation.y=.36
 obstacles.push([x,z,1.72])
 for(let i=0;i<8;i++){
  const t=i/8,u=-9+5.35*t,v=3.95-1.1*t-.64*sin(t*Math.PI)
  world.pole([u,v,-7],[u+.67,3.95-1.1*(t+.125)-.64*sin((t+.125)*Math.PI),-7],.016,.016,dark,5)
  world.tri([u,v,-7],[u+.49,v-.1,-7],[u+.23,v-.55,-7],[red,rope,0x128d83,0xfff4cd][i%4])
 }
 const fx=-1.58,fz=-4.65,y=height(fx,fz)
 for(let i=0;i<10;i++)world.rock(fx+.58*sin(i*.63),y+.096,fz+.58*cos(i*.63),.23,.2,.21,pick(stones))
 for(let j=0;j<3;j++)log(world,fx,y+.12*j,fz,j*1.1,.98,.108)
 for(let j=0;j<9;j++){
  const flame=new Model()
  flame.rock(0,0,0,.145,.33,.15,0xffffff)
  const f=mount(flame,fx+.218*sin(j*2.3),y+.42,fz+.2*cos(j*2.3))
  f.material=new T.MeshBasicMaterial({color:[0xff6223,0xffaf10,0xffec64][j%3]})
  sparks.push(f)
 }
 log(world,-3.33,height(-3.33,-3.94),-3.94,1.25,1.73,.23)
 for(let i=0;i<3;i++)log(world,-5.6,1.04+i*.09,-4.87+.34*i,.2,1.54,.18)
}
function source(kind,x,z,scale){
 const m=new Model(),y=max(0,height(x,z))
 if(kind==='palm'){
  const lean=range(-1.5,1.5)
  palm(m,0,0,0,scale,x===3.61?1.75:lean)
  obstacles.push([x,z,.38])
 }
 if(kind==='rock'||kind==='stone'){
  for(let i=0;i<4;i++)m.rock(range(-.46,.46)*scale,.24*scale,range(-.31,.31)*scale,scale*range(.4,.86),range(.32,.81)*scale,.66*scale,pick(stones))
  if(kind==='rock')obstacles.push([x,z,scale*.69])
 }
 if(kind==='wood'){
  log(m,0,0,0,-.4,1.26,.106)
  log(m,.06,.1,0,.25,1.04,.088)
  log(m,-.21,0,.19,-.62,.9,.084)
 }
 if(kind==='fiber'||kind==='berry'){
  plant(m,0,0,0,scale)
  if(kind==='berry')for(let i=0;i<8;i++)m.gem(.33*cos(i*2.4),.45+.18*sin(i),.33*sin(i*2.4),.114,.125,.11,red)
 }
 if(kind==='crystal'){
  for(let i=0;i<6;i++){
   const a=i*2.4,h=range(.38,1.04)
   m.pole([0,0,0],[.4*cos(a),h,.4*sin(a)],.16,.11,0x7059de,5)
   m.pole([.4*cos(a),h,.4*sin(a)],[.51*cos(a),h+.24,.51*sin(a)],.11,.004,0x72e7ff,5)
  }
 }
 if(kind==='shell'){
  for(let i=-3;i<=3;i++)m.pole([0,.057,0],[sin(.31*i)*.38,.11,-.38*cos(.31*i)],.032,.077,i%2?0xff8363:0xffb897,7)
 }
 if(kind==='fish'){
  for(let i=0;i<3;i++){
   m.gem(i*.39,.064,sin(i*4)*.36,.22,.095,.102,0x167489)
   m.gem(i*.39+.217,.071,sin(i*4)*.36,.081,.061,.115,0xff9725)
  }
 }
 const mesh=mount(m,x,y,z)
 nodes.push({id:String(nodes.length),kind,x,z,mesh})
}
function populate(){
 for(const args of [
  ['palm',-4.84,-.69,5.64],['palm',-8.9,-7,6.88],['palm',-6.2,-11.7,5.7],
  ['palm',3.61,-4.55,5.25],['palm',-2.85,-13.1,5.36],['palm',-1.47,-14.15,3.89],
  ['wood',.58,-3.2,1],['stone',1.94,-1.34,.39],['wood',-2.5,.38,1],['rock',-4.44,.46,1.12],
  ['fiber',-2.8,-1.95,.97],['berry',-3.66,-.38,1],['shell',3.29,.47,1],['rock',2.97,-5.33,.79],
  ['stone',-.13,-8.5,.46],['wood',1.68,-6.25,1],['shell',2.36,-3.58,1]
 ])source(...args)
 for(let i=0;i<630;i++){
  const x=range(-35,7),z=range(-39,23),d=inland(x,z)
  if(x>-9&&z>-16&&z<4&&d>0||d< -1.36||d>-.5&&d<.45)continue
  if(nodes.some(n=>Math.hypot(x-n.x,z-n.z)<1.45))continue
  if(d<0)source('fish',x,z,1)
  else if(d<5.8)source(pick(['wood','stone','shell','shell']),x,z,range(.31,.48))
  else{
   const k=pick(['palm','palm','palm','rock','fiber','fiber','berry','crystal','wood','stone'])
   source(k,x,z,k==='palm'?range(3,7):k==='stone'?.43:range(.8,1.4))
  }
 }
 // Some shoals swim farther out in the shallows.
 for(const n of nodes.filter(n=>n.kind==='fish')){
  if(n.x<0)continue
  const offset=.4+.8*rand()
  n.x+=offset
  n.mesh.position.x=n.x
  n.mesh.rotation.y=range(-1,1)
 }
}
function details(){
 for(let i=0;i<6900;i++){
  const x=range(-36,7),z=range(-40,24),d=inland(x,z),y=height(x,z)
  if(d<.19)continue
  if(!green(x,z)){
   if(rand()<.38)world.rock(x,y+.009,z,range(.036,.139),range(.014,.041),.08,pick([0xe4ae5e,0xffefba,0xc3935d]))
   continue
  }
  const r=rand()
  if(r<.055){plant(world,x,y,z,range(.45,1.23));continue}
  for(let j=0;j<5;j++){
   const a=x+.16*cos(j*2.4),b=z+.16*sin(j*2.4)
   world.tri([a-.06,y-.06,b],[a+.07,y-.06,b+.05],[a+.14*sin(j),y+range(.10,.37),b+.1*cos(j)],pick([0x629d21,0xbada31,0x97cb14,0x41982b]))
  }
  if(r<.14){
   const c=pick([0xff5923,0xffca15,0xffffff,0xf63a46])
   for(let j=0;j<3;j++)world.rock(x+.21*sin(j*4),y+range(.24,.4),z+.21*cos(j*4),.107,.082,.118,c)
  }
 }
 for(const [x,z,s] of [[-3,1.9,1.37],[-4.3,-1.67,1.42],[-2.06,1.35,.92],[3.23,-4.2,.84],[-5.2,-3.5,1.3]])plant(world,x,height(x,z),z,s)
}
