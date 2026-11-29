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