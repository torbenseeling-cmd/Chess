/* Minimal Chess — event-driven, short sound effects only. */
(function(){
 'use strict';
 const AudioCtor=window.AudioContext||window.webkitAudioContext;
 if(!AudioCtor)return;
 const urls=['/sounds/deep-wind.mp3','/sounds/victory.mp3'];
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
 function play(buffer,when){
  if(!buffer||!context)return;
  const source=context.createBufferSource();
  source.buffer=buffer;source.connect(context.destination);
  sources.add(source);source.onended=()=>{sources.delete(source);source.disconnect()};
  try{source.start(when)}catch{sources.delete(source);source.disconnect()}
 }
 async function move(checkmate=false){
  if(!context||!buffers)return;
  const token=generation;
  try{
   await activation;
   const [wind,victory]=await buffers;
   if(token!==generation||context.state!=='running')return;
   const now=context.currentTime;
   play(wind,now);
   if(checkmate)play(victory,now+0.6);
  }catch{} // Audio failures must never interrupt a chess game.
 }
 function stop(){
  generation++;
  for(const source of sources){try{source.stop()}catch{}}
  sources.clear();
 }
 window.chessSounds={move,stop};
})();
