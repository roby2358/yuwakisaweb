const {fresh,offer,harvest,GROW,REST}=require('../../core')
const assert=require('node:assert/strict')
const test=require('node:test')
test('regrowth boundary',()=>{
 const s=fresh(), n={id:'a',kind:'wood',x:0,z:0}
 assert.ok(harvest(s,n,0))
 assert.equal(harvest(s,n,REST-1),'')
 assert.ok(harvest(s,n,REST))
})
test('palm requires the axe and stays depleted until renewal',()=>{
 const s=fresh(),palm={id:'0',kind:'palm',x:1,z:0}
 assert.equal(offer(s,palm,0).needsTool,true)
 assert.equal(harvest(s,palm,0),'')
 s.slot=1
 assert.equal(offer(s,palm,0).needsTool,false)
 assert.equal(harvest(s,palm,0),'+3 wood')
 assert.equal(offer(s,palm,REST-1).wait,1)
 assert.equal(offer(s,palm,REST).wait,0)
})
test('returning after a long break caps garden output',()=>{
 const s=fresh()
 s.made.garden=1
 s.ready.garden=0
 assert.ok(harvest(s,{id:'garden',kind:'garden',x:0,z:0},100*GROW))
 assert.equal(s.bag.fiber,10)
})
