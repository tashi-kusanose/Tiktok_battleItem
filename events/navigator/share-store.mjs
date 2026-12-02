import {sharingLinks} from "./shared-progress-model.mjs";
const uuid=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const columns="id,publication_id,publication_version,display_name,active,visibility,revision,created_at";
export function createShareStore(client){
 const unwrap=r=>{if(r.error)throw Error("共有管理に失敗しました（"+(r.error.code||"接続エラー")+"）。");return r.data};
 const id=v=>{if(!uuid(v))throw Error("IDの形式を確認してください。");return v};
 const rpc=async(name,args)=>unwrap(await client.rpc(name,args));
 return {
  async list(publicationId){return unwrap(await client.from("navigator_share_rooms").select(columns).eq("publication_id",id(publicationId)).order("created_at",{ascending:true}))||[]},
  async create(publicationId,name){if(typeof name!=="string"||!name.trim()||name.trim().length>80)throw Error("グループ名は1～80文字です。");return id(await rpc("navigator_share_create_room",{p_publication:id(publicationId),p_name:name.trim()}))},
  async members(room){return unwrap(await client.from("navigator_share_members").select("room_id,user_id,role,created_at").eq("room_id",id(room)).order("created_at",{ascending:true}))||[]},
  async setMember(room,user,role){if(role!==null&&!["editor","viewer"].includes(role))throw Error("権限が不正です。");await rpc("navigator_share_set_member",{p_room:id(room),p_user:id(user),p_role:role})},
  async stop(room){await rpc("navigator_share_stop_room",{p_room:id(room)})},
  async access(room){return await rpc("navigator_share_room_access",{p_room:id(room)})},
  async progressRead(room){return await rpc("navigator_share_progress_read",{p_room:id(room)})},
  async progressApply(room,operation,version,type,changes){const r=await client.rpc("navigator_share_progress_apply",{p_room:id(room),p_operation:id(operation),p_version:version,p_type:type,p_changes:changes});if(r.error){const e=Error(r.error.message||"同期エラー");e.code=r.error.code;throw e}return r.data},
  async actualApply(room,operation,version,change){const r=await client.rpc("navigator_share_actual_apply",{p_room:id(room),p_operation:id(operation),p_version:version,p_filters:change.filters,p_field:change.field,p_value:change.value,p_expected:change.expectedRevision});if(r.error){const e=Error(r.error.message||"同期エラー");e.code=r.error.code;throw e}return r.data},
  links(room){return sharingLinks(location.origin,id(room))}
 };
}
