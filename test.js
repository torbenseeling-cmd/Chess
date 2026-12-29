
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
  assert.equal((await fetch(base+'/sounds.js')).status,200);
  for(const [name,size] of [['deep-wind',4144],['victory',6913]]){
   const audio=await fetch(base+'/sounds/'+name+'.mp3');
   assert.equal(audio.status,200);assert.equal(audio.headers.get('content-type'),'audio/mpeg');
   assert.equal((await audio.arrayBuffer()).byteLength,size);
  }
 }finally{await new Promise(resolve=>server.close(resolve))}
});

test('Sound effects: gesture unlock, one wind per move, delayed victory, and stop',async()=>{
 const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
 const calls=[],events={},stops=[];
 class AudioMock{
  constructor(){this.state='suspended';this.currentTime=12;this.destination={}}
  async resume(){this.state='running'}
  async decodeAudioData(bytes){return {name:bytes.name}}
  createBufferSource(){return {connect(){},disconnect(){},start(t,offset){calls.push([this.buffer.name,t,offset])},stop(){stops.push(this.buffer.name);this.onended?.()}}}
 }
 const window={AudioContext:AudioMock};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'sounds.js'),'utf8'),{window,document:{addEventListener:(type,fn)=>events[type]=fn},fetch:async url=>({ok:true,arrayBuffer:async()=>({name:url})})});
 await window.chessSounds.move();assert.equal(calls.length,0);
 events.click();await window.chessSounds.move();
 assert.deepEqual(calls,[['/sounds/deep-wind.mp3',12,0]]);
 await window.chessSounds.move(true);
 assert.deepEqual(calls.slice(1),[['/sounds/deep-wind.mp3',12,0],['/sounds/victory.mp3',12.6,0.32]]);
 window.chessSounds.stop();assert.equal(stops.length,3);
 const pending=window.chessSounds.move(true);window.chessSounds.stop();await pending;
 assert.equal(calls.length,3);
 await window.chessSounds.victory();
 assert.deepEqual(calls.slice(3),[['/sounds/victory.mp3',12,0.32]]);
 const pendingVictory=window.chessSounds.victory();window.chessSounds.stop();await pendingVictory;
 assert.equal(calls.length,4);
 await window.chessSounds.move('defeat');
 await window.chessSounds.defeat();
 assert.deepEqual(calls.slice(4),[['/sounds/deep-wind.mp3',12,0],['/sounds/defeat.mp3',12.6,0],['/sounds/defeat.mp3',12,0]]);
});
