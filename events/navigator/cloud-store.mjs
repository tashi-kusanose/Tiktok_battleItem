export function validCloudConfig(c){
  if(!c||typeof c.url!=="string"||typeof c.publishableKey!=="string")return false;
  const url=c.url.replace(/\/$/,"");
  return url!=="https://esfgrykcvdctnvdqipbj.supabase.co"&&/^sb_publishable_[A-Za-z0-9_-]+$/.test(c.publishableKey)&&(/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url)||/^https?:\/\/(?:localhost|127\.0\.0\.1)(?::[0-9]{1,5})?$/.test(url));
}

export function createCloudStore(client,shape){
  const table="navigator_drafts";
  function unwrap(r){if(r.error)throw Error("サーバー処理に失敗しました（"+(r.error.code||"接続エラー")+"）。");return r.data}
  async function authorized(){
    const u=unwrap(await client.auth.getUser())?.user;
    if(!u?.id)throw Error("ログインが必要です。");
    const a=unwrap(await client.from("navigator_admins").select("user_id").eq("user_id",u.id).maybeSingle());
    if(a?.user_id!==u.id)throw Error("Event Navigatorの管理者権限がありません。");
    return u;
  }
  async function login(email,password){
    unwrap(await client.auth.signInWithPassword({email,password}));
    try{return await authorized()}catch(e){try{await client.auth.signOut({scope:"local"})}catch{}throw e}
  }
  async function logout(){unwrap(await client.auth.signOut({scope:"local"}))}
  async function list(){await authorized();return unwrap(await client.from(table).select("id,version,updated_at,title:event->>title,slug:event->>slug").order("updated_at",{ascending:false}).limit(100))||[]}
  async function open(id){await authorized();const r=unwrap(await client.from(table).select("id,version,event").eq("id",id).maybeSingle());if(!r||!shape(r.event))throw Error("下書きが見つからないか、形式が不正です。");return r}
  async function save(event,current=null){
    if(!shape(event))throw Error("下書きデータの形式を確認してください。");await authorized();
    const e=JSON.parse(JSON.stringify(event));e.status="draft";
    const q=current?client.from(table).update({event:e}).eq("id",current.id).eq("version",current.version):client.from(table).insert({event:e});
    const r=unwrap(await q.select("id,version,event").maybeSingle());if(!r)throw Error("別端末で更新されたか、編集権限がありません。開き直してください。");return r
  }
  async function remove(current){await authorized();const r=unwrap(await client.from(table).delete().eq("id",current.id).eq("version",current.version).select("id").maybeSingle());if(!r)throw Error("別端末で変更されたか、削除権限がありません。")}
  async function duplicate(current){const r=await open(current.id);if(r.version!==current.version)throw Error("別端末で変更されています。");const e=JSON.parse(JSON.stringify(r.event));e.title=(e.title||"名称未設定").slice(0,114)+"（複製）";e.slug=(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(e.slug)?e.slug:"new-event")+"-copy-"+Date.now();e.revision=1;return save(e)}
  return {authorized,login,logout,list,open,save,remove,duplicate}
}
