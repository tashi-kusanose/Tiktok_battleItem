// Phase 4-G: UI-independent contract. No network, auth storage, or permission grants.
export const CONTRACT_VERSION=1;
const uuid=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const itemRef=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(v);
const navOrigin="https://kazz-event-navigator-dev.vercel.app";
const safeName=(v,fallback)=>typeof v==="string"&&v.trim()?v.trim().slice(0,120):fallback;
// Inputs are projections of already authenticated, independently authorized results.
// Do not use this presentation model as an authorization decision.
export function creatorContext(profile,sessionUserId){
 if(!uuid(profile?.id)||!uuid(sessionUserId)||profile.owner_user_id!==sessionUserId)throw Error("PROFILE_OWNER_REQUIRED");
 return {version:CONTRACT_VERSION,profileId:profile.id,displayName:safeName(profile.display_name,"配信者")};
}
export function integrationModel(context,room,binding){
 if(context?.version!==CONTRACT_VERSION||!uuid(context.profileId)||!uuid(room?.id)||typeof room.active!=="boolean")throw Error("BAD_CONTEXT");
 const same=binding?.profileId===context.profileId;
 const status=!room.active?"stopped":!binding?"standalone":!same?"different_profile":binding.status==="verified"?"verified":binding.status==="pending"?"pending":binding.status==="cancelled"?"cancelled":"unavailable";
 // Even verified mappings only identify targets; destination validates session + permission again.
 const available=status==="verified";
 const event=available?{roomId:room.id,viewUrl:navOrigin+"/progress-view.html?room="+encodeURIComponent(room.id),manageUrl:navOrigin+"/progress-manage.html?room="+encodeURIComponent(room.id)}:null;
 return {version:CONTRACT_VERSION,profileId:context.profileId,displayName:safeName(context.displayName,"配信者"),roomName:safeName(room.display_name,"イベント進捗"),status,event,item:available&&itemRef(binding.itemPublicRoomId)?{publicRoomId:binding.itemPublicRoomId}:null};
}
// Home CONTENT supports custom tool type; no admin URL or token can be written as a public card.
// Default hidden. Explicit owner consent and a fresh verified mapping are required before any home-side write.
export function homeContentCandidate(model,{consent=false,visible=false,sortOrder=0}={}){
 if(!consent||model?.version!==CONTRACT_VERSION||model.status!=="verified"||!uuid(model.profileId)||!uuid(model.event?.roomId))throw Error("VERIFIED_LINK_REQUIRED");
 const expected=navOrigin+"/progress-view.html?room="+encodeURIComponent(model.event.roomId);
 if(model.event.viewUrl!==expected)throw Error("BAD_VIEW_URL");
 if(!Number.isInteger(sortOrder)||sortOrder<0||sortOrder>9999)throw Error("BAD_SORT_ORDER");
 return {streamer_id:model.profileId,tool_type:"custom",title:"イベント進捗管理",description:"共有イベントの進捗閲覧（ログイン・閲覧権限が必要）",target_url:expected,icon_key:"",sort_order:sortOrder,is_visible:visible===true};
}
