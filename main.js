import {createRound,evaluateOffer,roundMood,starsOf} from './engine.js';
import {buildIndex,line} from './lines.js';
import {accuseRegex} from './parse.js';
import {activateBluff,proveClaim} from './bluff.js';
import * as SND from './sound.js';
const $=s=>document.querySelector(s), app=$('#app');
addEventListener('pointerdown',()=>SND.unlock(),{once:true,capture:true});
document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.id==='send'||b.id==='mic')return;
  if(b.classList.contains('backB')||b.classList.contains('exit'))return SND.sfx('back');
  if(b.id==='fs')return SND.sfx('select');
  SND.sfx('tap');
});
const FILE={broker:'simsar',zaeema:'zaima'};
const SAYED={calm:'calm',thinking:'waiting',annoyed:'annoyed',angry:'angry',fighting:'angry',happy:'happy'};
const MOOD={calm:'calm',thinking:'thinking',annoyed:'annoyed',angry:'angry',fighting:'angry',happy:'happy'};
const art=(id,mood)=>id==='sayed'?`sayed-${SAYED[mood]}.jpg`:`${FILE[id]||id}-${MOOD[mood]}.jpg`;
const CITIES=["القاهرة","المنوفية","الإسكندرية","بورسعيد","الغردقة","الأقصر","أسوان"];
const CITY_POS=[[53,32],[41,18],[19,9],[77,8],[76,46],[53,62],[46,71]];
const SOUK={0:'سوق الخان'};
const PLAY_CITIES=7; // level configs exist for 5 cities; the last two stay "قريب"
const DIFF=['سهل','سهل شوية','متوسط','صعب شوية','صعب','صعب جدًا','الأصعب'];
const stg=(c,j)=>c*6+j;
const store={get(){try{return JSON.parse(localStorage.getItem('fasel.v2'))||{}}catch{return {}}},set(p){try{localStorage.setItem('fasel.v2',JSON.stringify(p))}catch{}}};
let CFG=null,MASTER=null,IX=null,profile=Object.assign({coins:0,unlocked:0,best:{},name:'',avatar:0,stars:{},bestK:{}},store.get());
const avImg=()=>profile.avatar?`<img src="${profile.avatar}.webp" alt="">`:'<span>؟</span>';
const BLOB={};
const save=()=>store.set(profile);
const el=(h)=>{const t=document.createElement('template');t.innerHTML=h.trim();return t.content.firstElementChild};
const kb=n=>Math.round(n/1024);
async function fetchProgress(url,onp){
  const r=await fetch(url);const total=+r.headers.get('content-length')||0;const rd=r.body.getReader();const parts=[];let got=0;
  for(;;){const {done,value}=await rd.read();if(done)break;parts.push(value);got+=value.length;onp&&onp(got,total)}
  return new Blob(parts,{type:r.headers.get('content-type')||''});
}
function toast(msg){const t=el(`<div class="toast">${msg}</div>`);app.firstElementChild?.append(t);setTimeout(()=>t.remove(),1800)}
function esc(s){return String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))}
function dealsWord(n){return n===1?'آخر صفقة':n===2?'آخر صفقتين':n>=3&&n<=10?`آخر ${n} صفقات`:`آخر ${n} صفقة`}
const fmtMin=ms=>{const m=Math.max(1,Math.ceil((ms||0)/60000));return m===1?'دقيقة':m===2?'دقيقتين':m<=10?`${m} دقايق`:`${m} دقيقة`};
function preloadArt(src,ms=1600){return new Promise(res=>{const i=new Image();let done=false;const fin=()=>{if(!done){done=true;res(true)}};i.onload=()=>{(i.decode?i.decode().catch(fin):Promise.resolve()).then(fin)};i.onerror=fin;setTimeout(fin,ms);i.src=src})}
// محاولات اللعب: 5 محاولات، واحدة ترجع كل 15 دقيقة
function att(){const c=CFG.attempts||{cap:5,regenMinutes:15,reward:1};const now=Date.now(),ms=c.regenMinutes*60000;
  let s=profile.att;if(!s||typeof s.left!=='number'){s=profile.att={left:c.cap,at:now};save()}
  if(s.left<c.cap){const ticks=Math.floor((now-s.at)/ms);if(ticks>0){s.left=Math.min(c.cap,s.left+ticks*(c.reward||1));s.at+=ticks*ms;save()}}
  else s.at=now;
  return {left:s.left,cap:c.cap,nextMs:s.left>=c.cap?0:Math.max(0,ms-(now-s.at))}}
