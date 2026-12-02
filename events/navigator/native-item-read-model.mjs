import {ITEM_TYPES} from "./control-center-model.mjs";
// Read-only projection of the native item state. Never serializes a replacement state or mutates source.
export function projectNativeItems(row,expectedRoom,{now=Date.now()}={}){
 if(typeof expectedRoom!=="string"||!/^[A-Za-z0-9_-]{1,100}$/.test(expectedRoom)||row?.public_room_id!==expectedRoom||!Array.isArray(row.state_data)||!Number.isFinite(now))throw Error("INVALID_ITEM_SNAPSHOT");
 const seen=new Set(),people=[];
 for(const [index,p] of row.state_data.entries()){
  if(!p||typeof p.id!=="string"||!p.id||seen.has(p.id)||typeof p.name!=="string"||!p.counts||typeof p.counts!=="object")throw Error("INVALID_HOLDER");
  seen.add(p.id);const counts={},expiry={},untracked={};
  for(const {key} of ITEM_TYPES){
   const n=p.counts[key]??0,raw=p.expirations?.[key]??[];
   if(!Number.isSafeInteger(n)||n<0||!Array.isArray(raw)||raw.some(x=>!Number.isFinite(x)||x<=0)||raw.length>n)throw Error("INVALID_ITEM_COUNT_OR_EXPIRY");
   const active=raw.filter(x=>x>now).sort((a,b)=>a-b);
   counts[key]=Math.max(0,n-(raw.length-active.length));expiry[key]=active[0]??null;untracked[key]=n-raw.length;
  }
  if(Object.values(counts).some(n=>n>0))people.push({id:p.id,name:p.name,counts,expiry,untracked,index});
 }
 people.sort((a,b)=>(a.expiry.glove??Infinity)===(b.expiry.glove??Infinity)?a.index-b.index:(a.expiry.glove??Infinity)-(b.expiry.glove??Infinity));
 const holders=people.map(({index,...p})=>p),totals=Object.fromEntries(ITEM_TYPES.map(({key})=>[key,holders.reduce((n,p)=>n+p.counts[key],0)]));
 if(Object.values(totals).some(n=>!Number.isSafeInteger(n)))throw Error("INVALID_TOTAL");
 return {roomId:expectedRoom,updatedAt:typeof row.updated_at==="string"?row.updated_at:null,holders,totals,readOnly:true};
}
export function remainingNativeTime(expiresAt,now=Date.now()){
 if(!Number.isFinite(expiresAt)||!Number.isFinite(now)||expiresAt<=now)return null;
 const hours=Math.ceil((expiresAt-now)/3600000);return Math.floor(hours/24)+"日"+hours%24+"時間";
}
// Existing production writer replaces the full room snapshot without expected revision.
// No write adapter is exported. A read-before-write check alone cannot prevent concurrent overwrite.
