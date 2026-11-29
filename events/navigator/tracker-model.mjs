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

// Phase 4-D: copy-ready, length-bounded, count-only comments.
export function commentMessages(event,rows,counts,filters,{kind="remaining",maxLength=80,missionId="",includeTitle=true}={}){
 const max=maxLength===141?141:80;
 const clean=s=>String(s??"").replace(/[\r\n\t]+/g," ").trim();
 const unsafe=s=>/コイン|coin|課金|購入|投げて|投げよう|円|¥|￥/iu.test(s);
 const shorten=(s,n)=>{let out="";for(const c of s){if(out.length+c.length>n-1)return out+"…";out+=c}return out};
 const names={gift_quantity:"ギフト個数",unique_people:"人数",person_occurrences:"延べ人数",likes:"Tap",follows:"フォロー",minutes:"配信時間",visits:"訪問",comments:"コメント",manual:"ミッション"};
 const units={gift_quantity:"個",unique_people:"人",person_occurrences:"人（延べ）",likes:"回",follows:"件",minutes:"分",visits:"回",comments:"件",manual:"回"};
 const rawTitle=clean(event.title),title=includeTitle&&rawTitle&&!unsafe(rawTitle)?shorten(rawTitle,22):"イベント";
 if(kind==="intro")return [title+"参加中！初見さんも気軽にコメント・Tapで楽しんでください♪"];
 if(kind==="thanks")return ["応援・コメントありがとうございます！一緒にイベントを楽しみましょう♪"];
 const prefix=title+(kind==="done"?"｜達成":"｜ミッション状況");
 const selected=rows.filter(m=>!missionId||m.id===missionId);
 const entries=[];
 for(const m of selected){
  const k=countKey(m,filters),recorded=Object.hasOwn(counts,k)&&Number.isSafeInteger(counts[k])&&counts[k]>=0;
  const p=progress(m,recorded?counts[k]:0),name=clean(m.name),gift=event.gifts.find(g=>g.id===m.giftId);
  let label=gift?clean(gift.name)+(m.metric==="unique_people"?"（人数）":m.metric==="person_occurrences"?"（延べ人数）":""):name;
  if(!label||unsafe(label))label=(names[m.metric]||"ミッション")+" "+(rows.indexOf(m)+1);
  if(kind==="done"&&(!recorded||p.remaining!==0||p.provisional))continue;
  if(kind==="remaining"&&recorded&&p.remaining===0&&!p.provisional)continue;
  const suffix=kind==="done"?"達成！":!recorded?"未記録":p.remaining===null?"上限未確定":p.remaining===0?"達成相当（暫定）":"残り"+p.remaining.toLocaleString("ja-JP")+(units[m.metric]||"")+(p.provisional?"（暫定）":"");
  const available=max-prefix.length-1-1-suffix.length;
  entries.push(shorten(label,Math.max(1,available))+"："+suffix);
 }
 if(!entries.length)return [kind==="done"?"確認済みの達成ミッションはありません。":"表示対象の未達成ミッションはありません。"];
 const messages=[];let current=prefix;
 for(const entry of entries){if(current.length+1+entry.length>max){messages.push(current);current=prefix}current+="｜"+entry}
 if(current!==prefix)messages.push(current);
 return messages;
}
