// Phase 4-E-1: pure reference contract for shared progress; not an authorization server.
// Real authorization, locking and idempotency must be enforced transactionally by the database.
import {countKey,filterMissions} from "./tracker-model.mjs";
const uuid=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const uint=n=>Number.isSafeInteger(n)&&n>=0;
const MAX_COUNT=999999999;
const fail=code=>{throw Error(code)};
const dayValid=s=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+"T00:00:00Z"))&&new Date(s+"T00:00:00Z").toISOString().slice(0,10)===s;
export function sharedCountKey(event,filters,missionId){
 if(!["creator","viewer"].includes(filters.audience)||!["day","phase","event"].includes(filters.period))fail("BAD_SCOPE");
 if(event.teams.length?!event.teams.some(t=>t.id===filters.team):filters.team!=="")fail("BAD_TEAM");
 if(event.phases.length?!event.phases.some(p=>p.id===filters.phase):filters.phase!=="")fail("BAD_PHASE");
 if(filters.period==="day"&&!dayValid(filters.day))fail("BAD_DAY");
 const m=filterMissions(event,filters).find(m=>m.id===missionId);
 if(!m)fail("BAD_MISSION");
 return countKey(m,filters);
}
export function sharingLinks(base,roomId){
 if(!uuid(roomId))fail("BAD_ROOM");
 const u=new URL(base);if(u.protocol!=="https:"||u.username||u.password)fail("BAD_ORIGIN");
 const link=(path)=>{const url=new URL(path,u.origin);url.searchParams.set("room",roomId);return url.href};
 return {view:link("/progress-view.html"),manage:link("/progress-manage.html")};
}
// A room ID is independent of a creator profile ID and publication ID.
// creatorProfileId is optional for independent use. Binding it is an explicit owner action.
export function emptyRoom({id,publicationId,publicationVersion,creatorProfileId=null,visibility="private"}){
 if(!uuid(id)||!uuid(publicationId)||!uint(publicationVersion)||publicationVersion<1||(creatorProfileId!==null&&!uuid(creatorProfileId))||!["private","public"].includes(visibility))fail("BAD_ROOM");
 return {id,publicationId,publicationVersion,creatorProfileId,visibility,active:true,revision:0,cells:[],receipts:[]};
}
// access is trusted input supplied by a future authenticated server, NEVER by a browser request.
export function applySharedCommand(room,event,access,command){
 if(!room.active||!access?.authenticated||access.roomId!==room.id||!["owner","editor"].includes(access.role)||!uuid(access.actorId))fail("FORBIDDEN");
 if(command.roomId!==room.id||command.publicationVersion!==room.publicationVersion)fail("STALE_PUBLICATION");
 if(!uuid(command.operationId)||!["delta","set","reset"].includes(command.type)||!Array.isArray(command.changes)||!command.changes.length||command.changes.length>500)fail("BAD_COMMAND");
 const changes=command.changes.map(c=>{
  const key=sharedCountKey(event,c.filters,c.missionId);
  if(!Number.isSafeInteger(c.value)||Math.abs(c.value)>MAX_COUNT)fail("BAD_COUNT");
  if(command.type!=="delta"&&(!uint(c.expectedRevision)||c.value<0))fail("BAD_VERSION");
  if(command.type==="reset"&&c.value!==0)fail("BAD_RESET");
  return {key,value:c.value,expectedRevision:command.type==="delta"?null:c.expectedRevision};
 }).sort((a,b)=>a.key<b.key?-1:a.key>b.key?1:0);
 if(new Set(changes.map(c=>c.key)).size!==changes.length)fail("DUPLICATE_KEY");
 if(command.type!=="reset"&&changes.length!==1)fail("BAD_BATCH");
 const signature=JSON.stringify([access.actorId,command.type,changes]);
 const prior=room.receipts.find(r=>r.id===command.operationId);
 if(prior){if(prior.signature!==signature)fail("OPERATION_ID_REUSED");return {room,duplicate:true,revision:prior.revision}}
 const cells=new Map(room.cells.map(c=>[c.key,c]));
 if(!uint(room.revision+1))fail("REVISION_LIMIT");
 const revision=room.revision+1;
 for(const c of changes){
  const old=cells.get(c.key)??{count:0,revision:0};
  if(command.type!=="delta"&&c.expectedRevision!==old.revision)fail("EDIT_CONFLICT");
  const count=command.type==="delta"?old.count+c.value:c.value;
  if(!uint(count)||count>MAX_COUNT)fail("BAD_COUNT");
  cells.set(c.key,{key:c.key,count,revision});
 }
 return {room:{...room,revision,cells:[...cells.values()],receipts:[...room.receipts,{id:command.operationId,signature,revision}]},duplicate:false,revision};
}
// Read model excludes owner IDs, profile binding, operation receipts, private notes and actual coin totals.
// Private room membership is checked by the future server. Public viewing is explicitly opt-in.
export function sharedReadModel(room,access){
 const member=access?.authenticated&&access.roomId===room.id&&["owner","editor","viewer"].includes(access.role);
 if(!room.active||(!member&&room.visibility!=="public"))fail("FORBIDDEN");
 return {roomId:room.id,publicationId:room.publicationId,publicationVersion:room.publicationVersion,revision:room.revision,cells:room.cells.map(c=>({key:c.key,count:c.count,revision:c.revision}))};
}
