function settlement(){
 const sites={bench:[-1,-10],garden:[-8,-3],rack:[1.34,-9],kiln:[-10,-6],cabin:[-10,-12],beacon:[2,-17]}
 for(const [key,[x,z]] of Object.entries(sites)){
  const m=new Model()
  if(key==='garden'){
   m.box(0,.1,0,2,.18,2,0x613622)
   for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)plant(m,i*.6,.2,j*.6,.58)
  }
  if(key==='bench'||key==='rack'){
   for(const i of [-1,1])for(const j of [-1,1])m.box(i*.75,.44,j*.32,.13,1,.14,bark)
   m.box(0,.95,0,2,.16,1,0xc07936)
   if(key==='bench')log(m,0,1.04,0,.15,1,.12)
   else for(let i=-2;i<=2;i++)m.gem(i*.33,1.1,0,.14,.093,.36,0x498298)
  }
  if(key==='kiln'){
   m.gem(0,.56,0,1,.91,1,0x9a5231)
   m.box(0,1.47,0,.58,1,.57,bark)
   m.gem(0,.45,.82,.39,.37,.16,0xff9327)
  }
  if(key==='cabin'){
   m.box(0,1.3,0,4,3,3,bark)
   m.box(0,.93,1.51,1,2,.13,dark)
   for(const i of [-1,1]){
    m.tilted(i*1.14,3.18,0,2.85,.23,4,0x236861,[0,0,-i*.45])
    m.box(i*1.23,1.57,1.52,.75,.72,.12,0xffdb7a)
   }
  }
  if(key==='beacon'){
   for(let i=0;i<7;i++)m.pole([0,i,0],[0,i+1,0],1.35-i*.1,1.25-i*.1,i%2?red:0xffedd1,12)
   m.gem(0,7.5,0,.86,.92,.86,0xffd94a)
   m.pole([0,8,0],[0,9,0],1.13,.06,red,10)
  }
  const mesh=mount(m,x,height(x,z),z)
  buildings[key]=mesh
  if(sources[key])nodes.push({id:key,kind:key,x,z,mesh})
 }
}
const seaShader=sea(),skyDome=sky()
ground()
camp()
populate()
details()
bluff(-6,-46,8,11)
bluff(43,-57,7,7)
bluff(49,-61,5,10)
bluff(-56,15,8,11)
bluff(9,52,9,9)
sailingBoat(14,-23,1.27)
settlement()
mount(world,0,0,0)
world.points.length=world.colors.length=0
const hero=explorer()
const shadeCanvas=document.createElement('canvas')
shadeCanvas.width=shadeCanvas.height=64
const ctx=shadeCanvas.getContext('2d')
const gradient=ctx.createRadialGradient(32,32,0,32,32,32)
gradient.addColorStop(0,'rgba(63,30,8,.49)')
gradient.addColorStop(1,'rgba(63,30,8,0)')
ctx.fillStyle=gradient
ctx.fillRect(0,0,64,64)
const shadow=new T.Mesh(new T.PlaneGeometry(1.26,.82).rotateX(-Math.PI/2),
 new T.MeshBasicMaterial({map:new T.CanvasTexture(shadeCanvas),transparent:true,depthWrite:false}))
