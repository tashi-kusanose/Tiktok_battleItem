// Trusted verification service. No production service-role credential; external API reads use caller JWT.
const uuid=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const jwt=v=>typeof v==="string"&&v.length<=8192&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(v);
export function createHandler({nav,external,serviceKey,fetcher=fetch,origin}){
 const response=(status,body,allow=false)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store","Vary":"Origin",...(allow?{"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS"}:{})}});
 const call=async(base,path,key,token,body)=>{
  const res=await fetcher(base+path,{method:body===undefined?"GET":"POST",headers:{apikey:key,Authorization:"Bearer "+token,...(body===undefined?{}:{"Content-Type":"application/json"})},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:"error",signal:AbortSignal.timeout(8000)});
  if(!res.ok)return {ok:false,status:res.status};
  return {ok:true,data:await res.json()};
 };
 const user=async(cfg,token)=>{const r=await call(cfg.url,"/auth/v1/user",cfg.key,token);return r.ok&&uuid(r.data?.id)&&r.data.is_anonymous!==true?r.data.id:null};
 return async req=>{
  const allow=req.headers.get("origin")===origin;
  if(!allow)return response(403,{error:"ORIGIN_DENIED"});
  if(req.method==="OPTIONS")return response(200,{ok:true},true);
  if(req.method!=="POST")return response(405,{error:"METHOD_NOT_ALLOWED"},true);
  if(!serviceKey)return response(503,{error:"SERVICE_UNAVAILABLE"},true);
  try{
   const token=(req.headers.get("authorization")||"").replace(/^Bearer /i,"");
   if(!jwt(token))return response(401,{error:"LOGIN_REQUIRED"},true);
   const text=await req.text();if(text.length>12000)return response(400,{error:"BAD_REQUEST"},true);
   let b;try{b=JSON.parse(text)}catch{return response(400,{error:"BAD_REQUEST"},true)}
   if(!b||!uuid(b.room)||!uuid(b.challenge)||!Number.isSafeInteger(b.revision)||b.revision<1||!jwt(b.externalAccessToken))return response(400,{error:"BAD_REQUEST"},true);
   const navOwner=await user(nav,token);
   if(!navOwner)return response(401,{error:"LOGIN_REQUIRED"},true);
   const candidate=await call(nav.url,"/rest/v1/rpc/navigator_share_binding_read",nav.key,token,{p_room:b.room});
   const c=candidate.data;
   if(!candidate.ok||!c||c.status!=="pending"&&c.status!=="verified"||c.revision!==b.revision||!uuid(c.profileId)||c.itemPublicRoomId!==null&&(typeof c.itemPublicRoomId!=="string"||!/^[A-Za-z0-9_-]{1,100}$/.test(c.itemPublicRoomId)))return response(409,{error:"REQUEST_CHANGED_OR_FORBIDDEN"},true);
   const externalOwner=await user(external,b.externalAccessToken);
   if(!externalOwner)return response(403,{error:"EXTERNAL_LOGIN_REQUIRED"},true);
   // Exact owner filter is mandatory even though published profiles are readable by others.
   const query=new URLSearchParams({select:"id",id:"eq."+c.profileId,owner_user_id:"eq."+externalOwner,limit:"1"});
   const profile=await call(external.url,"/rest/v1/streamer_profiles?"+query,external.key,b.externalAccessToken);
   if(!profile.ok||!Array.isArray(profile.data)||profile.data.length!==1||profile.data[0].id!==c.profileId)return response(403,{error:"PROFILE_OWNERSHIP_REQUIRED"},true);
   // Existing production RPC verifies owner and paid-v2 entitlement. Select only the public ID.
   if(c.itemPublicRoomId!==null){
    const item=await call(external.url,"/rest/v1/rpc/get_owner_room_state?select=public_room_id",external.key,b.externalAccessToken,{p_public_room_id:c.itemPublicRoomId});
    if(!item.ok||!Array.isArray(item.data)||item.data.length!==1||item.data[0].public_room_id!==c.itemPublicRoomId)return response(403,{error:"ITEM_OWNERSHIP_REQUIRED"},true);
   }
   const result=await call(nav.url,"/rest/v1/rpc/navigator_share_binding_finish",serviceKey,serviceKey,{p_room:b.room,p_nonce:b.challenge,p_navigator_owner:navOwner,p_external_owner:externalOwner,p_profile:c.profileId,p_item:c.itemPublicRoomId,p_expected:b.revision});
   if(!result.ok||result.data?.status!=="verified"||result.data?.revision!==b.revision+1)return response(409,{error:"PROOF_EXPIRED_OR_CHANGED"},true);
   return response(200,{status:"verified",revision:result.data.revision,verifiedAt:result.data.verifiedAt},true);
  }catch{return response(503,{error:"VERIFICATION_UNAVAILABLE"},true)}
 };
}
