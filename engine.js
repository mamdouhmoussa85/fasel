// Pure negotiation engine: no DOM, no Date, no Math.random. Same code can run on a server later.
// Difficulty model (approved Dec 6): hidden real price per product is data we set (cfg.real),
// and each character carries a behaviour profile (cfg seller.profile) instead of shared ratio tiers.
import {parseOffer,insultRegex,accuseRegex} from './parse.js';
import {rules as mkRules} from './rules.js';
export const copy=o=>JSON.parse(JSON.stringify(o));

const PROF={start:100,polite:3,lowball:10,repeat:8,accuse:20,aggr:8,insult:'end',accuseMode:'hurt',regen:0,
  step:0.30,firstStep:0.30,maxMoves:99,lowballBelow:0.50};
export function profileOf(seller){return Object.assign({},PROF,(seller&&seller.profile)||{})}

export function createRound(seller,levelIdx,stageIdx){
  const cfg=seller.levels[levelIdx];const p=profileOf(seller);
  return {i:stageIdx,sellerId:seller.id,mode:seller.mode,cfg,profile:p,price:cfg.start,openingPrice:cfg.start,
    patience:p.start,style:0,turn:0,last:null,best:null,state:'play',fight:false,log:[],previousPrice:cfg.start,score:0,stars:0,
    moves:0,rude:0};
}
// the seller's real price is the hidden limit he will not cross
export function realOf(r){return r.cfg.real}
// ratio of the offer against the hidden real price. buy: offer/real. sell: real/offer.
export function ratioOf(r,offer){return r.mode==='sell'?realOf(r)/offer:offer/realOf(r)}
// does `a` beat `b` for the player? buy: higher offer; sell: lower ask
const better=(r,a,b)=>b==null?true:(r.mode==='sell'?a<b:a>b);
// kept for compatibility: how far a serious offer is from the seller's real price (0..1+)
export function dropMultiplier(r,offer){return Math.max(0,Math.min(1,ratioOf(r,offer)))}
export function qualify(r){const c=r.cfg;return r.style>=c.styleMin&&(r.mode==='sell'?r.price>=c.threshold:r.price<=c.threshold)}
export function settle(r){
  const c=r.cfg,sell=r.mode==='sell';
  const score=Math.max(0,Math.round(sell?r.price-c.start:c.start-r.price));
  const range=Math.max(1,Math.abs(c.start-realOf(r))),ratio=score/range;
  return {score,ratio};
}
function finish(r,win,kind){r.state=win?'win':'loss';if(win){const s=settle(r);r.score=s.score;r.skill=Math.min(1,s.ratio)}return kind}
function closeAt(r,price,events){
  const ok=qualify(r);finish(r,ok);
  if(!ok){r.state='loss';r.dealt=true}
  events.push({type:ok?'deal':'sellerDeal',price});
  return {state:r,events};
}
// seller's own reaction to being pushed the wrong way
function nudgePrice(r,p,up){
  const cap=r.cfg.start,base=r.price;
  const next=Math.round(base*(1+p));
  r.price=r.mode==='sell'?Math.max(realOf(r),Math.min(cap,next)):Math.max(realOf(r),Math.min(cap,next));
  return r.price!==base;
}

