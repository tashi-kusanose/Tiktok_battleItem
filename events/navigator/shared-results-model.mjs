import {countKey,filterMissions,getCommentSettings,renderCommentTemplate} from "./tracker-model.mjs";
import {summarize,missionBreakdown} from "./summary-model.mjs";
export function actualScopeKey(f){return JSON.stringify([f.audience,f.team,f.period,f.period==="event"?"event":f.phase,f.period==="day"?f.day:""])}
export function sharedResults(snapshot,f){
 const e=snapshot.event,rows=filterMissions(e,f),counts=Object.create(null);
 for(const c of snapshot.cells)if(Number.isSafeInteger(c.count)&&c.count>=0&&Number.isSafeInteger(c.revision)&&c.revision>0)counts[JSON.stringify(c.key)]=c.count;
 const allowed=["owner","editor"].includes(snapshot.role);
 const record=allowed?(snapshot.actuals||[]).find(r=>JSON.stringify(r.key)===actualScopeKey(f)):null;
 const values=record?.values||{},entry={revision:record?.revision||0,values};
 const observed=m=>counts[countKey(m,f)];
 const aggregate=summarize(e,rows,f,observed,values);
 return {rows,counts,entry,aggregate,details:rows.map(m=>({mission:m,recorded:observed(m)!==undefined,fixed:missionBreakdown(e,m,f),actual:observed(m)!==undefined?missionBreakdown(e,m,f,observed(m),values):null}))};
}
export function sharedComments(snapshot,f,templateId,maxLength){
 const settings=getCommentSettings(snapshot.event),templates=settings.templates.filter(t=>t.enabled);
 const template=templates.find(t=>t.id===templateId)||templates[0]||null;
 const {rows,counts}=sharedResults(snapshot,f);
 const limit=maxLength===80||maxLength===141?maxLength:settings.maxLength;
 const result=template?renderCommentTemplate(snapshot.event,rows,counts,f,template,{maxLength:limit,fanMark:settings.fanMark}):{messages:[],errors:["有効な定期コメントがありません。"]};
 return {templates,template,limit,...result};
}
