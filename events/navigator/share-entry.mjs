import {config} from "./cloud-config.mjs";
import {validCloudConfig} from "./cloud-store.mjs";
import {createShareStore} from "./share-store.mjs";
import {mountSharedProgress} from "./shared-progress-ui.mjs";
const $=id=>document.getElementById(id);
const mode=document.body.dataset.mode,room=new URL(location.href).searchParams.get("room");
const valid=typeof room==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(room);
let client,store,controller=null,busy=false,epoch=0;
const status=s=>$("status").textContent=s;
function clear(){controller?.destroy();controller=null;epoch++;$("details").hidden=true;$("group").textContent="";$("event").textContent="";$("role").textContent="";$("account").hidden=true;$("account-id").value="";$("refresh").hidden=true;$("logout").hidden=true;$("login").hidden=!valid;}
async function run(fn){if(busy)return;busy=true;for(const b of document.querySelectorAll("#login button,#refresh,#logout,#copy"))b.disabled=true;try{await fn()}catch{status("接続または認証に失敗しました。入力内容を確認してください。")}finally{busy=false;for(const b of document.querySelectorAll("#login button,#refresh,#logout,#copy"))b.disabled=false}}
async function load(){
 const ticket=++epoch;const r=await client.auth.getUser();if(ticket!==epoch)return;
 $("details").hidden=true;
 if(r.error||!r.data?.user){clear();status("ログインしてください。");return}
 $("login").hidden=true;$("logout").hidden=false;$("refresh").hidden=false;$("account").hidden=false;$("account-id").value=r.data.user.id;
 status("共有権限を確認中…");
 const data=await store.access(room);if(ticket!==epoch)return;
 if(!data){status("この共有ルームにアクセスできません。管理者へアカウントIDを伝え、権限を確認してください。");return}
 if(mode==="manage"&&!["owner","editor"].includes(data.role)){status("編集権限がありません。閲覧用URLをご利用ください。");return}
 $("group").textContent=data.display_name;$("event").textContent=data.event_title||"イベント";$("role").textContent=({owner:"所有者",editor:"編集者",viewer:"閲覧者"})[data.role]||"";
 $("version").textContent="固定公開版 "+data.publication_version;
 $("details").hidden=false;status("共有ルームへのアクセスを確認しました。");
 controller?.destroy();controller=mountSharedProgress({root:$("shared-progress"),client,store,room,mode,onDenied:()=>{controller=null;$("details").hidden=true;status("共有権限が取り消されたか、共有が停止されました。")}});
}
if(!valid){clear();status("共有URLが正しくありません。");}
else if(!validCloudConfig(config)||!window.supabase?.createClient){status("開発環境の接続設定を確認してください。");$("login").hidden=true;}
else{
 client=window.supabase.createClient(config.url,config.publishableKey,{auth:{persistSession:false,autoRefreshToken:true,detectSessionInUrl:false}});store=createShareStore(client);clear();status("Navigatorの登録済みアカウントでログインしてください。");
 client.auth.onAuthStateChange(e=>{if(e==="SIGNED_OUT"){clear();status("ログアウトしました。")}});
 $("login").addEventListener("submit",e=>{e.preventDefault();const email=$("email").value,password=$("password").value;$("password").value="";run(async()=>{const r=await client.auth.signInWithPassword({email,password});if(r.error)throw Error();await load()})});
 $("refresh").addEventListener("click",()=>run(()=>controller?controller.refresh():load()));
 $("logout").addEventListener("click",()=>{if(controller?.hasPending()&&!window.confirm("保存結果が未確認の操作があります。ログアウトすると再送できなくなります。続けますか？"))return;run(async()=>{const r=await client.auth.signOut({scope:"local"});clear();status(r.error?"ログアウト状態を確認してください。":"ログアウトしました。")})});
 $("copy").addEventListener("click",()=>run(async()=>{try{await navigator.clipboard.writeText($("account-id").value);status("アカウントIDをコピーしました。")}catch{$("account-id").select();status("アカウントIDを選択しました。手動でコピーしてください。")}}));
}
