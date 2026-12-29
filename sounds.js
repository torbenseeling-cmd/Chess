/* Minimal Chess — event-driven, short sound effects only. */
(function(){
 'use strict';
 const AudioCtor=window.AudioContext||window.webkitAudioContext;
 if(!AudioCtor)return;
 const urls=['/sounds/deep-wind.mp3','/sounds/victory.mp3','/sounds/defeat.mp3'];
 const files=urls.map(url=>fetch(url).then(r=>{if(!r.ok)throw Error('Sound unavailable');return r.arrayBuffer()}).catch(()=>null));
 let context=null,buffers=null,activation=Promise.resolve(),generation=0;
 const sources=new Set();
 function unlock(){
  try{
   if(!context){
    context=new AudioCtor();
    buffers=Promise.all(files.map(async file=>{try{const bytes=await file;return bytes?await context.decodeAudioData(bytes):null}catch{return null}}));
   }
   if(context.state!=='running')activation=context.resume().catch(()=>{});
  }catch{}
 }
 // Mobile browsers require the first trusted gesture before sound can play.
 for(const type of ['pointerup','click','keydown'])document.addEventListener(type,unlock,true);
 function play(buffer,when,offset=0){
  if(!buffer||!context)return;
  const source=context.createBufferSource();
  source.buffer=buffer;source.connect(context.destination);
  sources.add(source);source.onended=()=>{sources.delete(source);source.disconnect()};
  try{source.start(when,offset)}catch{sources.delete(source);source.disconnect()}
 }
 async function move(checkmate=false){
  if(!context||!buffers)return;
  const token=generation;
  try{
   await activation;
   const [wind,victory,defeat]=await buffers;
   if(token!==generation||context.state!=='running')return;
   const now=context.currentTime;
   play(wind,now);
   // Skip the screen recording's initial click and silence; preserve the victory attack.
   if(checkmate==='defeat')play(defeat,now+0.6);else if(checkmate===true||checkmate==='victory')play(victory,now+0.6,0.32);
  }catch{} // Audio failures must never interrupt a chess game.
 }
 async function victory(){
  if(!context||!buffers)return;
  const token=generation;
  try{
   await activation;
   const [,clip]=await buffers;
   if(token!==generation||context.state!=='running')return;
   play(clip,context.currentTime,0.32);
  }catch{}
 }
 async function defeat(){
  if(!context||!buffers)return;
  const token=generation;
  try{
   await activation;
   const [,,clip]=await buffers;
   if(token!==generation||context.state!=='running')return;
   play(clip,context.currentTime);
  }catch{}
 }
 function stop(){
  generation++;
  for(const source of sources){try{source.stop()}catch{}}
  sources.clear();
 }
 window.chessSounds={move,victory,defeat,stop};
})();