function useAtt(){const a=att();if(a.left<=0)return false;profile.att.left=a.left-1;if(a.left>=a.cap)profile.att.at=Date.now();save();return true}
// حوار اللعبة بدل window.confirm
function askDialog(msg,okLabel,onOk,cancelLabel='كمّل'){
  const w=el(`<div class="dlg"><div class="dlgCard paper"><p>${esc(msg)}</p><div class="dlgRow"><button class="btn btnGold" id="dok">${esc(okLabel)}</button><button class="btn btnWood wood" id="dcancel">${esc(cancelLabel)}</button></div></div></div>`);
  app.append(w);
  const close=()=>w.remove();
  w.querySelector('#dok').onclick=()=>{close();onOk()};
  w.querySelector('#dcancel').onclick=close;
  return w}

/* ---------- art stage with 150 ms crossfade and the approved idle motion (Sayed only) ---------- */
const PERIOD=5000,SMAX=0.012,DRIFT=3,T0=performance.now();
let motion=false,stageEls=[];
(function loop(now){if(motion&&stageEls.length){const k=1-Math.cos(2*Math.PI*(((now-T0)%PERIOD)/PERIOD));const tf=`translate3d(0,${(-(DRIFT/2)*k).toFixed(3)}px,0) scale(${(1+(SMAX/2)*k).toFixed(5)})`;for(const i of stageEls)i.style.transform=tf}requestAnimationFrame(loop)})(performance.now());
function makeStage(src,withMotion){
  const box=el(`<div class="stage"><img class="base" alt="" decoding="async"><img class="top" alt="" decoding="async"></div>`);
  const base=box.querySelector('.base'),top=box.querySelector('.top');base.src=src;stageEls=[base,top];motion=!!withMotion&&!matchMedia('(prefers-reduced-motion:reduce)').matches;
  let cur=src,busy=null;
  box.set=async(u)=>{if(u===cur)return;cur=u;top.src=u;try{await top.decode()}catch{}if(cur!==u)return;top.classList.add('on');clearTimeout(busy);busy=setTimeout(()=>{base.src=u;top.classList.remove('on')},160)};
  box.preload=us=>us.forEach(u=>{const i=new Image();i.src=u;i.decode?.().catch(()=>{})});
  return box;
}

