const {fresh,craft,plan,ship,order,harvest,REST}=require('../core')
const state=fresh()
let actions=0
function supply(cost){
 for(const [kind,count] of Object.entries(cost)){
  state.slot={fish:3,crystal:2}[kind]??0
  while(state.bag[kind]<count){
   if(!harvest(state,{kind,id:kind,x:0,z:0},actions++*REST))throw Error(kind)
  }
 }
}
for(const key of ['bench','garden','rack','kiln','beacon']){
 supply(plan(state,key).cost)
 console.log(craft(state,key,actions*REST),actions,'cumulative basic harvests')
}
for(let i=0;i<Number(process.argv[2]);i++){
 supply(order(state))
 console.log(ship(state),actions)
}
