const fs=require('node:fs'),assert=require('node:assert/strict')
require('node:test')('criteria match test directories',()=>{
 const automated=[]
 for(const row of fs.readFileSync('CRITERIA.md','utf8').split('\n').filter(r=>/^\|[RUX]-/.test(r))){
   const [,id,,,status]=row.split('|')
   assert.match(status,/^(automated|manual — .+|not yet covered|retired)$/)
   if(status!=='automated') continue
   assert.ok(fs.readdirSync('test/'+id).some(f=>f.endsWith('.test.js')))
   automated.push(id)
 }
 assert.deepEqual(fs.readdirSync('test').filter(f=>/^R-/.test(f)).sort(),automated.sort())
})
