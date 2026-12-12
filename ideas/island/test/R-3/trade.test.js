const {fresh,ship,order}=require('../../core')
const assert=require('node:assert/strict')
require('node:test')('trade needs a beacon and cargo',()=>{
 const s=fresh()
 Object.assign(s.bag,order(s))
 assert.equal(ship(s),'')
 s.made.beacon=1
 assert.ok(ship(s))
 assert.equal(ship(s),'')
 assert.equal(s.voyages,1)
})
