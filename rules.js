// Tunable offer rules, approved Dec 4 2026 10:03 PM (as relayed): ratio = player's offer vs the seller's hidden floor.
// ratio >= full  -> full price drop; ratio >= half -> half drop; below half -> no drop.
// Every offer is judged against the best previous offer of the round (only a strictly better offer can move the price).
// Junk offers (absolute 1..junkMax EGP) never move the price.
export const RULES={full:0.80,half:0.60,halfMult:0.5,junkMax:3,
  // patience costs carried from the prototype config (config.json rules)
  lowCost:10,normalCost:4,repeatCost:8,falsePenalty:20,
  // verified-bluff reward (config.json rules.lieBonus): price moves toward the floor once per claim
  lieBonus:0.18};
export function rules(over){return Object.assign({},RULES,over||{})}
