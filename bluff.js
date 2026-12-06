// فحص الدليل وبلوف البياعين — ported unchanged from the approved single-file game.
// Claim, evidence and response texts come from master.json verbatim; never reword them here.
import {characterId,line,dialogueValues} from './lines.js';
import {rules} from './rules.js';

// Returns the bluff line to show, or null. Sets R.claim/R.lieUsed exactly like the old game.
export function activateBluff(R,ctx,phase){
  if(R.lieUsed)return null;
  const id=characterId[R.sellerId],lvl=Math.floor(R.i/6)+1;
  const claims=ctx.master.bluff_registry.filter(c=>c.character_id===id&&c.level===lvl&&c.phase===phase);
  if(!claims.length)return null;
  const claim=claims[0],entry=ctx.master.lines.find(e=>e.id===claim.line_id);
  if(!entry)return null;
  const v=dialogueValues(entry,R);
  if(!entry.variables.every(k=>v[k]!=null&&Number.isFinite(v[k])))return null;
  R.claim=claims.filter(c=>c.line_id===claim.line_id);
  R.lieUsed=true;
  return entry.text.replace(/\{([^}]+)\}/g,(_,k)=>String(v[k]));
}

// واجه البياع بالدليل: price moves toward the floor by lieBonus, style +1, claim consumed.
// Returns the exposed response line to show, or null.
export function proveClaim(R,ctx,claimId,rng=Math.random){
  if(R.state!=='play')return null;
  const c=R.claim?.find(x=>x.claim_id===claimId);if(!c)return null;
  R.previousPrice=R.price;
  R.price=Math.round(R.price+(R.cfg.floor-R.price)*(rules().lieBonus??.35));
  R.style++;
  R.claim=R.claim.filter(x=>x.claim_id!==claimId);if(!R.claim.length)R.claim=null;
  R.evidenceOpen=false;
  const o=line(ctx.ix,'exposed',R,rng,{claim:true,onlyIds:c.response_ids,flags:['claim_verified','reward_committed']});
  return o.text;
}
