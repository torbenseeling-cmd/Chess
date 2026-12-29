
let onlineRoom=null,onlineReady=false,onlineBusy=false,onlineError='',onlineEpoch=0,onlinePoll=null,onlineRev=-1,onlineClockStamp=0,onlineClockBase=[0,0],onlineActive=-1,onlineInvite=new URLSearchParams(location.search).get('room')||'';
function onlinePanel(){
 if(onlineRoom)return '<div class="settings"><b>Online · Raum '+onlineRoom.code+'</b><div class="small">Du spielst '+(onlineRoom.color===1?'Weiß':'Schwarz')+'</div><div class="actions" style="margin-top:8px"><button id="copyInvite">Einladungslink kopieren</button><button id="leaveOnline">Verlassen</button></div><div id="onlineMessage" class="small" role="status"></div></div>';
 return '<div class="settings"><b>Online spielen</b><label>Spielzeit<select id="onlineTime"><option value="0">Unbegrenzt</option><option value="300">5 Minuten</option><option value="600">10 Minuten</option><option value="900">15 Minuten</option></select></label><div class="actions"><button id="createOnline">Partie erstellen</button></div><label>Raumcode <input id="roomCode" maxlength="12" autocomplete="off" placeholder="Raumcode" style="width:125px;padding:8px"></label><div class="actions"><button id="joinOnline">Partie beitreten</button></div><div id="onlineMessage" class="small" role="status"></div></div>';
}
function onlineStatus(st){return !onlineRoom?'Erstelle eine Partie oder tritt bei.':!onlineReady?'Warte auf Mitspieler …':st.text}
function onlineMessage(message){onlineError=message;let el=root.querySelector('#onlineMessage');if(el)el.textContent=message}
function bindOnline(){
 onlineMessage(onlineError);
 if(onlineRoom){
  root.querySelector('#copyInvite').onclick=async()=>{let u=new URL(location.href);u.search='';u.searchParams.set('room',onlineRoom.code);try{await navigator.clipboard.writeText(u.href);onlineMessage('Einladungslink kopiert.')}catch{prompt('Einladungslink kopieren:',u.href)}};
  root.querySelector('#leaveOnline').onclick=()=>{if(confirm('Online-Partie verlassen?'))leaveOnline(true)};
 }else{
  let input=root.querySelector('#roomCode'),time=root.querySelector('#onlineTime');input.value=onlineInvite;input.oninput=()=>{onlineInvite=input.value};time.value=seconds;
  time.onchange=()=>{seconds=+time.value};root.querySelector('#createOnline').onclick=()=>enterOnline('create',{seconds:+time.value});root.querySelector('#joinOnline').onclick=()=>enterOnline('join',{code:input.value.trim().toUpperCase()});
  root.querySelector('#createOnline').disabled=onlineBusy;root.querySelector('#joinOnline').disabled=onlineBusy;
 }
}
async function requestOnline(action,data){
 const response=await fetch('/api/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),cache:'no-store',signal:AbortSignal.timeout(12000)});
 const result=await response.json();if(!response.ok){let e=new Error(result.error||'Serverfehler');e.status=response.status;throw e}return result;
}
function saveOnline(){try{sessionStorage.setItem('minimal-chess-room',JSON.stringify(onlineRoom))}catch{}}
function leaveOnline(resetBoard){
 onlineEpoch++;clearTimeout(onlinePoll);onlineRoom=null;onlineReady=false;onlineBusy=false;onlineError='';onlineRev=-1;onlineActive=-1;onlineInvite='';try{sessionStorage.removeItem('minimal-chess-room')}catch{}
 if(resetBoard){let u=new URL(location.href);u.searchParams.delete('room');history.replaceState(null,'',u);reset()}
}
async function enterOnline(action,data){
 if(onlineBusy)return;onlineBusy=true;const epoch=onlineEpoch;render();onlineMessage('Verbinde …');
 try{const r=await requestOnline(action,data);if(epoch!==onlineEpoch)return;onlineRoom={code:r.code,token:r.token,color:r.color};saveOnline();onlineBusy=false;onlineError='';applyOnline(r.state);pollOnline()}
 catch(e){if(epoch!==onlineEpoch)return;onlineBusy=false;render();onlineMessage(e.message||'Verbindung fehlgeschlagen.')}
}
function applyOnline(state){
 if(!onlineRoom||state.rev<onlineRev)return;
 let changed=state.rev!==onlineRev,oldCount=moves.length,wasSynced=onlineRev>=0;onlineRev=state.rev;onlineReady=state.ready;seconds=state.seconds;onlineClockBase=state.clocks;onlineClockStamp=performance.now();onlineActive=state.active;clocks=state.clocks.map(x=>Math.ceil(x/1000));
 if(changed){
  h=[start()];moves=[];for(const m of state.moves){let s=g();moves.push({m,label:moveLabel(s,m)});h.push(apply(s,m))}
  last=moves.at(-1)?.m||null;claimed=state.claimed||'';selected=-1;pending=null;report='';render(oldCount+1===moves.length&&!!last);
  if(wasSynced&&moves.length>oldCount)window.chessSounds?.move(check(g())&&!legal(g()).length);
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
 try{let r=await requestOnline('state',onlineRoom);if(epoch!==onlineEpoch)return;applyOnline(r.state);if(!onlineBusy)onlineMessage('')}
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
