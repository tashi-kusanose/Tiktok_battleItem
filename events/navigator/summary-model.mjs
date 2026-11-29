// Phase 4-C: fixed indicators and recorded results; no coin-based progress.
export function summarize(event,rows,filters,observed=null,verified={}){
 const integer=n=>Number.isSafeInteger(n)&&n>=0;
 const positive=n=>integer(n)&&n>0;
 const mul=(a,b)=>integer(a)&&integer(b)&&integer(a*b)?a*b:null;
 const sum=values=>values.every(integer)&&integer(values.reduce((a,b)=>a+b,0))?values.reduce((a,b)=>a+b,0):null;
 const scope=x=>x.audience===filters.audience&&(!x.teamIds.length||x.teamIds.includes(filters.team))&&(!x.phaseIds.length||x.phaseIds.includes(filters.phase));
 const giftScope=x=>(!x.teamIds.length||x.teamIds.includes(filters.team))&&(!x.phaseIds.length||x.phaseIds.includes(filters.phase));
 const actual=observed!==null;
 const gifts=rows.filter(m=>m.giftId||m.metric==="gift_quantity");
 const seen=new Set();
 const coinParts=gifts.map(m=>{
  const g=event.gifts.find(g=>g.id===m.giftId&&giftScope(g));
  if(seen.has(m.giftId))return null;
  seen.add(m.giftId);
  if(!g||g.certainty!=="confirmed"||m.certainty!=="confirmed"||m.metric!=="gift_quantity")return null;
  return mul(g.coins,actual?observed(m):positive(m.target)&&positive(m.limit)?mul(m.target,m.limit):null);
 });
 const coins=gifts.length?sum(coinParts):null;
 const minimums=actual?[]:gifts.filter(m=>["unique_people","person_occurrences"].includes(m.metric)).map(m=>{
  const g=event.gifts.find(g=>g.id===m.giftId&&giftScope(g));
  return {id:m.id,name:m.name,coins:g?.certainty==="confirmed"&&m.certainty==="confirmed"&&positive(m.target)&&positive(m.limit)?mul(g.coins,mul(m.target,m.limit)):null};
 });
 const rewardUnits=["event_pt","support_pt","lottery_pt","vote_ticket","special_ticket"];
 const details=rows.map(m=>({id:m.id,name:m.name,rewards:m.rewards.map(r=>{
  const n=actual?observed(m):null;
  const clears=m.certainty==="confirmed"&&positive(m.target)&&positive(m.limit)?actual?integer(n)?Math.min(m.limit,Math.floor(n/m.target)):null:m.limit:null;
  return {unit:r.unit,amount:mul(r.amount,clears)};
 })}));
 const rewards=Object.fromEntries(rewardUnits.map(unit=>{
  const entries=details.flatMap(m=>m.rewards.filter(r=>r.unit===unit).map(r=>r.amount));
  return [unit,entries.length===0?0:entries.length===1?entries[0]:null];
 }));
 const rules=event.pointRules.filter(r=>scope(r)&&r.input==="coins"&&r.output==="event_pt");
 const rule=rules.length===1?rules[0]:null;
 const simpleRule=rule&&rule.certainty==="confirmed"&&integer(rule.rate)&&rule.cap===null&&!event.multipliers.some(w=>scope(w)&&w.pointRuleIds.includes(rule.id))?rule:null;
 const useRate=!!simpleRule&&verified.rateKey===JSON.stringify(simpleRule);
 const manualGift=integer(verified.giftPoints)?verified.giftPoints:null;
 const manualBonus=integer(verified.bonusPoints)?verified.bonusPoints:null;
 const giftPoints=manualGift!==null?manualGift:useRate?mul(coins,simpleRule.rate):null;
 const bonusPoints=manualBonus!==null?manualBonus:rewards.event_pt;
 const totalPoints=verified.combine===true?sum([giftPoints,bonusPoints]):null;
 return {coins,minimums,rewards,details,giftPoints,bonusPoints,totalPoints,simpleRule:simpleRule?{key:JSON.stringify(simpleRule),rate:simpleRule.rate,note:simpleRule.note}:null,pointBasis:manualGift!==null?"manual":useRate?"verified_rate":"unknown",actualCoins:actual&&integer(verified.actualCoins)?verified.actualCoins:null,reasons:[...(coins===null?["ギフト単価・人数条件・重複・入力状況を確認してください"]:[]),...(giftPoints===null?[rules.length?"ギフトポイントの適用条件・倍率・上限は要確認":"ギフトポイント条件未登録"]:[]),...(Object.values(rewards).some(v=>v===null)?["複数報酬の共有上限・条件は要確認（個別試算は別表示）"]:[]),...(totalPoints===null?["同一ランキング・期間で加算可能と確認した場合のみ合計します"]:[])]};
}

