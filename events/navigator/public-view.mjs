import {config} from "./cloud-config.mjs";
import {mountTracker} from "./tracker-ui.mjs";
import {categorySettings} from "./event-page.mjs";
import {generateEventPage} from "./event-page.mjs";
import {validateEvent} from "./core.mjs";
import {createDraftStore} from "./draft-store.mjs";
const message=document.getElementById("message"),frame=document.getElementById("guide"),id=new URLSearchParams(location.search).get("id");
async function show(){
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id||"")){message.textContent="イベントURLをご確認ください。";return}
 try{
 const url=new URL("/rest/v1/navigator_publications",config.url);url.searchParams.set("select","title,snapshot");url.searchParams.set("public_id","eq."+id);url.searchParams.set("active","eq.true");url.searchParams.set("limit","1");
 const response=await fetch(url,{headers:{apikey:config.publishableKey},cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer"});
 if(!response.ok)throw Error("load");const rows=await response.json();if(!Array.isArray(rows)||!rows.length){message.textContent="このイベントは未公開・公開停止中、または存在しません。";return}
 const snap=rows[0].snapshot,shape=createDraftStore({getItem:()=>null,setItem:()=>{}}).shape;
 frame.srcdoc=generateEventPage(snap.event,shape,validateEvent,snap.images,true);document.title=rows[0].title+" | イベントガイド";message.hidden=true;frame.hidden=false;
 if(snap.event.missions.length&&categorySettings(snap.event).find(x=>x.key==="missions").mode!=="hide"){const b=document.createElement("button");b.type="button";b.className="kt-open";b.textContent="ミッション進捗管理";b.addEventListener("click",()=>mountTracker(snap.event,{scope:"public:"+id}));document.body.append(b)}
 }catch{message.textContent="イベント情報を取得できませんでした。時間をおいて再読み込みしてください。"}
}
show();