scene.add(shadow)
function heldTools(){
 const axe=new Model(),pickaxe=new Model(),rod=new Model()
 for(const m of [axe,pickaxe])m.pole([0,-.55,.19],[0,-.36,-.82],.043,.048,bark,8)
 axe.tilted(.06,-.39,-.73,.29,.09,.29,0x698292,[.18,0,0])
 axe.box(.23,-.39,-.73,.09,.09,.34,0xc8deec)
 pickaxe.box(0,-.39,-.75,.84,.115,.142,0x526470)
 rod.pole([0,-.56,.17],[0,.62,-2],.037,.013,bark,7)
 rod.pole([0,.62,-2],[0,-.59,-2.07],.007,.007,0xffffff,4)
 rod.gem(0,-.59,-2.07,.066,.09,.066,red)
 return [axe,pickaxe,rod].map(m=>{
  const mesh=m.mesh()
  hero.arms[1].add(mesh)
  return mesh
 })
}
const held=heldTools()
function parrot(){
 const m=new Model()
 m.gem(0,0,0,.164,.165,.26,0xe53022)
 m.gem(0,.11,-.188,.152,.154,.16,0xff4934)
 m.gem(0,.08,-.316,.083,.098,.118,0xffb832)
 m.tilted(0,-.02,.311,.13,.06,.42,0x165ba2,[.24,0,0])
 const wings=[]
 for(const side of [-1,1]){
  m.gem(.124*side,.14,-.235,.042,.06,.063,0xfff7de)
  m.gem(.153*side,.141,-.25,.023,.032,.035,0x161f33)
  const wing=new Model()
  wing.gem(.192*side,0,0,.175,.051,.152,0xffc135)
  wing.tilted(.382*side,0,.07,.286,.048,.17,0x177ab5,[0,-.44*side,0])
  wings.push(wing.mesh())
 }
 const bird=mount(m,0,0,0)
 bird.add(...wings)
 return {bird,wings}
}
const pip=parrot()
function fly(s,t,dt,now){
 const {bird,wings}=pip
 bird.visible=!!s.made.garden
 if(!bird.visible)return
 const goal=scout(s,nodes,now)
 const angle=goal?Math.atan2(goal.x-s.x,goal.z-s.z):s.yaw+1.63
 const radius=goal?min(2.45,Math.hypot(goal.x-s.x,goal.z-s.z)):1.05
 const x=s.x+radius*sin(angle),z=s.z+radius*cos(angle)
 const y=max(height(s.x,s.z),height(x,z))+(goal?1.54:1.88)+sin(5*t)*.1
 bird.position.lerp(new V(x,y,z),min(1,dt*9))
 bird.rotation.y=angle+Math.PI
 wings[0].rotation.z=.68*sin(21*t)
 wings[1].rotation.z=-wings[0].rotation.z
}
const flecks=[]
for(let i=0;i<12;i++){
 const fleck=new Model()
 fleck.gem(0,0,0,.054,.081,.054,0xffd444)
 const mesh=mount(fleck,0,0,0)
 mesh.visible=false
 flecks.push(mesh)
}
let action=0
function pickup(n){
 action=1
 heading=Math.atan2(s.x-n.x,s.z-n.z)
 flecks.forEach((f,i)=>f.position.set(n.x+.44*cos(i*2.4),n.mesh.position.y+.25,n.z+.44*sin(i*2.4)))
}
function animatePickup(dt){
 if(action<=0)return
 action=max(0,action-dt*2.1)
 hero.arms[1].rotation.x+=sin(action*Math.PI)*1.46
 flecks.forEach((f,i)=>{
  f.visible=action>0
  f.position.y+=dt*(2+sin(i)+action)
  f.scale.setScalar(action)
 })
}
const fireLight=new T.PointLight(0xff7f2d,5,7)
fireLight.position.set(-1.58,1.44,-4.65)
scene.add(fireLight)
const stars=[]
for(let j=0;j<1500;j++)stars.push(range(-100,100),range(8,94),range(-100,100))
const starGeo=new T.BufferGeometry()
starGeo.setAttribute('position',new T.Float32BufferAttribute(stars,3))
const starField=new T.Points(starGeo,new T.PointsMaterial({size:.26,fog:false,transparent:true,depthWrite:false}))
scene.add(starField)
function resize(){
 camera.aspect=innerWidth/innerHeight
 camera.fov=camera.aspect<1?66:54
 camera.updateProjectionMatrix()
 renderer.setPixelRatio(min(devicePixelRatio,1.6))
 renderer.setSize(innerWidth,innerHeight,false)
}
resize()
addEventListener('resize',resize)
let pitch=.303,distance=6.45,walk=0,heading=0
const lightBlue=new T.Color(0x39b5ff),horizon=new T.Color(0xbff2ff)
function drawScene(s,t,moving,dt){
 const {x,z,yaw}=s,y=height(x,z),cx=sin(yaw),cz=cos(yaw)
 const day=max(0,min(1,.5+1.7*sin((s.time/DAY+2/24)*TAU)))
 const dusk=max(0,1-abs(day-.5)*2)
 skyDome.uniforms.high.value.set(0x233567).lerp(lightBlue,day)
 const low=skyDome.uniforms.low.value.set(0x875e93).lerp(horizon,day).lerp(new T.Color(0xffb876),dusk)
 scene.fog.color.copy(low)
 skyDome.cloud.material.color.set(0x6a6483).lerp(new T.Color(0xffffff),day)
 skyDome.cloud.rotation.y=t*.0016
 starField.material.opacity=(1-day)*.88
 starField.visible=day<1
 fireLight.intensity=(.7+10*(1-day))*(1+.13*sin(t*13))
 seaShader.t.value=t
 seaShader.light.value.setScalar(.26+.74*day)
 sun.intensity=.56+day*1.41
 skyLight.intensity=.94+.62*day
 skyLight.color.set(0x99bfff).lerp(new T.Color(0xfffaff),day)
 sun.position.set(x+22,34,z+13)
 sun.target.position.set(x,0,z)
 sparks.forEach((f,i)=>{f.scale.y=.89+.42*sin(i*34+t*8);f.rotation.z=.31*cos(t*4+i)})
 gulls.forEach((g,i)=>{
  g.position.set(12+sin(t*.088+i*22.1)*22,5+sin(i*8)*2.76+sin(t+i)*.29,-33-i*2)
  g.rotation.z=.25*sin(t+i)
 })
 if(moving)walk+=dt*11
 const swing=moving?sin(walk)*.55:0
 hero.root.position.set(x,y+abs(swing)*.125+.013*sin(t*3),z)
 hero.root.rotation.y+=Math.atan2(sin(heading-hero.root.rotation.y),cos(heading-hero.root.rotation.y))*min(1,dt*13)
 for(let i=0;i<2;i++){
  hero.legs[i].rotation.x=swing*(i?1:-1)
  hero.arms[i].rotation.x=-hero.legs[i].rotation.x
 }
 held.forEach((mesh,i)=>mesh.visible=s.slot===i+1)
 animatePickup(dt)
 shadow.position.set(x,y+.029,z)
 const framing=min(1.86,distance*.31)
 camera.position.set(x+cx*distance,y+framing+distance*Math.tan(pitch-.023),z+cz*distance)
 camera.rotation.set(.049-pitch,yaw,0,'YXZ')
 const now=Date.now()
 fly(s,t,dt,now)
 // Hide foreground resources that would obscure the explorer.
 function obscures(mesh,width){
  const a=mesh.position.x-x,b=mesh.position.z-z,along=a*cx+b*cz
  return along>0&&along<distance+width&&abs(a*cz-b*cx)<width
 }
 for(const n of nodes){
  const blocks=(n.kind==='palm'||n.kind==='rock')&&obscures(n.mesh,1.38)
  n.mesh.visible=!blocks&&offer(s,n,now).wait<=0
 }
 tent.visible=!obscures(tent,2.08)
 for(const [key,mesh] of Object.entries(buildings)){
  const large=key==='cabin'||key==='beacon'
  mesh.visible=!!s.made[key]&&!(large&&obscures(mesh,2.45))
 }
 renderer.render(scene,camera)
}