// input: {text} | {accept:true} | {withdraw:true}. tone: respect|neutral|aggressive.
export function evaluateOffer(state,input,tone='respect',over){
  const R=mkRules(over),r=copy(state),events=[];
  const p=r.profile||PROF;
  if(r.state!=='play')return {state:r,events:[{type:'closed'}]};
  const sell=r.mode==='sell';
  if(input.withdraw){finish(r,false);events.push({type:'withdraw'});return {state:r,events}}
  const text=(input.text||'').trim();
  if(!input.accept&&!text){events.push({type:'empty'});return {state:r,events}}
  // insult: most sellers end the round; the smooth talker raises his price instead
  if(insultRegex().test(text)){
    r.turn++;r.log.push({who:'me',text});
    if(p.insult==='raise'){
      nudgePrice(r,0.08,true);r.patience=Math.max(0,r.patience-p.aggr);r.style=0;
      events.push({type:'counter',price:r.price,drop:0,improved:false,repeat:false,serious:false,rude:true});
      if(r.turn>=r.cfg.turns){finish(r,false);events.push({type:'fail'})}
      return {state:r,events};
    }
    r.fight=true;finish(r,false);events.push({type:'insult'});return {state:r,events};
  }
  const n=input.accept?r.price:parseOffer(text);
  const accuse=accuseRegex().test(text);
  if(!input.accept&&!accuse&&(n===null||n<=0)){events.push({type:'unclear'});return {state:r,events}}
  r.previousPrice=r.price;r.turn++;r.log.push({who:'me',text:input.accept?'':text});
  const polite=tone==='respect';
  const repeat=n!==null&&r.last!==null&&(sell?n>=r.last:n<=r.last);
  if(accuse){
    r.log.push({who:'me',text});
    if(p.accuseMode==='end'){finish(r,false);events.push({type:'accuse'});return {state:r,events}}
    r.patience=Math.max(0,r.patience-p.accuse);
    if(p.accuseMode==='hurt')nudgePrice(r,0.05,true);
    if(p.accuseMode==='priceUp')nudgePrice(r,0.08,true);
    if(p.accuseMode==='walkout'&&r.patience<=0){events.push({type:'accuse'});finish(r,false);events.push({type:'fail'});return {state:r,events}}
    events.push({type:'accuse'});
    if(n===null){if(r.patience<=0||r.turn>=r.cfg.turns){finish(r,false);events.push({type:'fail'})}return {state:r,events}}
  }
  if(polite&&!repeat&&n!==null)r.style++;
  // the player's offer meets the seller's current price
  if(input.accept||(n!==null&&(sell?n<=r.price:n>=r.price))){
    const price=r.price;if(n!==null)r.last=n;
    return closeAt(r,price,events);
  }
  const prevBest=r.best;
  let serious=false,improved=false;
  if(n!==null){
    r.last=n;
    improved=better(r,n,prevBest);if(improved)r.best=n;
    serious=ratioOf(r,n)>=p.lowballBelow&&n>R.junkMax;
    if(!serious){r.patience=Math.max(0,r.patience-p.lowball);r.rude++}
    else if(repeat)r.patience=Math.max(0,r.patience-p.repeat);
    else if(tone==='aggressive'){r.patience=Math.max(0,r.patience-p.aggr);r.rude++}
    else r.patience=Math.min(p.start,r.patience+p.regen);
  }
  // character-specific punishment when the player is dismissive
  if(p.rudeLimit&&r.rude>=p.rudeLimit&&(tone==='aggressive'||!serious)){finish(r,false);events.push({type:'fail'});return {state:r,events}}
  if(p.accuseMode==='priceUp'&&!serious)nudgePrice(r,0.05,true);
  // concession: only a serious, improving, respectful offer moves him
  if(n!==null&&improved&&serious&&polite&&tone!=='aggressive'&&r.moves<p.maxMoves){
    const step=r.moves===0?(p.firstStep??p.step):p.step;
    const target=sell?Math.min(n,realOf(r)):Math.max(n,realOf(r));
    const next=r.price+(target-r.price)*step;
    r.price=sell?Math.min(realOf(r),Math.ceil(next)):Math.max(realOf(r),Math.floor(next));
    r.moves++;
    if(sell?r.price>=n:r.price<=n)return closeAt(r,r.price,events);
  }
  events.push({type:'counter',price:r.price,drop:r.previousPrice-r.price,improved,repeat,serious,ratio:n!==null?ratioOf(r,n):null});
  if(r.patience<=0||r.turn>=r.cfg.turns){finish(r,false);events.push({type:'fail'});return {state:r,events}}
  return {state:r,events};
}
// mood ladder: patience cutoffs scaled to each character's starting patience
export function roundMood(r){
  if(!r)return 'calm';if(r.state==='win')return 'happy';if(r.fight)return 'fighting';if(r.state==='loss')return 'angry';
  const top=(r.profile&&r.profile.start)||100,pc=r.patience/top*100;
  if(pc>74)return r.turn?'thinking':'calm';if(pc>50)return 'thinking';if(pc>28)return 'annoyed';return 'angry';
}
// stars from skill ratio: 1 for a win, 2 from 80%, 3 from 95% (plan page rule)
export function starsOf(skill){return skill>=0.95?3:skill>=0.8?2:1}
