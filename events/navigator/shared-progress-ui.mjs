import {countKey,filterMissions,jstDay,progress} from "./tracker-model.mjs";
// Separate from local tracker: no local progress data is read or uploaded.
export function mountSharedProgress({root,client,store,room,mode,onDenied=()=>{}}){
 const node=(tag,text="",cls="")=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e};
 const btn=(text,fn)=>{const b=node("button",text);b.type="button";b.addEventListener("click",fn);return b};
 const sync=node("p","同期準備中","muted"),notice=node("p","","muted"),controls=node("div","","shared-filters"),list=node("div","","shared-list");
 sync.setAttribute("role","status");notice.setAttribute("role","status");
 const refresh=btn("最新の進捗を取得",()=>read()),retry=btn("同じ操作を再送",()=>send());retry.hidden=true;
 root.replaceChildren(sync,notice,controls,refresh,retry,list);
 let snapshot=null,filters=null,closed=false,reading=null,queued=false,sending=false,pending=null,stale=true,channel=null,timer=null,connected=false,version=0,requiredRevision=0,networkEpoch=0;
 const editable=()=>mode==="manage"&&["owner","editor"].includes(snapshot?.role);
 const fmt=n=>Number(n).toLocaleString("ja-JP");
 const units={gift_quantity:"個",unique_people:"人",person_occurrences:"人（延べ）",likes:"Tap",follows:"件",minutes:"分",visits:"回",comments:"件",manual:"回"};
 const status=()=>{sync.textContent=stale?"同期未確認｜入力停止中":connected?"リアルタイム接続中｜更新 "+version:"定期取得モード｜更新 "+version;retry.hidden=!pending;retry.disabled=sending||!pending||!editable()||navigator.onLine===false||document.hidden;};
 const select=(label,key,options)=>{const wrap=node("label",label),s=node("select");s.setAttribute("aria-label",label);for(const [v,t] of options){const o=node("option",t);o.value=v;s.append(o)}s.value=filters[key];s.addEventListener("change",()=>{filters={...filters,[key]:s.value};render()});wrap.append(s);return wrap};
 function render(){
  status();controls.replaceChildren();list.replaceChildren();
  if(!snapshot)return;
  const e=snapshot.event;
  controls.append(select("対象","audience",[["creator","配信者"],["viewer","視聴者"]]),select("集計期間","period",[["day","デイリー"],["phase","ラウンド"],["event","イベント全体"]]));
  if(e.teams.length)controls.append(select("チーム","team",e.teams.map(t=>[t.id,t.name||t.id])));
  if(e.phases.length)controls.append(select("開催区分","phase",e.phases.map(p=>[p.id,p.name||p.id])));
  if(filters.period==="day"){const wrap=node("label","集計日（日本時間）"),day=node("input");day.type="date";day.value=filters.day;day.addEventListener("change",()=>{if(day.value){filters={...filters,day:day.value};render()}});wrap.append(day);controls.append(wrap)}
  const rows=filterMissions(e,filters),cells=new Map(snapshot.cells.map(c=>[JSON.stringify(c.key),c])),get=m=>cells.get(countKey(m,filters))||{count:0,revision:0};
  const writable=editable()&&!stale&&!sending&&!pending&&!document.hidden&&navigator.onLine!==false;
  for(const m of rows){
   const c=get(m),p=progress({...m,rewards:m.rewards||[]},c.count),unit=units[m.metric]||"回",card=node("article","","shared-card"),number=node("p",c.revision?fmt(c.count)+" "+unit:"未記録","shared-number");
   card.append(node("h3",m.name||m.id),number,node("p",p.total===null?"全達成数未確定":fmt(c.count)+" / "+fmt(p.total)+" "+unit+(c.revision?"｜残り "+fmt(p.remaining)+unit:""),"muted"));
   if(m.certainty!=="confirmed")card.append(node("small","条件は暫定・要確認","muted"));
   if(p.total!==null){const bar=node("progress");bar.max=p.total;bar.value=Math.min(c.count,p.total);bar.setAttribute("aria-label","個数・回数の進捗");card.append(bar)}
   if(editable()){
    const actions=node("div","","shared-actions");
    for(const delta of [-1,1,5,10]){const b=btn(delta>0?"+"+delta:String(delta),()=>command("delta",[{missionId:m.id,filters:{...filters},value:delta}]));b.disabled=!writable||(delta<0&&c.count===0);actions.append(b)}
    const set=btn("数値修正",()=>{const raw=window.prompt("現在の達成数（0～999999999）",String(c.count));if(raw===null)return;if(!/^\d{1,9}$/.test(raw.trim())){notice.textContent="整数を入力してください。";return}command("set",[{missionId:m.id,filters:{...filters},value:Number(raw.trim()),expectedRevision:c.revision}])});set.disabled=!writable;actions.append(set);card.append(actions)
   }
   list.append(card);
  }
  if(!rows.length)list.append(node("p","この条件のミッションはありません。","muted"));
  if(editable()&&rows.length){const reset=btn("表示中の進捗をリセット",()=>{if(window.confirm("表示中のミッションの達成数を0にしますか？"))command("reset",rows.map(m=>({missionId:m.id,filters:{...filters},value:0,expectedRevision:get(m).revision}))) });reset.disabled=!writable||rows.length>500;list.append(reset)}
 }
 function read(){
  if(closed||document.hidden||navigator.onLine===false)return Promise.resolve();
  if(reading){queued=true;return reading}
  const ticket=networkEpoch;
  reading=(async()=>{
  try{
   const data=await store.progressRead(room);if(closed||ticket!==networkEpoch||document.hidden||navigator.onLine===false)return;
   if(!data||(mode==="manage"&&!["owner","editor"].includes(data.role))){snapshot=null;stale=true;render();destroy();onDenied();return}
   if(!data.event||!Array.isArray(data.cells))throw Error("invalid snapshot");
   if(!Number.isSafeInteger(data.revision)||data.revision<requiredRevision||data.revision<version){stale=true;render();return}
   if(data.revision>=version){snapshot=data;version=data.revision;const e=data.event;if(!filters)filters={audience:"creator",period:"day",team:e.teams[0]?.id||"",phase:e.phases[0]?.id||"",day:jstDay()};}
   stale=false;render();
  }catch(err){if(!closed&&ticket===networkEpoch){stale=true;notice.textContent="最新データを取得できません。表示は前回取得時点です。再取得してください。";render()}}
  })().finally(()=>{reading=null;if(queued&&!closed){queued=false;return read()}});
  return reading;
 }
 function command(type,changes){
  if(closed||stale||sending||pending||!editable()||document.hidden||navigator.onLine===false)return;
  pending={id:crypto.randomUUID(),version:snapshot.publication_version,type,changes};send();
 }
 async function send(){
  if(closed||sending||!pending||!editable()||document.hidden||navigator.onLine===false)return;
  sending=true;render();const p=pending;
  try{const result=await store.progressApply(room,p.id,p.version,p.type,p.changes);if(closed)return;if(!Number.isSafeInteger(result?.revision))throw Error("invalid receipt");requiredRevision=Math.max(requiredRevision,result.revision);pending=null;notice.textContent="保存しました。最新データを取得します。";stale=true;await read()}
  catch(err){if(closed)return;
   if(["42501","22023","40001"].includes(err.code)){pending=null;notice.textContent=err.code==="40001"?"別端末の更新と競合しました。最新数値を確認して再入力してください。":err.code==="42501"?"権限がありません。":"入力内容または利用上限を確認してください。";stale=true;await read()}
   else{stale=true;notice.textContent="保存結果を確認できません。同じ操作を再送してください（二重加算防止）。";await read()}
  }finally{sending=false;if(!closed)render()}
 }
 function disconnect(){connected=false;if(timer!==null){clearInterval(timer);timer=null}if(channel){const ch=channel;channel=null;client.removeChannel(ch).catch(()=>{})}}
 function signal(payload){const r=payload?.new?.revision;if(Number.isSafeInteger(r)&&r>version){requiredRevision=Math.max(requiredRevision,r);stale=true;render()}read()}
 function connect(){
  if(closed||document.hidden||navigator.onLine===false)return;
  if(!channel){const ch=client.channel("navigator-progress-"+room);channel=ch;ch.on("postgres_changes",{event:"INSERT",schema:"public",table:"navigator_share_signals",filter:"room_id=eq."+room},payload=>{if(channel===ch)signal(payload)}).on("postgres_changes",{event:"UPDATE",schema:"public",table:"navigator_share_signals",filter:"room_id=eq."+room},payload=>{if(channel===ch)signal(payload)}).subscribe(s=>{if(closed||channel!==ch)return;connected=s==="SUBSCRIBED";if(connected){stale=true;render();read()}else status()})}
  if(timer===null)timer=setInterval(read,30000);read();
 }
 function invalidate(){networkEpoch++;stale=true;disconnect();render()}
 function visibility(){invalidate();if(!document.hidden)connect()}
 function offline(){invalidate();notice.textContent="通信が切断されました。最新データ取得まで入力を停止します。"}
 function online(){invalidate();notice.textContent="通信が復帰しました。最新データを確認中です。";connect()}
 function guard(e){if(pending){e.preventDefault();e.returnValue=""}}
 function destroy(){if(closed)return;closed=true;disconnect();document.removeEventListener("visibilitychange",visibility);window.removeEventListener("beforeunload",guard);window.removeEventListener("offline",offline);window.removeEventListener("online",online);root.replaceChildren()}
 document.addEventListener("visibilitychange",visibility);window.addEventListener("beforeunload",guard);window.addEventListener("offline",offline);window.addEventListener("online",online);connect();
 return {refresh:read,destroy,hasPending:()=>!!pending};
}
