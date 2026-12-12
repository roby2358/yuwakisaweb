const saveKey='sunwake-island',keys=new Set(),stick={x:0,y:0}
let target=null,near=null,lastClock='',lastBearing=null,lastBoost=null,toastTimer,audio,sound=true
function load(){
 try{return JSON.parse(localStorage.getItem(saveKey))??fresh()}catch{return fresh()}
}
const s=load()
// Match generated circles once. Permanent scenery has no harvest timer.
const colliders=obstacles.map(([x,z,radius])=>({
 x,z,radius,source:nodes.find(n=>n.x===x&&n.z===z)
}))
heading=s.yaw
function save(){
 try{localStorage.setItem(saveKey,JSON.stringify(s));return true}catch{return false}
}
function chime(){
 if(!sound||!window.AudioContext)return
 if(!audio)audio=new AudioContext()
 const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime
 o.frequency.value=520
 o.frequency.setValueAtTime(780,t+.073)
 g.gain.setValueAtTime(.065,t)
 g.gain.exponentialRampToValueAtTime(.001,t+.29)
 o.connect(g).connect(audio.destination)
 o.start();o.stop(t+.31)
}
function notice(text){
 $('#toast').textContent=text
 $('#toast').style.opacity=1
 clearTimeout(toastTimer)
 toastTimer=setTimeout(()=>$('#toast').style.opacity=0,1600)
}
function result(text){
 if(!text)return
 chime();toolbar();save()
 if(dialog.open)openPage($('h2').textContent)
 else notice(text)
}
function equip(i){
 const message=select(s,i)
 if(!message)return notice('Gather more berries')
 result(message)
}
function interact(){
 if(!near)return
 const now=Date.now(),o=offer(s,near,now)
 if(o.wait>0)return notice(`Ready in ${Math.ceil(o.wait/1000)}s`)
 if(o.needsTool)return equip(o.slot)
 const loot=harvest(s,near,now)
 if(loot)pickup(near)
 result(loot)
 nearby()
}
function nearby(){
 let best=Infinity
 const now=Date.now()
 near=null
 for(const n of nodes){
  const d=Math.hypot(s.x-n.x,s.z-n.z)
  if(d>REACH)continue
  const o=offer(s,n,now)
  if(!o.accessible||o.wait>0&&!o.producer)continue
  const score=d+(o.needsTool ? .8 : 0)+(o.wait>0?4:0)-(o.item===s.track&&o.wait<=0?4:0)
  if(score<best){best=score;near=n}
 }
 const el=$('#interact')
 el.hidden=!near
 if(!near)return
 const o=offer(s,near,now)
 let label=`Gather ${o.item} · ${o.amount}`
 if(o.wait>0)label=`Ready in ${Math.ceil(o.wait/1000)}s`
 else if(o.needsTool)label='Equip '+tools[o.slot]
 if(el.dataset.label!==label){
  el.dataset.label=label
  el.innerHTML=`<kbd>E</kbd>${label}`
 }
}
function clock(){
 const minutes=floor(s.time/DAY*1440)+480,h=floor(minutes/60)%24
 if(minutes!==lastClock){
  lastClock=minutes
  $('#sun').innerHTML=icon(h>=6&&h<18?'sun-high':'moon')
  $('#day').textContent='Day '+(1+floor(minutes/1440))
  $('#hour').textContent=`${String(h).padStart(2,'0')}:${String(minutes%60).padStart(2,'0')}`
 }
 const boost=Math.ceil(s.boost)
 if(boost!==lastBoost){
  lastBoost=boost
  $('#boost').textContent=boost?`Speed · ${boost}s`:''
 }
 const bearing=Math.round(-s.yaw*360/TAU)
 if(lastBearing===bearing)return
 lastBearing=bearing
 const names=['N','NE','E','SE','S','SW','W','NW']
 let labels=''
 for(let i=floor(bearing/9)-9;i<=floor(bearing/9)+10;i++){
  const name=i%5===0?names[(i/5%8+8)%8]:''
  labels+=`<span class="${i%10===0?'main':''}" style="left:${50+(i*9-bearing)*.632}%">${name}</span>`
 }
 $('#scale').innerHTML=labels
}
function page(name){
 if(name!=='Sound')return openPage(name)
 sound=!sound
 $('[data-page=Sound]').innerHTML=icon(sound?'volume':'volume-off')
 chime()
 notice(sound?'Sound on':'Sound off')
}
document.addEventListener('click',e=>{
 const button=e.target.closest('button')
 if(!button)return
 const {plan,slot,page:name}=button.dataset
 if(name)page(name)
 if(plan)result(craft(s,plan,Date.now()))
 if(button.dataset.track){
  dialog.close()
  result(track(s,button.dataset.track))
 }
 if(slot) equip(Number(slot))
 if(button.id==='ship')result(ship(s))
 if(button.id==='home'){
  s.x=s.z=s.yaw=heading=0
  pitch=.303;distance=6.45;target=null
  dialog.close();nearby();save()
 }
})
$('#interact').onclick=interact
const shortcuts={c:'Crafting',b:'Backpack',j:'Island journal',m:'Island map'}
addEventListener('keydown',e=>{
 if(e.repeat||e.ctrlKey||e.metaKey||e.altKey)return
 const k=e.key.toLowerCase()
 if(shortcuts[k]){
  if(dialog.open&&$('h2').textContent===shortcuts[k])dialog.close()
  else page(shortcuts[k])
  return
 }
 if(dialog.open)return
 if(k==='escape'){
  e.preventDefault()
  return openPage('Settings')
 }
 keys.add(k)
 if(k==='e')interact()
 if(k>='1'&&k<='5'&&k.length===1)equip(Number(k)-1)
})
addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()))
addEventListener('blur',()=>{keys.clear();save()})
addEventListener('pagehide',save)
setInterval(save,5000)
const canvas=$('canvas')
let drag=null
canvas.onpointerdown=e=>{
 if(drag||e.button!==0)return
 canvas.setPointerCapture(e.pointerId)
 drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw:s.yaw,pitch}
}
canvas.onpointermove=e=>{
 if(drag?.id!==e.pointerId)return
 s.yaw=drag.yaw-(e.clientX-drag.x)*.006
 pitch=max(.06,min(.85,drag.pitch+(e.clientY-drag.y)*.004))
}
canvas.onpointerup=e=>{
 if(drag?.id!==e.pointerId)return
 if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6){
  const ray=new T.Raycaster()
  ray.setFromCamera({x:2*e.clientX/innerWidth-1,y:1-2*e.clientY/innerHeight},camera)
  const hit=ray.ray.intersectPlane(new T.Plane(new V(0,1,0),-height(s.x,s.z)),new V())
  if(hit)target=hit
 }
 drag=null
}
canvas.onlostpointercapture=e=>{if(drag?.id===e.pointerId)drag=null}
canvas.onwheel=e=>distance=min(11,max(4,distance+e.deltaY*.004))
const joystick=$('#joystick')
function steer(e){
 const r=joystick.getBoundingClientRect()
 const x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2
 const length=max(30,Math.hypot(x,y))
 stick.x=x/length;stick.y=y/length
 $('#joystick b').style.transform=`translate(${stick.x*30}px,${stick.y*30}px)`
}
joystick.onpointerdown=e=>{joystick.setPointerCapture(e.pointerId);steer(e)}
joystick.onpointermove=e=>{if(joystick.hasPointerCapture(e.pointerId))steer(e)}
joystick.onlostpointercapture=()=>{
 stick.x=stick.y=0
 $('#joystick b').style.transform=''
}
function pressed(a,b){return Number(keys.has(a)||keys.has(b))}
function move(dt){
 const u=stick.x+pressed('d','arrowright')-pressed('a','arrowleft')
 const v=stick.y+pressed('s','arrowdown')-pressed('w','arrowup')
 if(u||v)target=null
 let dx=u*cos(s.yaw)+v*sin(s.yaw),dz=v*cos(s.yaw)-u*sin(s.yaw)
 if(target){dx=target.x-s.x;dz=target.z-s.z}
 const length=Math.hypot(dx,dz)
 if(length<.1){target=null;return false}
 heading=Math.atan2(-dx,-dz)
 const speed=(keys.has('shift')?6.5:4)*(s.boost>0?1.5:1)*(s.made.cabin?1.2:1)
 const scale=min(speed*dt,length)/length
 let x=s.x+dx*scale,z=s.z+dz*scale
 if(inland(x,z)<-.28){target=null;return false}
 const now=Date.now()
 for(const {x:a,z:b,radius:r,source} of colliders){
  const d=Math.hypot(x-a,z-b)
  if(d>=r)continue
  if(source&&offer(s,source,now).wait>0)continue
  if(d===0){
   x=a-dx*r/length;z=b-dz*r/length
  }else{
   x=a+(x-a)*r/d;z=b+(z-b)*r/d
  }
  target=null
 }
 s.x=x;s.z=z
 return true
}
setupHUD()
let last=performance.now()
function loop(now){
 const dt=min(.08,(now-last)/1000)
 last=now
 if(!dialog.open){
  s.time+=dt
  s.boost=max(0,s.boost-dt)
  const moving=move(dt)
  clock();nearby()
  drawScene(s,now/1000,moving,dt)
 }
 requestAnimationFrame(loop)
}
requestAnimationFrame(loop)
