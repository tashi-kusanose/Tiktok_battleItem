// Candidate read-only gateway adapter. Inject independently authenticated clients.
// Never copy browser session storage, expose management keys, or use a production service role.
import {projectNativeItems} from "./native-item-read-model.mjs";
const uuid=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const ref=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(v);
const user=async client=>{const r=await client.auth.getUser();const u=r.data?.user;if(r.error||!uuid(u?.id)||u.is_anonymous===true)throw Error("LOGIN_REQUIRED");return u.id};
export function createNativeReadAdapter({navigatorClient,externalClient,store,verifyBinding,now=()=>Date.now()}){
 if(typeof verifyBinding!=="function")throw Error("TRUSTED_BINDING_CHECK_REQUIRED");
 let epoch=0,closed=false;
 const invalidate=()=>{epoch++};
 const read=async room=>{
  if(closed||!uuid(room))throw Error("BAD_CONTEXT");
  const ticket=++epoch;
  const current=()=>{if(closed||ticket!==epoch)throw Error("STALE_REQUEST")};
  const navOwner=await user(navigatorClient);current();
  const access=await store.access(room);current();
  if(access?.role!=="owner")throw Error("OWNER_REQUIRED");
  const b=await store.bindingRead(room);current();
  if(b?.status!=="verified"||!uuid(b.profileId)||!ref(b.itemPublicRoomId)||!Number.isSafeInteger(b.revision)||b.revision<1)throw Error("VERIFIED_ITEM_BINDING_REQUIRED");
  const extOwner=await user(externalClient);current();
  // Required server-side check against current binding, verified external owner, and active room.
  const proof={room,revision:b.revision,profileId:b.profileId,itemPublicRoomId:b.itemPublicRoomId,navigatorOwner:navOwner,externalOwner:extOwner};
  if(await verifyBinding(proof)!==true)throw Error("BINDING_REVALIDATION_FAILED");current();
  const p=await externalClient.from("streamer_profiles").select("id").eq("id",b.profileId).eq("owner_user_id",extOwner).maybeSingle();current();
  if(p.error||p.data?.id!==b.profileId)throw Error("PROFILE_OWNERSHIP_REQUIRED");
  const r=await externalClient.rpc("get_owner_room_state",{p_public_room_id:b.itemPublicRoomId}).select("public_room_id,state_data,updated_at");current();
  if(r.error||!Array.isArray(r.data)||r.data.length!==1)throw Error("ITEM_ACCESS_REQUIRED");
  const result=projectNativeItems(r.data[0],b.itemPublicRoomId,{now:now()});
  // Do not deliver if identity, binding, room access or eligibility was revoked while loading.
  if(await user(navigatorClient)!==navOwner||await user(externalClient)!==extOwner)throw Error("SESSION_CHANGED");current();
  if(await verifyBinding(proof)!==true)throw Error("BINDING_REVALIDATION_FAILED");current();
  return result;
 };
 return Object.freeze({read,invalidate,close(){closed=true;invalidate()}});
}
// Not wired into connected UI: trusted verifier and separate real sessions must be integrated and tested first.