/* ---------- screens ---------- */
function go(node,kind){
  if(kind)SND.sfx('whoosh');
  if(kind&&!matchMedia('(prefers-reduced-motion:reduce)').matches){
    node.classList.add(kind==='slide'?'inSlide':kind==='back'?'inBack':'inFade');
    if(kind==='fade'||kind==='fadeIn'){const o=el(`<div class="dimmer ${kind}"></div>`);app.append(o);setTimeout(()=>o.remove(),320)}
  }
  app.replaceChildren(node);
}
function home(){
  motion=false;SND.world('home');
  const s=el(`<section class="screen home"></section>`);
  const st=makeStage(BLOB['home.webp']||'home.webp',false);s.append(st,el(`<div class="scrimT"></div>`),
    el(`<div class="hudTop wood"><button class="avBub" id="avB" aria-label="ملفي">${avImg()}</button><div class="coins"><i class="dot"></i><span id="hc">${profile.coins}</span></div><div class="pat"></div><div>مستوى ${Math.floor((profile.unlocked||0)/6)+1}</div></div>`),
    el(`<img class="logo" src="${BLOB['logo-sm.webp']||'logo-sm.webp'}" alt="فاصل">`),
    el(`<div class="actions"><button class="btn btnGold" id="go">ابدأ الفصال</button><div class="chips"><button class="btn btnWood wood" data-s="ملفي">ملفي</button><button class="btn btnWood wood" data-s="الترتيب">الترتيب</button><button class="btn btnWood wood" data-s="الصحاب">الصحاب</button></div></div>`));
  s.querySelector('#go').onclick=()=>mapScreen();
  s.querySelector('#avB').onclick=()=>profileScreen();
  s.querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>{if(b.dataset.s==='ملفي')profileScreen();else toast('قريب في النسخة الجاية')});
  go(s);
}
/* ---------- map: 7 cities, 6 sellers each; last two cities stay locked ---------- */
function mapScreen(sel){
  motion=false;SND.world('city');
  const un=profile.unlocked||0;
  const cur=sel??Math.min(Math.floor(un/6),PLAY_CITIES-1);
  const s=el(`<section class="screen map"></section>`);
  s.append(el(`<img class="mapImg" src="${BLOB['map.webp']||'map.webp'}" alt="خريطة مصر">`));
  CITIES.forEach((c,i)=>{
    const [x,y]=CITY_POS[i];
    const open=i<PLAY_CITIES&&stg(i,0)<=un;
    const pips=[0,1,2,3,4,5].map(j=>{const idx=stg(i,j);return `<i class="pip${profile.best[idx]?' done':idx===un&&open?' next':''}"></i>`}).join('');
    const b=el(`<button class="cityHot${i===cur?' on':''}${open?'':' lock'}" style="left:${x}%;top:${y}%" aria-label="${c}"><span class="pips">${pips}</span>${open?'':'<span class="lockI">🔒</span>'}</button>`);
    b.onclick=()=>{if(i<PLAY_CITIES&&stg(i,0)<=un){if(i!==cur)mapScreen(i)}else toast(i<PLAY_CITIES?'خلّص السوق اللي قبلها الأول':'قريب · مدن جديدة تحت التطوير')};
    s.append(b);
  });
  const done=[0,1,2,3,4,5].filter(j=>profile.best[stg(cur,j)]).length;
  const nextJ=[0,1,2,3,4,5].find(j=>!profile.best[stg(cur,j)]);
  const open=cur<PLAY_CITIES&&stg(cur,0)<=un;
  const card=el(`<div class="mapCard paper"><h3>${CITIES[cur]} · ${SOUK[cur]||'السوق'}</h3><p>${!open?(cur<PLAY_CITIES?'خلّص السوق اللي قبلها الأول':'مدن جديدة تحت التطوير'):done===6?'خلّصت السوق ده كله · العب تاني وأحسّن درجتك':`${done} من 6 بياعين خلصوا · الجاي: ${CFG.sellers[nextJ].name}`}</p><button class="btn btnGold" id="enter" ${open?'':'disabled'}>ادخل السوق</button></div>`);
  if(open)card.querySelector('#enter').onclick=()=>sellerSelect(cur,nextJ??0);
  s.append(el(`<div class="hudTop wood"><div class="coins"><i class="dot"></i><span>${profile.coins}</span></div><div class="att" id="att"></div><div>مستوى ${Math.min(PLAY_CITIES,Math.floor(un/6)+1)}</div><button class="snd" id="snd">صوت</button><button class="snd homeB" id="homeB" aria-label="الرئيسية">⌂</button></div>`),card);
  const sndB=s.querySelector('#snd'),paintSnd=()=>sndB.textContent=SND.isMuted()?'صامت':'صوت';paintSnd();
  sndB.onclick=()=>{SND.unlock();SND.setMuted(!SND.isMuted());paintSnd()};
  s.querySelector('#homeB').onclick=()=>home();
  const attEl=s.querySelector('#att'),enterB=card.querySelector('#enter'),enterLabel=enterB.textContent;
  let attTick=null;
  const paintAtt=()=>{
    const a=att();
    attEl.textContent=`محاولات ${a.left}/${a.cap}`;
    attEl.classList.toggle('none',a.left<=0);
    if(a.left<=0){enterB.disabled=true;enterB.textContent=`خلصت المحاولات · محاولة جديدة بعد ${fmtMin(a.nextMs)}`}
    else if(enterB.disabled&&open){enterB.disabled=false;enterB.textContent=enterLabel}
    clearInterval(attTick);
    if(a.left<a.cap)attTick=setInterval(()=>{if(!s.isConnected){clearInterval(attTick);return}paintAtt()},15000);
  };
  paintAtt();
  go(s,'fade');
}
/* ---------- seller select: full unmodified image, wooden name plate, dots ---------- */
function sellerSelect(city,sel){
  motion=false;SND.world('city');
  const un=profile.unlocked||0;
  const s=el(`<section class="screen select"></section>`);
  const aSel=att();
  s.append(el(`<div class="selTitle wood">${CITIES[city]} · اختار بياعك</div>`),el(`<div class="selAtt wood">محاولات ${aSel.left}/${aSel.cap}</div>`));
  const move=d=>{const j=(+s.dataset.j+d+6)%6;render(j,d>0?'r':'l')};
  const prev=el(`<button class="chev prev" aria-label="البياع السابق">❮</button>`),next=el(`<button class="chev next" aria-label="البياع الجاي">❯</button>`);
  prev.onclick=()=>move(-1);next.onclick=()=>move(1);
  const back=el(`<button class="chev backB" aria-label="رجوع للخريطة">⟵</button>`);back.onclick=()=>mapScreen(city);
  s.append(prev,next,back);
  let tx=null;
  s.addEventListener('touchstart',e=>tx=e.touches[0].clientX,{passive:true});
  s.addEventListener('touchend',e=>{if(tx==null)return;const dx=e.changedTouches[0].clientX-tx;tx=null;if(Math.abs(dx)>40)move(dx<0?1:-1)},{passive:true});
  function render(j,dir){
    const seller=CFG.sellers[j],open=stg(city,j)<=un;
    preloadArt(art(seller.id,'calm'));
    preloadArt(art(seller.id,'calm'));
    const wrap=el(`<div class="selWrap${dir==='l'?' fromL':dir==='r'?' fromR':''}"></div>`);
    const btn=el(`<button class="btn btnGold big" id="fs" ${open?'':'disabled'}>${open?'فاصل معاه':'لسه مقفول · خلّص اللي قبله'}</button>`);
    if(open)btn.onclick=()=>startRound(stg(city,j),'fadeIn');
    wrap.append(el(`<img class="selImg" src="${art(seller.id,'calm')}" alt="${esc(seller.name)}">`),
      el(`<div class="namePlate wood"><h2>${esc(seller.name)}</h2><p>${esc(seller.role)} · ${DIFF[city]}</p></div>`),
      el(`<div class="dots">${CFG.sellers.map((_,k)=>`<i class="pip${k===j?' on':''}"></i>`).join('')}</div>`),btn);
    const old=s.querySelector('.selWrap');if(old)old.remove();s.append(wrap);
    s.dataset.j=j;
  }
  render(sel??0);
  go(s,'slide');
}
/* ---------- profile: player card, 40 avatars, achievements ---------- */
function profileScreen(){
  motion=false;SND.world('home');
  const un=profile.unlocked||0;
  const city=Math.min(PLAY_CITIES-1,Math.floor(un/6));
  const won=Object.keys(profile.best||{}).length;
  const stars=profile.stars||{},bestK=profile.bestK||{};
  const totalStars=Object.values(stars).reduce((a,b)=>a+b,0);
  const full=Object.values(stars).filter(v=>v===3).length;
  const topK=Math.max(0,...Object.values(bestK),0);
  const s=el(`<section class="screen prof"></section>`);
  s.append(el(`<div class="profTop wood"><button class="pBack" id="pb" aria-label="رجوع">⟵</button><b>ملفي</b><button class="snd" id="psnd">${SND.isMuted()?'صامت':'صوت'}</button></div>`));
  const body=el(`<div class="profBody"></div>`);
  s.append(body);
  const card=el(`<div class="pCard paper"><div class="pAv">${avImg()}</div><div class="pMeta"><div class="pName" id="pn">${esc(profile.name||'لاعب فاصل')}</div><div class="pSub">مستوى ${city+1} · ${CITIES[city]}</div></div><button class="pEdit" id="pedit" aria-label="غيّر اسمك">✎</button></div>`);
  body.append(card,
    el(`<div class="pStats"><div class="pS paper"><b>${won}</b><span>صفقة كسبتها</span></div><div class="pS paper"><b>${profile.coins||0}</b><span>جنيه وفّرتها</span></div><div class="pS paper"><b>${topK}٪</b><span>أحسن درجة فصال</span></div><div class="pS paper"><b>${full}</b><span>مراحل بدرجة كاملة</span></div></div>`),
    el(`<div class="pSec">صورة لاعبك</div>`));
  const grid=el(`<div class="pAvGrid"></div>`);
  for(let n=1;n<=40;n++){
    const b=el(`<button class="pAvG${profile.avatar===n?' on':''}" aria-label="صورة ${n}"><img src="${n}.webp" alt="" loading="lazy"></button>`);
    b.onclick=()=>{profile.avatar=n;save();grid.querySelectorAll('.pAvG').forEach(x=>x.classList.remove('on'));b.classList.add('on');card.querySelector('.pAv').innerHTML=avImg()};
    grid.append(b);
  }
  body.append(grid,el(`<div class="pSec">إنجازاتك · ${totalStars} نجمة</div>`));
  const ach=el(`<div class="pAch"></div>`);
  CFG.sellers.forEach((seller,j)=>{
    const pips=[0,1,2,3,4,5,6].map(l=>{const k=stars[stg(l,j)]||0;return `<i class="apip${k?' s'+k:''}" title="${l+1}"></i>`}).join('');
    ach.append(el(`<div class="pRow paper"><span class="pRn">${esc(seller.name)}</span><span class="apips">${pips}</span></div>`));
  });
  body.append(ach,el(`<button class="btn btnWood wood pReset" id="prst">امسح تقدمي</button>`));
  s.querySelector('#pb').onclick=()=>home();
  const sndB=s.querySelector('#psnd');
  sndB.onclick=()=>{SND.unlock();SND.setMuted(!SND.isMuted());sndB.textContent=SND.isMuted()?'صامت':'صوت'};
  const editName=()=>{
    const nm=card.querySelector('#pn');if(!nm)return;
    const inp=el(`<input class="pNameIn" maxlength="14" placeholder="اكتب اسمك" value="${esc(profile.name||'')}">`);
    nm.replaceWith(inp);inp.focus();
    const done=()=>{if(!inp.isConnected)return;const v=inp.value.trim().slice(0,14);profile.name=v;save();inp.replaceWith(nm);nm.textContent=v||'لاعب فاصل'};
    inp.onblur=done;inp.onkeydown=e=>{if(e.key==='Enter')done()};
  };
  card.querySelector('#pedit').onclick=editName;card.querySelector('#pn').onclick=editName;
  s.querySelector('#prst').onclick=()=>askDialog('هتمسح كل تقدمك: المدن المفتوحة، أحسن نتايجك، نجومك وحصالتك. الاسم والصورة هيفضلوا.','امسح',()=>{
    profile={coins:0,unlocked:0,best:{},name:profile.name,avatar:profile.avatar,stars:{},bestK:{},history:[]};save();profileScreen();
  },'رجوع');
  go(s,'slide');
}
let R=null,tone='respect',rng=Math.random,busy=false,sc=null;
async function startRound(i,kind){
  const aNow=att();
  if(aNow.left<=0){toast(`خلصت المحاولات · محاولة جديدة بعد ${fmtMin(aNow.nextMs)}`);return}
  useAtt();
  SND.world('city');
  if(!MASTER){const j=await (await fetch('master.json')).json();MASTER=j;IX=buildIndex(j)}
  const seller=CFG.sellers[i%6],lvl=Math.floor(i/6);R=createRound(seller,lvl,i);R.usedLines=[];busy=false;tone='respect';
  const first=line(IX,'intro',R,rng);R.usedLines.push(first.id);
  const bluff=activateBluff(R,{master:MASTER,ix:IX},'opening');
  R.log.push({who:'him',text:bluff||first.text});
  const mood=roundMood(R);
  await preloadArt(art(seller.id,mood));
  const s=el(`<section class="screen round"></section>`);sc=s;
  const st=makeStage(art(seller.id,mood),true);s.st=st;
  st.preload(['calm','thinking','annoyed','angry','fighting','happy'].map(m=>art(seller.id,m)));
  s.append(st,el(`<div class="scrimT"></div>`),el(`<div class="scrimB"></div>`),
   el(`<div class="hudTop wood"><div class="coins"><i class="dot"></i><span>${profile.coins}</span></div><div class="pat"><span>الصبر</span><div class="patBar"><i id="pb" style="width:100%"></i></div></div><div class="turn" id="tn"></div><button class="exit" id="ex">خروج</button></div>`),
   el(`<div class="card paper${R.mode==='sell'?' sellCard':''}" id="card"><div class="it">${esc(seller.item)}</div><div class="pr" id="pr"></div><div class="of" id="of"></div>${R.mode==='sell'?'<div class="sellTag">إنت اللي بتبيع</div>':''}</div>`),
   el(`<div class="chat" id="chat"></div>`),
   el(`<div class="evp" id="evp" hidden></div>`),
   el(`<div class="row2"><button class="pill" id="tn2">أسلوب محترم</button><button class="pill" id="acc">اتهام بالكذب</button><button class="pill" id="ev" hidden>فحص الدليل</button></div>`),
   el(`<div class="comp wood"><button class="mic" id="mic" aria-label="ميكروفون"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#3a2108" stroke-width="2.2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3" fill="#3a2108"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg></button><input id="in" inputmode="text" autocomplete="off" placeholder="اكتب عرضك…"><button class="btn btnGold send" id="send">ابعت</button></div>`));
  go(s,kind);paint(true);
  s.querySelector('#send').onclick=()=>submit(s.querySelector('#in').value);
  s.querySelector('#in').onkeydown=e=>{if(e.key==='Enter')submit(e.target.value)};
  s.querySelector('#ex').onclick=()=>askDialog('لو خرجت دلوقتي هتخسر المحاولة. تخرج؟','تخرج',()=>sellerSelect(Math.floor(R.i/6),R.i%6));
  const names={respect:'أسلوب محترم',neutral:'أسلوب عادي',aggressive:'ضغط وعند'},order=['respect','neutral','aggressive'];
  s.querySelector('#tn2').onclick=e=>{tone=order[(order.indexOf(tone)+1)%3];e.target.textContent=names[tone];e.target.classList.toggle('on',tone==='aggressive')};
  s.querySelector('#acc').onclick=()=>{s.querySelector('#in').value='إنت بتكدب؟'};
  s.querySelector('#ev').onclick=()=>{if(!R?.claim||R.state!=='play')return;R.evidenceOpen=!R.evidenceOpen;paint()};
  s.querySelector('#mic').onclick=()=>mic(s);
}
function paint(first){
  const s=sc;if(!s||!R)return;
  const prEl=s.querySelector('#pr');prEl.textContent=`${R.price} جنيه`;prEl.classList.toggle('big',Math.abs(R.price)>=1000);
  s.querySelector('#of').textContent=R.last==null?(R.mode==='sell'?'حدد سعرك':'ابدأ بعرضك'):`${R.mode==='sell'?'طلبك':'عرضك'}: ${R.last} جنيه`;
  s.querySelector('#tn').textContent=`الدور ${Math.min(R.turn+1,R.cfg.turns)}/${R.cfg.turns}`;
  const pb=s.querySelector('#pb');pb.style.width=R.patience+'%';pb.className=R.patience>50?'':R.patience>28?'mid':'low';
  const chat=s.querySelector('#chat'),have=chat.children.length;
  R.log.filter(m=>m.text).slice(have).forEach(m=>chat.append(el(`<div class="b ${m.who}">${esc(m.text)}</div>`)));
  chat.scrollTop=chat.scrollHeight;
  const evb=s.querySelector('#ev');if(evb)evb.hidden=!R.claim;
  const evp=s.querySelector('#evp');
  if(evp){
    if(R.claim&&R.evidenceOpen){
      evp.hidden=false;
      evp.replaceChildren(...R.claim.map(c=>{
        const d=el(`<div class="evc paper"><p>دليل داخل السيناريو: ${esc(c.actual_fact)} — ${esc(c.evidence.join(' / '))}</p><button class="btn btnWood wood evb">واجه البياع بالدليل</button></div>`);
        d.querySelector('button').onclick=()=>{const msg=proveClaim(R,{master:MASTER,ix:IX},c.claim_id,rng);if(msg)R.log.push({who:'him',text:msg});paint()};
        return d;
      }));
    }else evp.hidden=true;
  }
  s.st.set(art(R.sellerId,roundMood(R)));
}
function say(kind,opts){const o=line(IX,kind,R,rng,opts);if(o.id)R.usedLines.push(o.id);R.log.push({who:'him',text:o.text});return o}
async function submit(text){
  if(busy||!R||R.state!=='play')return;
  const inp=sc.querySelector('#in');
  if(accuseRegex().test(text)&&R.claim){toast('راجع دليل الادعاء من زر فحص الدليل قبل الحكم.');return}
  const res=evaluateOffer(R,{text},tone);const ev=res.events;const before=R.log.length;
  const next=res.state;next.usedLines=R.usedLines;
  if(ev[0].type==='empty'){toast('اكتب أو قل عرضك الأول.');return}
  if(ev[0].type==='unclear'){toast('محتاج رقم واضح في كلامك.');return}
  R=next;inp.value='';SND.sfx('send');
  const last=ev.at(-1);
  for(const e of ev){
    if(e.type==='insult')say('insult');
    else if(e.type==='accuse')say('falseAccuse');
    else if(e.type==='deal')say('deal');
    else if(e.type==='sellerDeal')say('sellerDeal');
    else if(e.type==='counter'){
      if(R.state==='play'){const gap=Math.abs(R.price-(R.last??R.price))/Math.max(1,R.price);say(e.repeat?'repeat':gap>.45?'extreme':gap>.2?'low':'mid')}
    }else if(e.type==='fail')say('fail');
  }
  if(R.log.length>before)SND.sfx('bubble');
  if(ev.some(e=>e.type==='counter'))SND.sfx('counter');
  if(R.patience<=28&&!R.warned){R.warned=true;SND.sfx('warn')}
  sc.querySelector('#card').classList.remove('flash');void sc.querySelector('#card').offsetWidth;sc.querySelector('#card').classList.add('flash');
  if(R.state==='play'&&R.turn===2){const b=activateBluff(R,{master:MASTER,ix:IX},'mid_negotiation');if(b)R.log.push({who:'him',text:b})}
  paint();
  if(R.state!=='play'){busy=true;setTimeout(()=>result(),1400)}
}
function result(){
  const win=R.state==='win',s=sc,sell=R.mode==='sell';
  const paid=Number.isFinite(R.price)?R.price:Math.round(R.cfg.start);
  const saved=Math.max(0,sell?paid-R.cfg.start:R.cfg.start-paid);
  const seller=CFG.sellers.find(x=>x.id===R.sellerId);
  profile.history??=[];
  const skillPct=win?Math.round((R.skill??0)*100):0;
  const prevUn=profile.unlocked||0;
  const prev=[...profile.history].reverse().find(h=>h.i===R.i);
  if(win){
    profile.coins+=saved;profile.unlocked=Math.max(profile.unlocked||0,Math.min(41,R.i+1));
    const b=profile.best[R.i]||0;if(saved>b)profile.best[R.i]=saved;
    profile.history.push({i:R.i,n:seller.name,s:saved,k:skillPct});if(profile.history.length>60)profile.history.shift();
    const s0=starsOf(R.skill??0);profile.stars[R.i]=Math.max(profile.stars[R.i]||0,s0);profile.bestK[R.i]=Math.max(profile.bestK[R.i]||0,skillPct);
    save();
    if(Math.floor((profile.unlocked||0)/6)>Math.floor(prevUn/6))SND.sfx('city');
  }
  if(win){SND.sfx('coins');setTimeout(()=>SND.sfx('deal'),350)}else SND.sfx('lose');
  const stars=win?starsOf(R.skill??0):0;
  const trend=!prev?'':skillPct>prev.k?'<span class="up">▲ بتحسّن عن آخر مرة</span>':skillPct<prev.k?'<span class="dn">▼ أقل من آخر مرة</span>':'<span class="tag">زي آخر مرة</span>';
  const last5=profile.history.slice(-5).reverse();
  s.classList.add('res');
  const evpEl=s.querySelector('#evp');if(evpEl){evpEl.hidden=true;evpEl.replaceChildren()}
  s.append(el(`<div class="dim"></div>`));
  const over=!win&&R.dealt;
  const title=win?'الصفقة تمت!':over?(sell?'بعت بأقل من اللازم':'تمت… بس غليت عليه'):'الصفقة فشلت';
  const hclass=win?'win':over?'over':'lose';
  const overCopy=sell
    ?`<p>الزبون وافق على طول، من غير ما يفاصل. يعني كان ممكن تطلب أكتر من كده بكتير.</p><p class="tag">المرحلة محسوبتش · جرّب ترفع السعر</p>`
    :`<p>البياع وافق على عرضك بسرعة زيادة. يعني كان قدامه نزول أكتر، وانت دفعت فوق اللازم.</p><p class="tag">المرحلة محسوبتش · جرّب تنزّله أكتر</p>`;
  s.append(el(`<div class="rc paper"><small>إيصال السوق</small><div class="rcWho">${avImg()}<span>${esc(profile.name||'لاعب فاصل')}</span></div><h1 class="${hclass}">${title}</h1><hr><p>${esc(seller.item)} بـ ${paid} جنيه</p>${over?overCopy:''}${win?`<p>${sell?'كسبت زيادة':'وفّرت'} <b class="save">${saved} جنيه</b> عن السعر الأول (${R.cfg.start})</p><p>درجة الفصال <b>${skillPct}٪</b> ${trend}</p><div class="coinsRow">${[1,2,3].map(n=>`<i class="dot${n<=stars?'':' off'}"></i>`).join('')}</div><p>+${saved} في حصالتك</p><p class="tag">أحسن نتيجة للمرحلة دي: ${profile.best[R.i]||saved} جنيه</p>${last5.length?`<div class="last5"><small>${dealsWord(last5.length)}</small>${last5.map(h=>`<div class="l5r"><span>${esc(h.n)}</span><span>+${h.s} جنيه · ${h.k}٪</span></div>`).join('')}</div>`:''}`:(over?'':'<p>البياع مشي. جرّب تاني.</p>')}</div>`));
  if(over)s.st.set(art(R.sellerId,'happy'),1);
  const rb=el(`<div class="rb"><button class="btn btnGold" id="nx">${win?'البياع الجاي':'العب تاني'}</button><button class="btn btnWood wood" id="hm">${win?'العب تاني':'الرئيسية'}</button></div>`);s.append(rb);
  rb.querySelector('#nx').onclick=()=>startRound(win?Math.min(41,R.i+1):R.i);
  rb.querySelector('#hm').onclick=()=>win?startRound(R.i):home();
}
function mic(s){
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SR){toast('المتصفح مش بيدعم الميكروفون');return}
  const m=s.querySelector('#mic');const r=new SR();r.lang='ar-EG';r.interimResults=false;m.classList.add('rec');
  r.onresult=e=>{s.querySelector('#in').value=e.results[0][0].transcript};r.onend=()=>{m.classList.remove('rec');SND.duck(false)};r.onerror=()=>{m.classList.remove('rec');SND.duck(false);toast('الصوت مش واضح')};
  try{r.start();SND.duck(true)}catch{m.classList.remove('rec')}
}

