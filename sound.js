// sound.js — قناة صوت رئيسية واحدة: موسيقى + واجهة + أصوات بياعين (مستوى لكل قناة)
// المؤثرات متولدة بالكود (Web Audio) بصفر تكلفة تحميل. الموسيقى ملفات حلقية بتشتغل بعد أول لمسة.
let ctx=null,master,uiG,musicG,voiceG;
let unlocked=false,muted=false,worldName='',pendingWorld='',amb=null;
const loops={};   // {cairo:{a,g}, souk:{a,g}}
const LOOP_GAIN=.32, AMB_GAIN=.5, XFADE=1.2;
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
      if(document.hidden){ctx.suspend();Object.values(loops).forEach(l=>{try{l.a.pause()}catch{}});if(amb)try{amb.a.pause()}catch{}}
      else if(!muted){ctx.resume();const n=loopOf();if(n)n.a.play().catch(()=>{});if(worldName==='city'&&amb)try{amb.a.play()}catch{}}
    });
  }
  return ctx;
}
export function unlock(){
  if(unlocked)return;unlocked=true;
  ac();ctx.resume?.().catch(()=>{});
  if(pendingWorld){const w=pendingWorld;pendingWorld='';world(w)}
}
export function isMuted(){return muted}
export function setMuted(m){
  muted=!!m;try{localStorage.setItem('fasel.mute',m?'1':'0')}catch{}
  if(!ctx)return;
  master.gain.value=m?0:1;
  if(m){Object.values(loops).forEach(l=>{try{l.a.pause()}catch{}});if(amb)try{amb.a.pause()}catch{}}
  else{const n=loopOf();if(n)n.a.play().catch(()=>{});if(worldName==='city'&&amb)try{amb.a.play()}catch{}}
}
// تهدية الموسيقى ووقف مؤثرات الواجهة وقت تسجيل الميكروفون
export function duck(on){
  if(!ctx)return;
  const t=ctx.currentTime;
  musicG.gain.cancelScheduledValues(t);musicG.gain.linearRampToValueAtTime(on?.06:.32,t+.15);
  uiG.gain.cancelScheduledValues(t);uiG.gain.linearRampToValueAtTime(on?0:.9,t+.1);
}
// عالم واحد مستمر: البيت = لحن الرئيسية، وجوّه المدينة = موسيقى السوق + سرير دوشة السوق.
// التبديل بين العالمين كروسفيد، مفيش قطع فجائي، ومفتاح الصوت بيحكم كل حاجة.
function loop(name){
  if(loops[name])return loops[name];
  const a=new Audio();a.loop=true;a.preload='auto';
  const s1=document.createElement('source');s1.src=`${name}.m4a`;s1.type='audio/mp4';
  const s2=document.createElement('source');s2.src=`${name}.mp3`;s2.type='audio/mpeg';
  a.append(s1,s2);
  const g=ac().createGain();g.gain.value=0;
  const n=ac().createMediaElementSource(a);n.connect(g);g.connect(musicG);
  loops[name]={a,g};
  return loops[name];
}
const loopOf=()=>worldName==='city'?loops.souk:worldName==='home'?loops.cairo:null;
function ramp(param,to,sec){
  const c=ac();param.cancelScheduledValues(c.currentTime);
  param.setValueAtTime(param.value,c.currentTime);
  param.linearRampToValueAtTime(to,c.currentTime+sec);
}
// دوشة السوق: تسجيل السوق اللي هو بعته (souk-amb.mp3) بيلف تحت موسيقى السوق
function ambience(){
  if(amb)return amb;
  const a=new Audio();a.loop=true;a.preload='auto';
  const s1=document.createElement('source');s1.src=`souk-amb.mp3`;s1.type='audio/mpeg';
  a.append(s1);
  const g=ac().createGain();g.gain.value=0;
  const n=ac().createMediaElementSource(a);n.connect(g);g.connect(musicG);
  amb={g,a};
  return amb;
}
// world('home') | world('city') — نفس العالم ما بيعملش حاجة، فمفيش إعادة تشغيل ولا رجوع للحن الرئيسية جوه المدينة
export function world(name){
  if(name===worldName)return;
  if(!unlocked){pendingWorld=name;return}
  worldName=name;
  const city=name==='city';
  const homeL=loop('cairo'),cityL=loop('souk');
  const inL=city?cityL:homeL,outL=city?homeL:cityL;
  if(!muted)inL.a.play().catch(()=>{});
  ramp(inL.g.gain,LOOP_GAIN,XFADE);
  ramp(outL.g.gain,0,XFADE);
  setTimeout(()=>{if(outL.g.gain.value<.01)try{outL.a.pause()}catch{}},XFADE*1000+300);
  if(city){const a=ambience();if(!muted)a.a.play().catch(()=>{});ramp(a.g.gain,AMB_GAIN,1.5)}
  else if(amb){ramp(amb.g.gain,0,XFADE);setTimeout(()=>{if(amb.g.gain.value<.01)try{amb.a.pause()}catch{}},XFADE*1000+300)}
}
export function music(name){world(name==='souk'?'city':'home')}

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
export function _state(){return {unlocked,muted,world:worldName,ctxState:ctx?ctx.state:'none',
  playing:Object.keys(loops).filter(k=>loops[k]&&!loops[k].a.paused),
  ambPlaying:!!(amb&&!amb.a.paused&&amb.a.readyState>=2),ambSrc:amb?amb.a.currentSrc.split('/').pop():null,
  gains:{cairo:loops.cairo?+loops.cairo.g.gain.value.toFixed(3):0,souk:loops.souk?+loops.souk.g.gain.value.toFixed(3):0,amb:amb?+amb.g.gain.value.toFixed(3):0}}}
