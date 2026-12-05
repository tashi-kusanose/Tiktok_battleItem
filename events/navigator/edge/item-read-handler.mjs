// Read-only edge gateway. No external service role, no state writes, no viewer token returned.
const uuid=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const jwt=v=>typeof v==="string"&&v.length<=8192&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(v);
const ref=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(v);
export function createItemReadHandler({nav,external,serviceKey,project,origin,fetcher=fetch}){
 const respond=(status,body,allowed=true)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store","Vary":"Origin",...(allowed?{"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS"}:{})}});
 async function call(cfg,token,path,body,key=cfg.key){
  const r=await fetcher(cfg.url+path,{method:body===undefined?"GET":"POST",headers:{apikey:key,Authorization:"Bearer "+token,...(body===undefined?{}:{"Content-Type":"application/json"})},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:"error",signal:AbortSignal.timeout(8000)});
  return r.ok?await r.json():null;
 }
 const user=async(cfg,token)=>{const u=await call(cfg,token,"/auth/v1/user");return uuid(u?.id)&&u.is_anonymous!==true?u.id:null};
 return async req=>{
  if(req.headers.get("origin")!==origin)return respond(403,{error:"ORIGIN_DENIED"},false);
  if(req.method==="OPTIONS")return respond(200,{ok:true});
  if(req.method!=="POST")return respond(405,{error:"METHOD_NOT_ALLOWED"});
  if(!serviceKey||typeof project!=="function")return respond(503,{error:"UNAVAILABLE"});
  try{
   const token=(req.headers.get("authorization")||"").replace(/^Bearer /i,"");
   if(!jwt(token))return respond(401,{error:"LOGIN_REQUIRED"});
   const raw=await req.text();if(raw.length>10000)return respond(400,{error:"BAD_REQUEST"});
   let b;try{b=JSON.parse(raw)}catch{return respond(400,{error:"BAD_REQUEST"})}
   if(!uuid(b?.room)||!jwt(b?.externalAccessToken)||Object.keys(b).some(k=>!["room","externalAccessToken"].includes(k)))return respond(400,{error:"BAD_REQUEST"});
   const own=await user(nav,token);if(!own)return respond(401,{error:"LOGIN_REQUIRED"});
   const ext=await user(external,b.externalAccessToken);if(!ext)return respond(403,{error:"EXTERNAL_LOGIN_REQUIRED"});
   const c=await call(nav,token,"/rest/v1/rpc/navigator_share_binding_read",{p_room:b.room});
   if(c?.status!=="verified"||!uuid(c.profileId)||!ref(c.itemPublicRoomId)||!Number.isSafeInteger(c.revision)||c.revision<1)return respond(403,{error:"VERIFIED_BINDING_REQUIRED"});
   const proof={p_room:b.room,p_revision:c.revision,p_profile:c.profileId,p_item:c.itemPublicRoomId,p_navigator_owner:own,p_external_owner:ext};
   const checked=()=>call(nav,serviceKey,"/rest/v1/rpc/navigator_share_binding_check",proof,serviceKey);
   if(await checked()!==true)return respond(403,{error:"BINDING_REVOKED"});
   const p=await call(external,b.externalAccessToken,"/rest/v1/streamer_profiles?select=id&id=eq."+c.profileId+"&owner_user_id=eq."+ext+"&limit=1");
   if(!Array.isArray(p)||p.length!==1||p[0].id!==c.profileId)return respond(403,{error:"PROFILE_OWNERSHIP_REQUIRED"});
   const rows=await call(external,b.externalAccessToken,"/rest/v1/rpc/get_owner_room_state?select=public_room_id,state_data,updated_at",{p_public_room_id:c.itemPublicRoomId});
   if(!Array.isArray(rows)||rows.length!==1||rows[0].public_room_id!==c.itemPublicRoomId)return respond(403,{error:"ITEM_ACCESS_REQUIRED"});
   const result=project(rows[0],c.itemPublicRoomId);
   if(await checked()!==true)return respond(403,{error:"BINDING_REVOKED"});
   return respond(200,{snapshot:result,bindingRevision:c.revision});
  }catch{return respond(503,{error:"READ_UNAVAILABLE"})}
 };
}