/* ---------- boot: real progress, first screen ready after logo + home art ---------- */
(async function boot(){
  const fill=$('#barFill'),kbt=$('#bootKb');let total=0,got=0;
  const track=async(u)=>{let last=0;const b=await fetchProgress(u,(g,t)=>{got+=g-last;last=g;fill.style.width=Math.min(100,100*got/Math.max(total,1))+'%';kbt.textContent=`${kb(got)} ك.ب من ${kb(total)} ك.ب`});return URL.createObjectURL(b)};
  const heads=await Promise.all(['config.json','home.webp','logo-sm.webp'].map(u=>fetch(u,{method:'HEAD'}).then(r=>+r.headers.get('content-length')||0).catch(()=>0)));
  total=heads.reduce((a,b)=>a+b,0)||1;
  const [cfgUrl,homeUrl,logoUrl]=await Promise.all([track('config.json'),track('home.webp'),track('logo-sm.webp')]);
  BLOB['home.webp']=homeUrl;BLOB['logo-sm.webp']=logoUrl;
  CFG=await (await fetch(cfgUrl)).json();
  app.hidden=false;home();$('#boot').classList.add('out');setTimeout(()=>$('#boot').remove(),350);
  // background: first seller's art and poses
  setTimeout(()=>{['calm','waiting','annoyed','angry','happy'].forEach(m=>{const i=new Image();i.src=`sayed-${m}.jpg`});const mi=new Image();mi.onload=()=>{};mi.src='map.webp';CFG.sellers.forEach(sl=>{const i=new Image();i.src=art(sl.id,'calm')})},1200);
})();
