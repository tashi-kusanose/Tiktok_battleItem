import {config} from "./cloud-config.mjs";
import {validCloudConfig} from "./cloud-store.mjs";
import {createShareStore} from "./share-store.mjs";
import {mountSharedProgress} from "./shared-progress-ui.mjs";
// This initial connected version is pinned to the existing, nonpublic test fixture.
const room="56f3e2dd-6e64-4a00-a35a-b7a410d8b33f";
const $=id=>document.getElementById(id),status=s=>$("status").textContent=s;
let client,store,controller=null,busy=false,epoch=0,tab="progress",signedIn=false;
const tabs=()=>[...$("tabs").querySelectorAll("button")];
function clear(){epoch++;controller?.destroy();controller=null;tab="progress";$("tabs").hidden=true;$("shared-progress").hidden=true;$("item-panel").hidden=true;$("group").textContent="検証専用ルームのみ接続";$("session-actions").hidden=!signedIn;$("login").hidden=signedIn;$("password").value=""}
function switchTab(next){if(!controller||!["items","progress","comments","actual"].includes(next))return;tab=next;for(const b of tabs())b.setAttribute("aria-pressed",String(b.dataset.tab===tab));$("item-panel").hidden=tab!=="items";$("shared-progress").hidden=tab==="items";if(tab!=="items")controller.setTab(tab)}
async function run(fn){if(busy)return;busy=true;for(const b of document.querySelectorAll("#login button,#refresh,#logout"))b.disabled=true;try{await fn()}catch{status("接続または認証に失敗しました。再確認してください。")}finally{busy=false;for(const b of document.querySelectorAll("#login button,#refresh,#logout"))b.disabled=false}}
async function load(){
 const ticket=++epoch;
 const user=await client.auth.getUser();if(ticket!==epoch)return;
 if(user.error||!user.data?.user){signedIn=false;clear();status("登録済みのNavigatorアカウントでログインしてください。");return}
 signedIn=true;clear();const current=epoch;$("session-actions").hidden=false;$("login").hidden=true;status("検証ルームの権限を確認中…");
 const access=await store.access(room);if(current!==epoch)return;
 if(!access||!["owner","editor","viewer"].includes(access.role)){status("検証ルームへのアクセス権がありません。");return}
 const mode=access.role==="viewer"?"view":"manage";
 $("group").textContent=access.display_name+"｜"+({owner:"所有者",editor:"編集者",viewer:"閲覧者"})[access.role];
 controller=mountSharedProgress({root:$("shared-progress"),client,store,room,mode,externalTabs:true,onDenied:()=>{clear();status("共有権限が取り消されたか、共有が停止されました。")}});
 $("tabs").hidden=false;switchTab("progress");status("検証ルーム接続済み｜アイテムは未接続");
}
if(!validCloudConfig(config)||!window.supabase?.createClient){status("開発環境の接続設定を確認してください。")}
else{
 client=window.supabase.createClient(config.url,config.publishableKey,{auth:{persistSession:false,autoRefreshToken:true,detectSessionInUrl:false}});store=createShareStore(client);clear();status("Navigatorの登録済みアカウントでログインしてください。");
 client.auth.onAuthStateChange(e=>{if(e==="SIGNED_OUT"){signedIn=false;clear();status("ログアウトしました。")}});
 $("login").addEventListener("submit",e=>{e.preventDefault();if(busy)return;const email=$("email").value,password=$("password").value;$("password").value="";run(async()=>{const result=await client.auth.signInWithPassword({email,password});if(result.error)throw Error("LOGIN_FAILED");await load()})});
 $("refresh").addEventListener("click",()=>run(()=>controller?controller.refresh():load()));
 $("logout").addEventListener("click",()=>{if(controller?.hasPending()&&!window.confirm("保存結果が未確認の操作があります。ログアウトしますか？"))return;run(async()=>{const result=await client.auth.signOut({scope:"local"});signedIn=false;clear();status(result.error?"ログアウト状態を確認してください。":"ログアウトしました。")})});
 for(const b of tabs())b.addEventListener("click",()=>switchTab(b.dataset.tab));
}
