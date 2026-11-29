export function progress(m,count){
 const valid=n=>Number.isSafeInteger(n)&&n>0;
 const target=valid(m.target)?m.target:null,limit=valid(m.limit)?m.limit:null;
 const total=target&&limit&&Number.isSafeInteger(target*limit)?target*limit:null;
 const clears=target?Math.min(limit??Infinity,Math.floor(count/target)):null;
 const remaining=total===null?null:Math.max(0,total-count);
 const rewards=m.rewards.map(r=>({unit:r.unit,amount:clears!==null&&Number.isSafeInteger(r.amount)&&r.amount>=0&&Number.isSafeInteger(r.amount*clears)?r.amount*clears:null,maximum:total!==null&&Number.isSafeInteger(r.amount)&&Number.isSafeInteger(r.amount*limit)?r.amount*limit:null}));
 return {target,limit,total,clears,remaining,rewards,provisional:m.certainty!=="confirmed"};
}
export function jstDay(date=new Date()){return new Date(date.getTime()+9*3600000).toISOString().slice(0,10)}
export function filterMissions(event,filters){return event.missions.filter(m=>m.audience===filters.audience&&m.period===filters.period&&(!m.teamIds.length||m.teamIds.includes(filters.team))&&(!m.phaseIds.length||m.phaseIds.includes(filters.phase)))}
export function countKey(m,filters){return JSON.stringify([m.id,m.metric,m.target,m.limit,m.audience,m.period,m.teamIds,m.phaseIds,filters.team,m.period==="event"?"event":filters.phase,m.period==="day"?filters.day:""])}
export function copyRemaining(rows,counts,filters){
 const units={gift_quantity:"個",unique_people:"人",person_occurrences:"人（延べ）",likes:"いいね",follows:"件",minutes:"分",visits:"回",comments:"件",manual:"回"};
 return rows.map(m=>{const p=progress(m,counts[countKey(m,filters)]||0);return p.remaining===null?m.name+"：全達成数未確定（現在"+(counts[countKey(m,filters)]||0)+(units[m.metric]||"")+"）":p.remaining===0?m.name+"：達成"+(p.provisional?"（暫定）":""):m.name+"：残り"+p.remaining.toLocaleString("ja-JP")+(units[m.metric]||"")+(p.provisional?"（暫定）":"")}).join("｜");
}
export function remainingGiftCost(m,gift,count){
 const p=progress(m,count),metric=m.metric;
 if(!["gift_quantity","unique_people","person_occurrences"].includes(metric))return {kind:"not-gift"};
 if(!gift||gift.id!==m.giftId)return {kind:"unknown-gift",remaining:p.remaining};
 if(p.remaining===null)return {kind:"unknown-target",remaining:null,giftId:gift.id};
 if(p.remaining===0)return {kind:"done",remaining:0,coins:0,giftId:gift.id,provisional:p.provisional};
 if(!Number.isSafeInteger(gift.coins)||gift.coins<0)return {kind:"unknown-price",remaining:p.remaining,giftId:gift.id};
 const coins=p.remaining*gift.coins;
 if(!Number.isSafeInteger(coins))return {kind:"overflow",remaining:p.remaining,giftId:gift.id};
 return {kind:metric==="gift_quantity"?"quantity":"minimum",remaining:p.remaining,coins,giftId:gift.id,unitPrice:gift.coins,provisional:p.provisional||gift.certainty!=="confirmed"};
}
export function giftCostSummary(event,rows,counts,filters){
 const gifts=new Map(event.gifts.map(g=>[g.id,g]));
 const entries=rows.map(m=>({mission:m,gift:gifts.get(m.giftId),cost:remainingGiftCost(m,gifts.get(m.giftId),counts[countKey(m,filters)]||0)})).filter(e=>e.cost.kind!=="not-gift");
 const used=new Map();for(const e of entries){if(e.cost.kind==="done"||!e.mission.giftId)continue;used.set(e.mission.giftId,(used.get(e.mission.giftId)||0)+1)}
 const overlaps=[...used].filter(([id,n])=>n>1).map(([id])=>id);
 let subtotal=0,known=0,unknown=0,minimum=false,provisional=false,overflow=false;
 for(const e of entries){const c=e.cost;if(!["quantity","minimum","done"].includes(c.kind)){unknown++;continue}known++;minimum=minimum||c.kind==="minimum";provisional=provisional||Boolean(c.provisional);const next=subtotal+c.coins;if(!Number.isSafeInteger(next)){overflow=true;continue}subtotal=next}
 return {entries,subtotal:overflow?null:subtotal,known,unknown,minimum,provisional,overlaps,nonGift:rows.length-entries.length,complete:entries.length>0&&unknown===0&&!overflow&&overlaps.length===0};
}