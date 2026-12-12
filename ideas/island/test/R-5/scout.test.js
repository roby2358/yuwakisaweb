const {fresh,track,scout}=require('../../core')
const assert=require('node:assert/strict')
require('node:test')('Pip only follows a garden owner to ready resources',()=>{
 const s=fresh()
 const nodes=[{x:1,z:0,kind:'wood',id:'log'},{x:5,z:0,kind:'palm',id:'tree'}]
 assert.equal(track(s,'wood'),'')
 s.made.garden=1
 track(s,'wood')
 s.ready.log=5000
 assert.equal(scout(s,nodes,0),nodes[1])
 assert.equal(scout(s,nodes,5000),nodes[0])
 track(s,'wood')
 assert.equal(scout(s,nodes,5000),null)
})
