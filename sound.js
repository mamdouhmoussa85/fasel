// sound.js — قناة صوت رئيسية واحدة: موسيقى + واجهة + أصوات بياعين (مستوى لكل قناة)
// المؤثرات متولدة بالكود (Web Audio) بصفر تكلفة تحميل. الموسيقى ملفات حلقية بتشتغل بعد أول لمسة.
let ctx=null,master,uiG,musicG,voiceG;
let unlocked=false,muted=false,musicEl=null,musicName='',musicNode=null,pending='';
try{muted=localStorage.getItem('fasel.mute')==='1'}catch{}

function ac(){
  if(!ctx){
    const AC=window.AudioContext||window.webkitAudioContext;
    ctx=new AC();
    master=ctx.createGain();master.gain.value=muted?0:1;master.connect(ctx.destination);
    uiG=ctx.createGain();uiG.gain.value=.9;uiG.connect(master);
    musicG=ctx.createGain();musicG.gain.value=.32;musicG.connect(master);
    voiceG=ctx.createGain();voiceG.gain.value=1;voiceG.connect(master);
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden){ctx.suspend();musicEl?.pause()}
      else if(!muted){ctx.resume();if(musicEl&&musicName)musicEl.play().catch(()=>{})}
    });
  }
  return ctx;
}
export function unlock(){
  if(unlocked)return;unlocked=true;
  ac();ctx.resume?.().catch(()=>{});
  if(pending)music(pending);
}
export function isMuted(){return muted}
export function setMuted(m){
  muted=!!m;try{localStorage.setItem('fasel.mute',m?'1':'0')}catch{}
  if(!ctx)return;
  master.gain.value=m?0:1;
  if(m)musicEl?.pause();else if(musicEl&&musicName)musicEl.play().catch(()=>{});
}
// تهدية الموسيقى ووقف مؤثرات الواجهة وقت تسجيل الميكروفون
export function duck(on){
  if(!ctx)return;
  const t=ctx.currentTime;
  musicG.gain.cancelScheduledValues(t);musicG.gain.linearRampToValueAtTime(on?.06:.32,t+.15);
  uiG.gain.cancelScheduledValues(t);uiG.gain.linearRampToValueAtTime(on?0:.9,t+.1);
}
// الموسيقى: حلقة القاهرة للرئيسية والخريطة، حلقة السوق للاختيار والجولة
export function music(name){
  if(!unlocked){pending=name;return}
  if(name===musicName)return;
  musicName=name;
  const src=`${name}.m4a`;
  if(musicEl){musicEl.pause();if(musicNode)try{musicNode.disconnect()}catch{}}
  musicEl=new Audio();musicEl.loop=true;
  const s1=document.createElement('source');s1.src=src;s1.type='audio/mp4';
  const s2=document.createElement('source');s2.src=`${name}.mp3`;s2.type='audio/mpeg';
  musicEl.append(s1,s2);
  musicNode=ac().createMediaElementSource(musicEl);musicNode.connect(musicG);
  if(!muted)musicEl.play().catch(()=>{});
}

/* ---- المؤثرات الـ12 من الخطة، كلها توليد كود ---- */
function env(g,t,a,peak,dur){g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(peak,t+a);g.gain.exponentialRampToValueAtTime(.0001,t+dur)}
let noiseBuf=null;
function noise(){
  if(!noiseBuf){const c=ac();noiseBuf=c.createBuffer(1,c.sampleRate*.5,c.sampleRate);
    const d=noiseBuf.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1}
  return noiseBuf;
}
function burst(t,dur,{type='bandpass',f=1200,q=1,peak=.5}={}){
  const c=ac(),s=c.createBufferSource();s.buffer=noise();
  const fl=c.createBiquadFilter();fl.type=type;fl.frequency.value=f;fl.Q.value=q;
  const g=c.createGain();env(g,t,.008,peak,dur);
  s.connect(fl).connect(g).connect(uiG);s.start(t);s.stop(t+dur+.05);
}
function tone(t,dur,{f=440,f2=null,type='sine',peak=.3}={}){
  const c=ac(),o=c.createOscillator();o.type=type;o.frequency.setValueAtTime(f,t);
  if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+dur);
  const g=c.createGain();env(g,t,.01,peak,dur);
  o.connect(g).connect(uiG);o.start(t);o.stop(t+dur+.05);
}
export function sfx(name){
  if(!unlocked||muted)return;
  const t=ac().currentTime+.01;
  switch(name){
    case 'tap':    burst(t,.07,{f:1800,q:2,peak:.4});tone(t,.07,{f:180,f2:120,type:'sine',peak:.25});break; // طقة خشب ناعمة
    case 'back':   burst(t,.09,{f:900,q:2,peak:.35});tone(t,.09,{f:130,f2:90,peak:.25});break;               // طقة مكتومة
    case 'whoosh': burst(t,.22,{type:'bandpass',f:600,q:.7,peak:.3});burst(t+.06,.16,{f:1400,q:.7,peak:.18});break; // حفيف قماش
    case 'select': burst(t,.12,{f:1500,q:3,peak:.4});tone(t+.02,.1,{f:220,f2:160,peak:.2});break;            // طقة خشب قصيرة
    case 'send':   burst(t,.08,{type:'highpass',f:2500,peak:.35});break;                                     // نقرة ورق جافة
    case 'bubble': tone(t,.1,{f:520,f2:760,peak:.18});break;                                                 // فقاعة خفيفة
    case 'counter':burst(t,.16,{f:2000,q:1.5,peak:.35});burst(t+.06,.1,{f:2600,q:1.5,peak:.25});break;       // فرقعة تذكرة
    case 'warn':   tone(t,.18,{f:110,f2:70,type:'sine',peak:.4});break;                                      // دقة منخفضة
    case 'coins':  for(let i=0;i<4;i++)tone(t+i*.08,.09,{f:1900+i*250,type:'square',peak:.1});break;         // نقرات كاش
    case 'deal':   tone(t,.9,{f:90,peak:.5});tone(t,.5,{f:262,peak:.2});tone(t+.12,.6,{f:330,peak:.18});burst(t,.12,{f:800,peak:.3});break; // ختم بإيقاع دافئ
    case 'lose':   tone(t,.32,{f:220,f2:160,peak:.3});tone(t+.3,.35,{f:150,f2:95,peak:.3});break;            // إيقاع هابط مكتوم
    case 'city':   tone(t,.7,{f:660,peak:.3});tone(t,.7,{f:990,peak:.12});tone(t+.18,.5,{f:1320,peak:.08});break; // جرس قصير
  }
}
// جاهزية أصوات البياعين: كل سطر له رقم في البنك. لما التسجيلات توصل، نرجع مسار الملف هنا
// من غير أي تغيير في محرك الفصال؛ دلوقتي نص فقط.
export function voiceFor(lineId){return null}
export function _state(){return {unlocked,muted,music:musicName,ctxState:ctx?ctx.state:'none',playing:!!(musicEl&&!musicEl.paused)}}
