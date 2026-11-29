// Phase 4-C: fixed indicators and recorded results; no coin-based progress.
export function summarize(event, rows, filters, observed=null) {
 const integer=n=>Number.isSafeInteger(n)&&n>=0;
 const mul=(a,b)=>integer(a)&&integer(b)&&integer(a*b)?a*b:null;
 const sum=values=>values.every(integer)&&integer(values.reduce((a,b)=>a+b,0))?values.reduce((a,b)=>a+b,0):null;
 const scope=x=>x.audience===filters.audience&&(!x.teamIds.length||x.teamIds.includes(filters.team))&&(!x.phaseIds.length||x.phaseIds.includes(filters.phase));
 const actual=observed!==null;
 const gifts=rows.filter(m=>m.giftId||m.metric==="gift_quantity");
 const seen=new Set();
 const coinParts=gifts.map(m=>{
  const g=event.gifts.find(g=>g.id===m.giftId&&scope(g));
  if(seen.has(m.giftId))return null;
  seen.add(m.giftId);
  if(!g||g.certainty!=="confirmed"||m.certainty!=="confirmed"||m.metric!=="gift_quantity")return null;
  return mul(g.coins,actual?observed(m):m.target>0&&m.limit>0?mul(m.target,m.limit):null);
 });
 const coins=gifts.length?sum(coinParts):null;
 const rewardUnits=["event_pt","support_pt","lottery_pt","vote_ticket","special_ticket"];
 const rewards=Object.fromEntries(rewardUnits.map(unit=>{
  const entries=rows.flatMap(m=>m.rewards.filter(r=>r.unit===unit).map(r=>{
   const clears=m.certainty==="confirmed"&&integer(m.target)&&m.target>0&&integer(m.limit)&&m.limit>0?(actual&&integer(observed(m))?Math.min(m.limit,Math.floor(observed(m)/m.target)):actual?null:m.limit):null;
   return mul(r.amount,clears);
  }));
  return [unit,entries.length===0?0:entries.length===1?entries[0]:null];
 }));
 const rules=event.pointRules.filter(r=>scope(r)&&r.input==="coins"&&r.output==="event_pt");
 const rule=rules[0];
 // v1 cannot establish unconditional eligibility or shared caps. No inferred rate.
 const giftPoints=null;
 return {coins,rewards,giftPoints,totalPoints:null,coinBasis:actual?"recorded_gift_quantity":"fixed_gift_quantity",reasons:[...(coins===null?["ギフト単価・条件・重複を確認してください"]:[]),...(rules.length?["ギフトポイントの適用条件・倍率・上限は要確認"]:["ギフトポイント条件未登録"]),...(Object.values(rewards).some(v=>v===null)?["複数報酬の共有上限・条件は要確認"]:[])]};
}
