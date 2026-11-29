import {config} from "./cloud-config.mjs";
import {catalogQuery,normalizeCatalog,eventHref} from "./catalog-model.mjs";
const get=id=>document.getElementById(id),list=get("events"),status=get("status"),prev=get("prev"),next=get("next"),refresh=get("refresh"),page=get("page");
let offset=0,busy=false,hasNext=false;
const node=(tag,cls,txt)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(txt!==undefined)el.textContent=txt;return el};
function render(items){list.replaceChildren();if(!items.length){list.append(node("div","empty","現在公開中のイベントはありません。"));return}
 for(const item of items){const a=node("a","event");a.href=eventHref(item.id);a.setAttribute("aria-label",item.title+"の詳細を開く");
 if(item.banner){const img=node("img");img.src=item.banner;img.alt="";img.decoding="async";a.append(img)}else a.append(node("div","event-fallback","EVENT GUIDE"));
 const title=node("div","event-title");title.append(node("span","",item.title),node("span","","›"));a.append(title);list.append(a)}
}
async function load(wanted=offset){if(busy)return;busy=true;list.setAttribute("aria-busy","true");prev.disabled=next.disabled=refresh.disabled=true;status.textContent="読み込み中…";list.replaceChildren();let ok=false;
 try{const response=await fetch(catalogQuery(config.url,wanted),{headers:{apikey:config.publishableKey},cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer"});if(!response.ok)throw Error("取得失敗");const data=normalizeCatalog(await response.json());
 if(!data.items.length&&wanted>0){offset=0;hasNext=false;render([]);status.textContent="一覧が変更されました。更新してください。";page.textContent="1ページ目";return}
 offset=wanted;hasNext=data.hasNext;render(data.items);page.textContent=(offset/6+1)+"ページ目";status.textContent=data.items.length?"公開イベント "+data.items.length+"件（このページ）":"公開イベント 0件";ok=true;
 }catch{list.replaceChildren(node("div","empty","イベント一覧を取得できませんでした。更新して再試行してください。"));status.textContent="取得できませんでした";hasNext=false;
 }finally{busy=false;list.setAttribute("aria-busy","false");refresh.disabled=false;prev.disabled=!ok||offset===0;next.disabled=!ok||!hasNext}}
prev.addEventListener("click",()=>load(Math.max(0,offset-6)));next.addEventListener("click",()=>load(offset+6));refresh.addEventListener("click",()=>load(0));window.addEventListener("pageshow",e=>{if(e.persisted)load(0)});document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")load(offset)});load();