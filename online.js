
let onlineRoom=null,onlineReady=false,onlineBusy=false,onlineError='',onlineEpoch=0,onlinePoll=null,onlineRev=-1,onlineClockStamp=0,onlineClockBase=[0,0],onlineActive=-1,onlineInvite=new URLSearchParams(location.search).get('room')||'';
function onlinePanel(){
 if(onlineRoom)return '<div class="settings"><b>Online-Partie</b><div class="small" style="margin-top:8px">Raumcode</div><div id="inviteCode" style="font-size:24px;letter-spacing:2px;font-weight:bold;user-select:all;overflow-wrap:anywhere">'+onlineRoom.code+'</div><div class="small">Du spielst '+(onlineRoom.color===1?'Weiß':'Schwarz')+'</div><label>Einladungslink<input id="inviteLink" readonly style="width:65%;min-width:0;padding:7px"></label><div class="actions" style="margin-top:8px"><button id="copyCode">Code kopieren</button><button id="copyInvite">Link kopieren</button><button id="shareInvite">Teilen</button><button id="leaveOnline">Verlassen</button></div><div id="onlineMessage" class="small" role="status"></div></div>';
 return '<div class="settings"><b>Online spielen</b><label>Spielzeit<select id="onlineTime"><option value="0">Unbegrenzt</option><option value="300">5 Minuten</option><option value="600">10 Minuten</option><option value="900">15 Minuten</option></select></label><div class="actions"><button id="createOnline">Partie erstellen</button></div><label>Raumcode <input id="roomCode" maxlength="12" autocomplete="off" placeholder="Raumcode" style="width:125px;padding:8px"></label><div class="actions"><button id="joinOnline">Partie beitreten</button></div><div id="onlineMessage" class="small" role="status"></div></div>';
}
function onlineStatus(st){return !onlineRoom?'Erstelle eine Partie oder tritt bei.':!onlineReady?'Warte auf Mitspieler …':st.text}
function onlineMessage(message){onlineError=message;let el=root.querySelector('#onlineMessage');if(el)el.textContent=message}
function bindOnline(){
 onlineMessage(onlineError);
 if(onlineRoom){
  const u=new URL(location.href);u.search='';u.hash='';u.searchParams.set('room',onlineRoom.code);
  const link=root.querySelector('#inviteLink');link.value=u.href;link.onclick=()=>link.select();
  async function copy(value,message){try{if(!navigator.clipboard?.writeText)throw Error('Clipboard unavailable');await navigator.clipboard.writeText(value);onlineMessage(message)}catch{try{let el=document.createElement('textarea');el.value=value;el.style.position='fixed';el.style.opacity='0';document.body.appendChild(el);el.select();let ok=false;try{ok=document.execCommand('copy')}finally{el.remove()}if(ok){onlineMessage(message);return}}catch{}prompt('Zum Kopieren markieren:',value)}}
  root.querySelector('#copyCode').onclick=()=>copy(onlineRoom.code,'Raumcode kopiert.');
  root.querySelector('#copyInvite').onclick=()=>copy(u.href,'Einladungslink kopiert.');
  root.querySelector('#shareInvite').onclick=async()=>{if(navigator.share){try{await navigator.share({title:'Minimal Chess',text:'Spiele eine Partie Schach mit mir! Raumcode: '+onlineRoom.code,url:u.href});return}catch(e){if(e.name==='AbortError')return}}await copy(u.href,'Einladungslink kopiert – jetzt teilen.')};
  root.querySelector('#leaveOnline').onclick=()=>{if(confirm('Online-Partie verlassen?'))leaveOnline(true)};
 }else{
  let input=root.querySelector('#roomCode'),time=root.querySelector('#onlineTime');input.value=onlineInvite;input.oninput=()=>{onlineInvite=input.value};time.value=seconds;
  time.onchange=()=>{seconds=+time.value};root.querySelector('#createOnline').onclick=()=>enterOnline('create',{seconds:+time.value});root.querySelector('#joinOnline').onclick=()=>enterOnline('join',{code:input.value.trim().toUpperCase()});
  root.querySelector('#createOnline').disabled=onlineBusy;root.querySelector('#joinOnline').disabled=onlineBusy;
 }
}
async function requestOnline(action,data){
 const controller=typeof AbortController==='function'?new AbortController():null;
 const timeout=controller?setTimeout(()=>controller.abort(),action==='create'||action==='join'?90000:20000):null;
 try{
  const response=await fetch('/api/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),cache:'no-store',...(controller?{signal:controller.signal}:{})});
  let result;try{result=await response.json()}catch{let e=new Error('Server antwortet nicht korrekt. Bitte Seite neu laden und erneut versuchen.');e.status=response.status;throw e}
  if(!response.ok){let e=new Error(result.error||'Serverfehler');e.status=response.status;throw e}return result;
 }catch(e){if(e.name==='AbortError')throw Error('Server braucht zu lange. Bitte erneut versuchen.');if(e instanceof TypeError)throw Error('Keine Verbindung zum Spielserver. Bitte Internetverbindung prüfen.');throw e}
 finally{if(timeout!==null)clearTimeout(timeout)}
}
function saveOnline(){try{sessionStorage.setItem('minimal-chess-room',JSON.stringify(onlineRoom))}catch{}}
function leaveOnline(resetBoard){
 onlineEpoch++;clearTimeout(onlinePoll);onlineRoom=null;onlineReady=false;onlineBusy=false;onlineError='';onlineRev=-1;onlineActive=-1;onlineInvite='';try{sessionStorage.removeItem('minimal-chess-room')}catch{}
 if(resetBoard){let u=new URL(location.href);u.searchParams.delete('room');history.replaceState(null,'',u);reset()}
}
async function enterOnline(action,data){
 if(onlineBusy)return;onlineBusy=true;const epoch=onlineEpoch;render();onlineMessage('Verbinde mit Spielserver … Beim ersten Start kann dies länger dauern.');
 try{const r=await requestOnline(action,data);if(epoch!==onlineEpoch)return;if(!/^[A-F0-9]{10}$/.test(r.code)||typeof r.token!=='string'||![1,-1].includes(r.color)||!r.state)throw Error('Ungültige Serverantwort.');onlineRoom={code:r.code,token:r.token,color:r.color};saveOnline();onlineBusy=false;onlineError='';applyOnline(r.state);pollOnline()}
 catch(e){if(epoch!==onlineEpoch)return;onlineBusy=false;render();onlineMessage(e.message||'Verbindung fehlgeschlagen.')}
}
function applyOnline(state){
 if(!onlineRoom||state.rev<onlineRev)return;
 let changed=state.rev!==onlineRev,oldCount=moves.length,wasSynced=onlineRev>=0,previousClaim=claimed;onlineRev=state.rev;onlineReady=state.ready;seconds=state.seconds;onlineClockBase=state.clocks;onlineClockStamp=performance.now();onlineActive=state.active;clocks=state.clocks.map(x=>Math.ceil(x/1000));
 if(changed){
  h=[start()];moves=[];for(const m of state.moves){let s=g();moves.push({m,label:moveLabel(s,m)});h.push(apply(s,m))}
  last=moves.at(-1)?.m||null;claimed=state.claimed||'';selected=-1;pending=null;report='';render(oldCount+1===moves.length&&!!last);
  if(wasSynced&&moves.length>oldCount)window.chessSounds?.move(check(g())&&!legal(g()).length?(onlineRoom.color===-g().t?'victory':'defeat'):false);
  if(wasSynced&&!previousClaim&&claimed.startsWith('Zeit abgelaufen · ')){if(claimed==='Zeit abgelaufen · '+(onlineRoom.color===1?'Weiß':'Schwarz')+' gewinnt')window.chessSounds?.victory();else window.chessSounds?.defeat();}
 }else updateOnlineClocks();
}
function updateOnlineClocks(){
 if(mode!=='online'||!onlineRoom)return;
 clocks=onlineClockBase.map((x,i)=>Math.ceil(Math.max(0,x-(i===onlineActive?performance.now()-onlineClockStamp:0))/1000));
 clocks.forEach((v,i)=>{let el=root.querySelector('#clock'+i);if(el)el.textContent=fmt(v)});
}
setInterval(updateOnlineClocks,200);
async function pollOnline(){
 if(!onlineRoom||mode!=='online')return;let epoch=onlineEpoch;
 try{let r=await requestOnline('state',onlineRoom);if(epoch!==onlineEpoch)return;applyOnline(r.state);if(!onlineBusy&&onlineError.startsWith('Verbindung unterbrochen'))onlineMessage('')}
 catch(e){if(epoch!==onlineEpoch)return;if(e.status===404||e.status===403){leaveOnline(true);onlineMessage('Partie nicht mehr verfügbar. Erstelle eine neue Partie.');return}onlineMessage('Verbindung unterbrochen – erneuter Versuch …')}
 if(epoch===onlineEpoch)onlinePoll=setTimeout(pollOnline,900);
}
async function sendOnline(action,data){
 if(!onlineRoom||!onlineReady||onlineBusy||status().done)return;onlineBusy=true;let epoch=onlineEpoch;
 try{let r=await requestOnline(action,{...onlineRoom,...data,rev:onlineRev});if(epoch!==onlineEpoch)return;applyOnline(r.state);onlineMessage('')}
 catch(e){if(epoch!==onlineEpoch)return;pending=null;render();onlineMessage(e.message||'Zug konnte nicht gesendet werden.')}
 finally{if(epoch===onlineEpoch)onlineBusy=false}
}
function submitOnline(m){if(g().t===onlineRoom?.color)sendOnline('move',{move:m})}
try{let saved=JSON.parse(sessionStorage.getItem('minimal-chess-room')||'null');if(saved&&/^[A-F0-9]{10}$/.test(saved.code)&&(!onlineInvite||onlineInvite===saved.code)){onlineRoom=saved;mode='online';render();pollOnline()}else if(onlineInvite){mode='online';render()}}catch{if(onlineInvite){mode='online';render()}}
