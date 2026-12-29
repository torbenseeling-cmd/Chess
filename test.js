
const test=require('node:test'),assert=require('node:assert/strict'),server=require('./server');
test('Online: two players, turn order, illegal moves, private credentials, sync and clock',async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+server.address().port;
 const call=async(action,body)=>{let r=await fetch(base+'/api/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return [r.status,await r.json()]};
 try{
  let [status,w]=await call('create',{seconds:300});assert.equal(status,200);assert.equal(w.state.ready,false);
  let [j,b]=await call('join',{code:w.code});assert.equal(j,200);assert.equal(b.color,-1);assert.equal(b.state.ready,true);
  assert.equal((await call('join',{code:w.code}))[0],409);
  assert.equal((await call('state',{code:w.code,token:'invalid'}))[0],403);
  let rev=b.state.rev;
  assert.equal((await call('move',{...b,rev,move:[20,52,'','']}))[0],409);
  assert.equal((await call('move',{...w,rev,move:[100,52,'','']}))[0],400);
  let [ok,m]=await call('move',{...w,rev,move:[100,68,'','']});assert.equal(ok,200);assert.equal(m.state.active,1);
  let [,synced]=await call('state',b);assert.deepEqual(synced.state.moves,[[100,68,'','']]);assert.equal(synced.state.rev,m.state.rev);
  assert.equal((await call('move',{...b,rev,move:[20,52,'','']}))[0],409);
  let [ok2,m2]=await call('move',{...b,rev:m.state.rev,move:[20,52,'','']});assert.equal(ok2,200);assert.equal(m2.state.moves.length,2);
  assert.equal((await call('claim',{...w,rev:m2.state.rev}))[0],400);
  assert.equal((await fetch(base+'/')).status,200);assert.equal((await fetch(base+'/online.js')).status,200);
 }finally{await new Promise(resolve=>server.close(resolve))}
});
