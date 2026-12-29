
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {start,legal,apply,check,poskey,insufficient}=require('./rules');
const rooms=new Map(),TTL=6*60*60*1000;
const token=()=>crypto.randomBytes(24).toString('hex');
function fail(status,message){throw Object.assign(new Error(message),{status})}
function outcome(r){let s=r.history.at(-1),l=legal(s),reps=r.history.filter(x=>poskey(x)===poskey(s)).length;
 if(!l.length)return check(s)?'Schachmatt · '+(s.t===1?'Schwarz':'Weiß')+' gewinnt':'Remis · Patt';
 if(insufficient(s)||s.half>=150||reps>=5)return 'Remis';
 return '';
}
function tick(r,now=Date.now()){
 if(!r.started||!r.seconds||r.claimed||!r.black)return;
 let i=r.history.at(-1).t===1?0:1;r.clocks[i]=Math.max(0,r.clocks[i]-Math.max(0,now-r.stamp));r.stamp=now;
 if(!r.clocks[i]){r.claimed='Zeit abgelaufen · '+(i===0?'Schwarz':'Weiß')+' gewinnt';r.rev++}
}
function snapshot(r){tick(r);return {rev:r.rev,ready:!!r.black,seconds:r.seconds,clocks:[...r.clocks],moves:r.moves,claimed:r.claimed,active:r.started&&r.seconds&&!r.claimed&&r.black?(r.history.at(-1).t===1?0:1):-1}}
function handle(action,d){
 if(action==='create'){
  if(![0,300,600,900].includes(d.seconds))fail(400,'Ungültige Spielzeit.');
  if(rooms.size>=1000)fail(503,'Zu viele Partien. Bitte später versuchen.');
  let code;do{code=crypto.randomBytes(5).toString('hex').toUpperCase()}while(rooms.has(code));
  let r={code,white:token(),black:null,seconds:d.seconds,clocks:[d.seconds*1000,d.seconds*1000],history:[start()],moves:[],rev:0,stamp:Date.now(),touched:Date.now(),started:false,claimed:''};rooms.set(code,r);
  return {code,token:r.white,color:1,state:snapshot(r)};
 }
 const code=typeof d.code==='string'?d.code.toUpperCase():'';let r=rooms.get(code);if(!r)fail(404,'Raum nicht gefunden oder abgelaufen.');
 if(action==='join'){
  if(r.black)fail(409,'Dieser Raum ist bereits voll.');
  r.black=token();r.rev++;r.touched=Date.now();return {code,token:r.black,color:-1,state:snapshot(r)};
 }
 let color=d.token===r.white?1:r.black&&d.token===r.black?-1:0;if(!color)fail(403,'Kein Zugriff auf diese Partie.');
 r.touched=Date.now();tick(r);
 if(action==='state')return {state:snapshot(r)};
 if(!r.black)fail(409,'Warte auf Mitspieler.');
 if(r.claimed)fail(409,'Partie beendet.');
 if(d.rev!==r.rev)fail(409,'Spielstand geändert. Bitte erneut versuchen.');
 let s=r.history.at(-1);if(s.t!==color)fail(409,'Du bist nicht am Zug.');
 if(action==='claim'){
  let reps=r.history.filter(x=>poskey(x)===poskey(s)).length;if(s.half<100&&reps<3)fail(400,'Remis kann noch nicht beansprucht werden.');
  r.claimed='Remis beansprucht';r.rev++;return {state:snapshot(r)};
 }
 if(action!=='move')fail(404,'Unbekannte Aktion.');
 if(!Array.isArray(d.move)||d.move.length!==4)fail(400,'Ungültiger Zug.');
 let m=legal(s).find(x=>x.every((v,i)=>v===d.move[i]));if(!m)fail(400,'Illegaler Zug.');
 r.moves.push(m);r.history.push(apply(s,m));r.started=true;r.stamp=Date.now();r.claimed=outcome(r);r.rev++;return {state:snapshot(r)};
}
const cleanup=setInterval(()=>{let now=Date.now();for(const [code,r] of rooms)if(now-r.touched>TTL)rooms.delete(code)},60000);cleanup.unref();
const assets={'/':['index.html','text/html; charset=utf-8'],'/index.html':['index.html','text/html; charset=utf-8'],'/online.js':['online.js','text/javascript; charset=utf-8'],'/sounds.js':['sounds.js','text/javascript; charset=utf-8'],'/sounds/deep-wind.mp3':['sounds/deep-wind.mp3','audio/mpeg'],'/sounds/victory.mp3':['sounds/victory.mp3','audio/mpeg'],'/sounds/defeat.mp3':['sounds/defeat.mp3','audio/mpeg']};
function json(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data))}
const server=http.createServer(async(req,res)=>{
 try{
  let url=new URL(req.url,'http://localhost'),route=url.pathname;
  if(req.method==='GET'&&route==='/health')return json(res,200,{ok:true});
  if(req.method==='GET'&&Object.hasOwn(assets,route)){let [file,type]=assets[route];res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});return res.end(fs.readFileSync(path.join(__dirname,file)))}
  if(req.method!=='POST'||!/^\/api\/(create|join|state|move|claim)$/.test(route))return json(res,404,{error:'Nicht gefunden.'});
  if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return json(res,415,{error:'JSON erforderlich.'});
  let chunks=[],size=0;for await(const chunk of req){size+=chunk.length;if(size>4096){json(res,413,{error:'Anfrage zu groß.'});return}chunks.push(chunk)}
  let data;try{data=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{fail(400,'Ungültiges JSON.')}
  if(!data||typeof data!=='object'||Array.isArray(data))fail(400,'Ungültige Anfrage.');
  return json(res,200,handle(route.slice(5),data));
 }catch(e){if(!res.headersSent)json(res,e.status||500,{error:e.status?e.message:'Serverfehler.'});else res.end()}
});
if(require.main===module)server.listen(Number(process.env.PORT)||10000,'0.0.0.0');
module.exports=server;
