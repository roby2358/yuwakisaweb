const {fresh,craft,plan}=require('../../core')
const assert=require('node:assert/strict')
require('node:test')('construction is atomic',()=>{
 const s=fresh(), first=plan(s,'bench').cost
 s.bag.wood=first.wood
 assert.equal(craft(s,'bench',0),'')
 assert.equal(s.bag.wood,first.wood)
 Object.assign(s.bag,first)
 assert.ok(craft(s,'bench',0))
 assert.equal(s.bag.wood,0)
 assert.ok(plan(s,'axe').cost.wood>0)
 Object.assign(s.bag,plan(s,'axe').cost)
 const before=s.bag.wood
 assert.ok(craft(s,'axe',0))
 assert.ok(plan(s,'axe').cost.wood>before)
})
