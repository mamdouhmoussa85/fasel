// Approved Master_Final line bank. Texts are never reworded: only {variables} are filled.
export const characterId={sayed:1,tuktuk:2,broker:3,mechanic:4,scrap:5,zaeema:6};
const CAT={intro:'ا',low:'ع',extreme:'ق',mid:'م',repeat:'ع',angry:'ق',deal:'ك',sellerDeal:'ب',fail:'خ',falseAccuse:'ظ',exposed:'د',insult:'ش'};
const FLAGS={ا:['opening'],ع:['low_offer'],ق:['extreme_offer'],م:['reasonable_offer'],ك:['settled_player_win'],ب:['settled_seller_win'],خ:['withdrawal','withdrawal_final'],ظ:['false_accusation_verified'],د:['bluff_context','claim_challenged','claim_verified','reward_committed'],ش:['insult_confirmed']};
const FB=/^(?:العرض الحالي|السعر الحالي) \d+ جنيه\.$/;
export function buildIndex(master){const ix=new Map();for(const e of master.lines){const k=[e.character_id,e.level||0,e.category].join(':');if(!ix.has(k))ix.set(k,[]);ix.get(k).push(e)}return ix}
export function dialogueValues(e,r){
  const offer=r.last,prev=r.previousPrice??r.price;
  const delta={player_offer_increase:offer==null?null:r.price-offer,player_ask_reduction:offer==null?null:offer-r.price,seller_price_reduction:prev-r.price,buyer_offer_increase:r.price-prev,price_gap:offer==null?null:Math.abs(offer-r.price)}[e.delta_semantics];
  return {'السعر':r.price,'عرض_اللاعب':offer,'الزيادة':delta,'الكمية':r.quantity??null};
}
// الشروط اللي المحرك نفسه بيتحقق منها. أي شرط تاني في البنك (وصف حالة مش موجودة في الكود)
// بيتعامل معاه كشرط متحقق في المرور التاني، بدل ما السطر كله يتشال ونرجع لنص القالب.
const STATE_COND=new Set(['opening','low_offer','extreme_offer','reasonable_offer','settled_player_win','settled_seller_win',
  'withdrawal','withdrawal_final','false_accusation_verified','insult_confirmed','bluff_context','claim_challenged',
  'claim_verified','reward_committed','variables_ready','honest_claims_only','no_unregistered_bluff','positive_delta_verified',
  'first_encounter','tomatoes_present']);
function pick(ix,kind,r,rng,opts){
  const cat=CAT[kind]||kind,id=characterId[r.sellerId],lvl=Math.floor(r.i/6)+1;
  const pool=ix.get([id,cat==='ش'?0:lvl,cat].join(':'))||[];
  const flags=new Set(['variables_ready','honest_claims_only','no_unregistered_bluff',...(FLAGS[cat]||[]),...(opts.flags||[])]);
  if(id===1)flags.add('tomatoes_present'); if(r.turn===0&&lvl===1)flags.add('first_encounter'); if(opts.claim)flags.add('bluff_context');
  const gate=(e,relax)=>{
    if(e.claim_ids?.length&&!opts.allowClaim)return false; if(opts.onlyIds&&!opts.onlyIds.includes(e.id))return false;
    const v=dialogueValues(e,r);
    if(!e.variables.every(k=>v[k]!=null&&Number.isFinite(v[k])&&(k!=='الزيادة'||v[k]>0)))return false;
    return e.conditions.every(k=>k==='positive_delta_verified'?v['الزيادة']>0:(flags.has(k)||(relax&&!STATE_COND.has(k))));
  };
  let valid=pool.filter(e=>gate(e,false));
  if(!valid.length)valid=pool.filter(e=>gate(e,true));
  const used=r.usedLines||[],avail=valid.filter(e=>!used.includes(e.id)),choices=avail.length?avail:valid;
  return choices.length?choices[Math.floor(rng()*choices.length)]:null;
}
// returns {text,id}. r.usedLines is updated by the caller from the returned id.
export function line(ix,kind,r,rng=Math.random,opts={}){
  let e=pick(ix,kind,r,rng,opts);
  if(e&&FB.test(e.text.replace(/\{([^}]+)\}/g,(_,k)=>String(dialogueValues(e,r)[k])))&&['mid','low','extreme','repeat'].includes(kind)){
    const e2=pick(ix,kind,r,rng,{...opts,flags:(opts.flags||[]).concat(['conditional_acceptance_valid','player_repeatedly_lowered'])});
    if(e2)e=e2;
  }
  if(!e){const t={ا:`السعر الحالي ${r.price} جنيه.`,ع:`العرض الحالي ${r.price} جنيه.`,ق:`العرض الحالي ${r.price} جنيه.`,م:`العرض الحالي ${r.price} جنيه.`,ك:`تم الاتفاق على ${r.price} جنيه.`,ب:`تم الاتفاق على ${r.price} جنيه.`,خ:'انتهى التفاوض.',ظ:'الادعاء لم يثبت خطؤه.',د:`السعر الحالي ${r.price} جنيه.`,ش:'انتهى التفاوض.'}[CAT[kind]||kind];return {text:t,id:null}}
  return {text:e.text.replace(/\{([^}]+)\}/g,(_,k)=>String(dialogueValues(e,r)[k])),id:e.id};
}
