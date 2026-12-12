const REACH=3, GROW=60000, REST=90000, BOOST=45, DAY=1200
const items=['wood','stone','fiber','shell','fish','berry','crystal']
const tools=['Hand','Axe','Pickaxe','Fishing rod','Berries']
const recipes={
 bench:['Workbench',{wood:5,stone:3},null,'Unlock tool upgrades and camp projects.',1],
 axe:['Axe',{wood:4,stone:4,fiber:2},'bench','More wood from each palm.',6],
 pick:['Pickaxe',{wood:3,stone:5,fiber:2},'bench','More stone and crystals from mining.',6],
 rod:['Fishing rod',{wood:3,fiber:4,shell:2},'bench','Catch more fish per shoal.',6],
 garden:['Garden',{wood:8,stone:5,fiber:5},'bench','Grows fiber every minute. Attracts Pip, a parrot who finds supplies.',5],
 rack:['Fish rack',{wood:10,fish:3,fiber:6},'bench','Stores fresh fish every minute, even away.',5],
 kiln:['Glass kiln',{stone:16,wood:10,shell:6},'bench','Produces crystals every minute, even away.',5],
 cabin:['Cabin',{stone:20,wood:32,fiber:15},'bench','Rest at home. Walk faster across the island.',1],
 beacon:['Beacon',{crystal:12,wood:24,stone:24,shell:8},'kiln','Call merchant sails and unlock voyages.',1]
}
// item, required tool, base yield, scaling upgrade
const sources={
 wood:['wood',0,2,null],stone:['stone',0,2,null],fiber:['fiber',0,2,null],
 berry:['berry',0,2,null],shell:['shell',0,2,null],
 palm:['wood',1,3,'axe'],rock:['stone',2,3,'pick'],crystal:['crystal',2,2,'pick'],fish:['fish',3,2,'rod'],
 garden:['fiber',0,1,'garden'],rack:['fish',0,1,'rack'],kiln:['crystal',0,1,'kiln']
}
function fresh(){
 return {x:0,z:0,yaw:0,time:0,bag:{wood:0,stone:0,fiber:0,shell:0,fish:0,berry:3,crystal:0},
 made:{bench:0,axe:1,pick:1,rod:1,garden:0,rack:0,kiln:0,cabin:0,beacon:0},
 ready:{},voyages:0,boost:0,step:0,slot:0,track:null}
}
function offer(s,n,now){
 const [item,slot,base,key]=sources[n.kind]
 const timer=s.ready[n.id]??0
 const producer=n.kind===key
 const level=s.made[key]
 const amount=producer?Math.min(10,Math.floor((now-timer)/GROW))*level:
 base+(key?level-1:0)+Math.floor(s.voyages/3)
 const wait=producer?timer+GROW-now:timer-now
 const needsTool=slot!==0&&s.slot!==slot
 return {item,slot,amount,wait,producer,needsTool,accessible:!producer||level>0}
}
function harvest(s,n,now){
 const o=offer(s,n,now)
 if(Math.hypot(n.x-s.x,n.z-s.z)>REACH||!o.accessible||o.wait>0||o.needsTool)return ''
 s.bag[o.item]+=o.amount
 s.ready[n.id]=now+(o.producer?0:REST)
 return `+${o.amount} ${o.item}`
}
const scale=(cost,factor)=>Object.fromEntries(Object.entries(cost).map(([k,v])=>[k,v*factor]))
const funded=(s,cost)=>Object.entries(cost).every(([k,v])=>s.bag[k]>=v)
function pay(s,cost){
 for(const [k,v] of Object.entries(cost))s.bag[k]-=v
}
function plan(s,key){
 const [name,base,needs,text,max]=recipes[key],level=s.made[key]
 const cost=scale(base,level+1)
 const lock=level>=max?'Complete':needs&&!s.made[needs]?`Needs ${recipes[needs][0]}`:''
 return {name,cost,text,level,lock,ok:!lock&&funded(s,cost)}
}
function craft(s,key,now){
 const p=plan(s,key)
 if(!p.ok)return ''
 pay(s,p.cost)
 s.made[key]++
 if(!p.level)s.ready[key]=now
 return `${p.name} ${p.level?'upgraded':'built'}`
}
function order(s){
 const cargo=[{wood:12,fish:6,shell:4},{stone:15,crystal:6,fiber:10},{berry:6,shell:6,wood:15,fish:10}]
 return scale(cargo[s.voyages%3],1+Math.floor(s.voyages/3))
}
function ship(s){
 const cost=order(s)
 if(!s.made.beacon||!funded(s,cost))return ''
 pay(s,cost)
 s.voyages++
 return `Voyage ${s.voyages} complete!`
}
function select(s,slot){
 if(!Number.isInteger(slot)||slot<0||slot>=tools.length)return ''
 if(slot!==4){s.slot=slot;return tools[slot]}
 if(!s.bag.berry)return ''
 s.bag.berry--
 s.boost+=BOOST
 return `Speed +${BOOST}s`
}
function track(s,item){
 if(!s.made.garden||!items.includes(item))return ''
 s.track=s.track===item?null:item
 return s.track?`Follow Pip to find ${item}`:'Pip has stopped scouting'
}
function scout(s,nodes,now){
 if(!s.track||!s.made.garden)return null
 let best=Infinity,found=null
 for(const n of nodes){
  if(sources[n.kind][0]!==s.track)continue
  const o=offer(s,n,now)
  if(!o.accessible||o.wait>0)continue
  const d=Math.hypot(n.x-s.x,n.z-s.z)
  if(d<best){best=d;found=n}
 }
 return found
}
if(typeof module!=='undefined')module.exports={fresh,offer,harvest,craft,plan,ship,order,track,scout,REST,GROW}
