import {countKey,jstDay,progress} from "./tracker-model.mjs";
import {sharedResults,sharedComments,actualScopeKey} from "./shared-results-model.mjs";
import {creatorContext,integrationModel} from "./home-integration.mjs";
export const ITEM_TYPES=Object.freeze([["glove","🥊","グローブ"],["secretGlove","🟡","シークレットグローブ"],["booster2","⚡","2位ブースター"],["booster3","⚡","3位ブースター"],["mist","☁️","ミスト"],["timer","⏱️","タイマー"],["hammer","🔨","ハンマー"],["songRush","🎵","ソングラッシュ"]].map(([key,icon,name])=>Object.freeze({key,icon,name})));
export const TABS=Object.freeze(["items","progress","comments","actual"]);
const clone=v=>JSON.parse(JSON.stringify(v));
const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const int=(v,max=999999999)=>Number.isSafeInteger(v)&&v>=0&&v<=max;
const fixture=()=>({title:"【架空】ウィンターLIVE",teams:[],phases:[{id:"main",name:"検証期間"}],gifts:[{id:"gift",name:"テストギフト",coins:10,certainty:"confirmed",teamIds:[],phaseIds:[]}],missions:[
 {id:"gift-m",name:"テストギフト",giftId:"gift",metric:"gift_quantity",target:10,limit:2,audience:"creator",period:"day",teamIds:[],phaseIds:[],certainty:"confirmed",rewards:[{unit:"event_pt",amount:50}]},
 {id:"tap-m",name:"テストTap",giftId:null,metric:"likes",target:100,limit:1,audience:"creator",period:"day",teamIds:[],phaseIds:[],certainty:"confirmed",rewards:[{unit:"event_pt",amount:100}]}
],pointRules:[],multipliers:[],presentation:{comments:{maxLength:80,fanMark:"",templates:[{id:"remaining",category:"進捗",name:"残りミッション",kind:"remaining",enabled:true,text:"【テスト】{残りミッション}"},{id:"done",category:"達成",name:"達成報告",kind:"done",enabled:true,text:"【テスト】{ミッション名}達成！"},{id:"intro",category:"案内",name:"初見さん",kind:"static",enabled:true,text:"【テスト】初見さんいらっしゃい！"}]}}});
// Mock-only provider: no network, no localStorage, no production permissions.
export function createDemoProvider({day=jstDay(),now=()=>Date.now()}={}){
 const f={audience:"creator",period:"day",team:"",phase:"main",day};
 const make=(n,name,amount)=>{const event=fixture(),room={id:id(n+20),active:true,display_name:event.title},context=creatorContext({id:id(n),owner_user_id:id(n+10),display_name:name},id(n+10)),binding={profileId:id(n),status:"verified",itemPublicRoomId:id(n+40)};
 const itemCounts=(g,b)=>Object.fromEntries(ITEM_TYPES.map(x=>[x.key,x.key==="glove"?g:x.key==="booster2"?b:0]));
 return {context,room,binding,revision:1,event,cells:[{key:JSON.parse(countKey(event.missions[0],f)),count:amount,revision:1}],actuals:[],people:[{id:"a",name:"テストA",counts:itemCounts(2,1)},{id:"b",name:"テストB",counts:itemCounts(1,2)}]};};
 const rooms=new Map([["a",make(1,"テスト配信者 A",5)],["b",make(2,"テスト配信者 B",0)]]);
 function get(key){const r=rooms.get(key);if(!r)throw Error("UNKNOWN_ROOM");return r}
 function write(key,mode,fn){if(mode!=="manage")throw Error("READ_ONLY");const r=get(key);fn(r);r.revision++;return read(key,mode)}
 function read(key,mode){
  if(!["manage","view"].includes(mode))throw Error("BAD_MODE");
  const r=get(key),model=integrationModel(r.context,r.room,r.binding);
  return clone({context:r.context,model,room:r.room,filters:f,people:r.people,snapshot:{role:mode==="manage"?"owner":"viewer",event:r.event,publication_version:1,revision:r.revision,cells:r.cells,actuals:mode==="manage"?r.actuals:[]},updatedAt:now()});
 }
 function changeItem(key,mode,personId,item,delta){return write(key,mode,r=>{if(!ITEM_TYPES.some(x=>x.key===item)||!Number.isSafeInteger(delta)||Math.abs(delta)>999)throw Error("BAD_ITEM");const p=r.people.find(p=>p.id===personId);if(!p||!int(p.counts[item]+delta,999))throw Error("BAD_COUNT");p.counts[item]+=delta;r.people=r.people.filter(p=>Object.values(p.counts).some(v=>v>0))})}
 function addPerson(key,mode,name,item){return write(key,mode,r=>{name=String(name??"").trim();if(!name||name.length>40||r.people.length>=100||!ITEM_TYPES.some(x=>x.key===item))throw Error("BAD_HOLDER");if(r.people.some(p=>p.name===name))throw Error("DUPLICATE_HOLDER");r.people.push({id:"p-"+(r.revision+1),name,counts:Object.fromEntries(ITEM_TYPES.map(x=>[x.key,x.key===item?1:0]))})})}
 function changeMission(key,mode,missionId,value,type="delta"){return write(key,mode,r=>{const m=r.event.missions.find(m=>m.id===missionId);if(!m||!Number.isSafeInteger(value)||!["delta","set"].includes(type))throw Error("BAD_MISSION");const k=countKey(m,f),c=r.cells.find(c=>JSON.stringify(c.key)===k),n=type==="delta"?(c?.count||0)+value:value;if(!int(n))throw Error("BAD_COUNT");if(c){c.count=n;c.revision=r.revision+1}else r.cells.push({key:JSON.parse(k),count:n,revision:r.revision+1})})}
 function setActual(key,mode,field,value){return write(key,mode,r=>{if(!["actualCoins","giftPoints","bonusPoints","combine"].includes(field)||field==="combine"&&typeof value!=="boolean"||field!=="combine"&&value!==null&&!int(value,999999999999))throw Error("BAD_ACTUAL");let record=r.actuals.find(a=>JSON.stringify(a.key)===actualScopeKey(f));const old=record?.values||{};if(field==="combine"&&value&&(!int(old.giftPoints,999999999999)||!int(old.bonusPoints,999999999999)))throw Error("COMBINE_REQUIRES_POINTS");if(!record){record={key:JSON.parse(actualScopeKey(f)),values:{},revision:r.revision+1};r.actuals.push(record)}if(value===null)delete record.values[field];else record.values[field]=value;if(["giftPoints","bonusPoints"].includes(field))delete record.values.combine;record.revision=r.revision+1})}
 return Object.freeze({read,changeItem,addPerson,changeMission,setActual});
}
export function controlProjection(data,templateId,maxLength){
 const r=sharedResults(data.snapshot,data.filters),comment=sharedComments(data.snapshot,data.filters,templateId,maxLength);
 const totals=Object.fromEntries(ITEM_TYPES.map(x=>[x.key,data.people.reduce((n,p)=>n+p.counts[x.key],0)]));
 const missions=r.details.map(d=>{const c=data.snapshot.cells.find(c=>JSON.stringify(c.key)===countKey(d.mission,data.filters));return {...d,count:c?.count??0,progress:progress(d.mission,c?.count??0)}});
 return {totals,missions,comment,actual:r.aggregate,record:r.entry.values,holders:data.people.length};
}