// Per-mission view: fixed full-clear values and separately recorded results.
export function missionBreakdown(event,m,filters=null,observed=null,verified={}){
 const uint=n=>Number.isSafeInteger(n)&&n>=0;
 const pos=n=>uint(n)&&n>0;
 const mul=(a,b)=>uint(a)&&uint(b)&&uint(a*b)?a*b:null;
 const sum=values=>values.every(uint)&&uint(values.reduce((a,b)=>a+b,0))?values.reduce((a,b)=>a+b,0):null;
 const overlap=(a,b)=>!a.length||!b.length||a.some(x=>b.includes(x));
 const applies=x=>x.audience===m.audience&&(filters?(!x.teamIds.length||x.teamIds.includes(filters.team))&&(!x.phaseIds.length||x.phaseIds.includes(filters.phase)):overlap(x.teamIds,m.teamIds)&&overlap(x.phaseIds,m.phaseIds));
 const gift=m.giftId?event.gifts.find(g=>g.id===m.giftId):null;
 const giftInScope=gift&&(filters?(!gift.teamIds.length||gift.teamIds.includes(filters.team))&&(!gift.phaseIds.length||gift.phaseIds.includes(filters.phase)):overlap(gift.teamIds,m.teamIds)&&overlap(gift.phaseIds,m.phaseIds));
 const isGift=!!m.giftId||m.metric==="gift_quantity",minimum=isGift&&["unique_people","person_occurrences"].includes(m.metric);
 const confirmed=m.certainty==="confirmed",target=pos(m.target)&&pos(m.limit)?mul(m.target,m.limit):null;
 const actual=observed!==null;
 const clears=confirmed&&target!==null?(actual&&uint(observed)?Math.min(m.limit,Math.floor(observed/m.target)):actual?null:m.limit):null;
 const count=actual?observed:target;
 const coins=isGift&&confirmed&&giftInScope&&gift?.certainty==="confirmed"&&(m.metric==="gift_quantity"||(!actual&&minimum))?mul(gift.coins,count):null;
 const rewards=m.rewards.map(r=>({unit:r.unit,amount:mul(r.amount,clears)}));
 const referenceRewards=!actual&&m.certainty==="provisional"&&target!==null?m.rewards.map(r=>({unit:r.unit,amount:mul(r.amount,m.limit)})):[];
 const eventRewards=rewards.filter(r=>r.unit==="event_pt");
 const missionPoints=eventRewards.length===1?eventRewards[0].amount:eventRewards.length===0?0:null;
 const rules=event.pointRules.filter(r=>applies(r)&&r.output==="event_pt"&&(isGift?r.input==="coins":m.metric==="likes"?r.input==="likes":r.input==="manual"));
 const relevantOther=event.pointRules.some(r=>applies(r)&&r.output==="event_pt"&&(isGift?["diamonds","manual"].includes(r.input):r.input==="manual"));
 const candidates=rules.filter(r=>r.certainty==="confirmed"&&uint(r.rate)&&r.cap===null&&!event.multipliers.some(w=>applies(w)&&w.pointRuleIds.includes(r.id)));
 const directInput=isGift?(minimum?null:coins):m.metric==="likes"&&confirmed?count:null;
 const scenarios=!actual?candidates.map(r=>({key:JSON.stringify(r),rate:r.rate,note:r.note||"",points:mul(directInput,r.rate),total:sum([mul(directInput,r.rate),missionPoints])})).filter(r=>r.points!==null):[];
 const rule=rules.length===1&&candidates.length===1?candidates[0]:null;
 const direct=rule&&verified.rateKey===JSON.stringify(rule)?mul(directInput,rule.rate):null;
 const noDirect=!isGift&&rules.length===0&&!relevantOther;
 const total=!confirmed?null:noDirect?(eventRewards.length?missionPoints:null):verified.combine===true?sum([direct,missionPoints]):null;
 return {isGift,minimum,gift:gift?.name||null,target,coins,rewards,referenceRewards,missionPoints,direct,total,noDirect,scenarios,confirmed};
}
