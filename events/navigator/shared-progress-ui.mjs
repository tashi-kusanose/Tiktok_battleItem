import {countKey,filterMissions,jstDay,progress} from "./tracker-model.mjs";
import {sharedResults,sharedComments} from "./shared-results-model.mjs";
// Separate from local tracker: no local progress data is read or uploaded.
export function mountSharedProgress({root,client,store,room,mode,externalTabs=false,onDenied=()=>{}}){
 const node=(tag,text="",cls="")=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e};
 const btn=(text,fn)=>{const b=node("button",text);b.type="button";b.addEventListener("click",fn);return b};
 const sync=node("p","同期準備中","muted"),notice=node("p","","muted"),controls=node("div","","shared-filters"),tabs=node("div","","shared-filters"),list=node("div","","shared-list");
 sync.setAttribute("role","status");notice.setAttribute("role","status");
 const refresh=btn("最新の進捗を取得",()=>read()),retry=btn("同じ操作を再送",()=>send());retry.hidden=true;
 root.replaceChildren(sync,notice,controls,...(externalTabs?[]:[tabs]),refresh,retry,list);
 let snapshot=null,filters=null,closed=false,reading=null,queued=false,sending=false,pending=null,stale=true,channel=null,timer=null,connected=false,version=0,requiredRevision=0,networkEpoch=0,tab="progress",templateId="",commentLength=null;
 const editable=()=>mode==="manage"&&["owner","editor"].includes(snapshot?.role);
 const fmt=n=>Number(n).toLocaleString("ja-JP");
 const units={gift_quantity:"個",unique_people:"人",person_occurrences:"人（延べ）",likes:"Tap",follows:"件",minutes:"分",visits:"回",comments:"件",manual:"回"};
 const status=()=>{sync.textContent=stale?"同期未確認｜入力停止中":connected?"リアルタイム接続中｜更新 "+version:"定期取得モード｜更新 "+version;retry.hidden=!pending;retry.disabled=sending||!pending||!editable()||navigator.onLine===false||document.hidden;};
 const select=(label,key,options)=>{const wrap=node("label",label),s=node("select");s.setAttribute("aria-label",label);for(const [v,t] of options){const o=node("option",t);o.value=v;s.append(o)}s.value=filters[key];s.addEventListener("change",()=>{filters={...filters,[key]:s.value};render()});wrap.append(s);return wrap};
 function render(){
  status();controls.replaceChildren();tabs.replaceChildren();list.replaceChildren();
  if(!snapshot)return;
  const e=snapshot.event;
  controls.append(select("対象","audience",[["creator","配信者"],["viewer","視聴者"]]),select("集計期間","period",[["day","デイリー"],["phase","ラウンド"],["event","イベント全体"]]));
  if(e.teams.length)controls.append(select("チーム","team",e.teams.map(t=>[t.id,t.name||t.id])));
  if(e.phases.length)controls.append(select("開催区分","phase",e.phases.map(p=>[p.id,p.name||p.id])));
  if(filters.period==="day"){const wrap=node("label","集計日（日本時間）"),day=node("input");day.type="date";day.value=filters.day;day.addEventListener("change",()=>{if(day.value){filters={...filters,day:day.value};render()}});wrap.append(day);controls.append(wrap)}
  for(const [key,label] of [["progress","進捗管理"],["comments","定期コメント"],["actual","実績集計"]]){const b=btn(label,()=>{tab=key;render()});b.setAttribute("aria-pressed",String(tab===key));if(tab===key)b.className="shared-tab-active";tabs.append(b)}
  if(tab==="comments"){renderComments();return}
  if(tab==="actual"){renderActuals();return}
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
 function fresh(){return !stale&&!sending&&!pending&&!document.hidden&&navigator.onLine!==false}
 function renderComments(){
  const result=sharedComments(snapshot,filters,templateId,commentLength);
  const card=node("article","","shared-card");
  card.append(node("h3","同期済み進捗から定期コメントを生成"),node("p","公開版に保存されたコメント設定を使用します。進捗状況は現在の共有ルーム・選択条件です。","muted"));
  const options=node("select");options.setAttribute("aria-label","定期コメント");
  for(const t of result.templates){const o=node("option",t.category+"｜"+t.name);o.value=t.id;options.append(o)}
  options.value=result.template?.id||"";options.addEventListener("change",()=>{templateId=options.value;render()});card.append(options);
  const len=node("select");len.setAttribute("aria-label","文字数上限");
  for(const n of [80,141]){const o=node("option",n+"文字");o.value=String(n);len.append(o)}len.value=String(result.limit);len.addEventListener("change",()=>{commentLength=Number(len.value);render()});card.append(len);
  if(!fresh())card.append(node("p","最新の進捗を確認するまでコメントのコピーを停止します。","muted"));
  for(const msg of result.messages){
   const box=node("article","","shared-card"),text=node("textarea");text.value=msg;text.readOnly=true;text.rows=3;text.setAttribute("aria-label","生成コメント");box.append(text,node("small",msg.length+"/"+result.limit+"文字","muted"));
   const copy=btn("コピー",async()=>{if(!fresh())return;try{await navigator.clipboard.writeText(msg);notice.textContent="定期コメントをコピーしました。"}catch{text.select();notice.textContent="コメントを選択しました。手動コピーしてください。"}});copy.disabled=!fresh();box.append(copy);card.append(box)
  }
  for(const err of result.errors)card.append(node("p",err,"muted"));
  list.append(card)
 }
 function renderActuals(){
  const r=sharedResults(snapshot,filters),a=r.aggregate,record=r.entry.values;
  const value=(n,unit="pt")=>Number.isSafeInteger(n)&&n>=0?fmt(n)+" "+unit:"未確定";
  const row=(name,v)=>node("p",name+"："+v);
  const rewardNames={event_pt:"イベントポイント",support_pt:"応援ポイント",lottery_pt:"抽選ポイント",vote_ticket:"投票券",special_ticket:"特別チケット"};
  const unitFor=u=>u.includes("ticket")?"枚":"pt";
  const summary=node("article","","shared-card");
  summary.append(node("h3","選択条件の実績集計"),node("p","同期された入力数からの換算・試算です。重複や上限が未確定の場合は合計しません。","muted"),row("ギフトからのコイン換算実績",value(a.coins,"コイン")),row("ミッションポイント試算",value(a.rewards.event_pt)),row("その他の報酬","個別ミッションで確認"));
  if(editable()){
   summary.append(node("h3","確認済み実績（管理権限者のみ）"));
   const fields=[["actualCoins",filters.audience==="creator"?"実際に受け取ったコイン数":"実際に送ったコイン数","コイン"],["giftPoints","実際のギフトポイント","pt"],["bonusPoints","実際のミッションポイント","pt"]];
   for(const [field,label,unit] of fields){
    summary.append(row(label,Number.isSafeInteger(record[field])?value(record[field],unit):"未入力"));
    const b=btn("入力・修正",()=>{if(!fresh())return;const raw=window.prompt(label+"（空欄で未入力に戻す）",Number.isSafeInteger(record[field])?String(record[field]):"");if(raw===null)return;const t=raw.trim();if(t&&!/^\d{1,12}$/.test(t)){notice.textContent="0～999999999999の整数を入力してください。";return}actualCommand(field,t?Number(t):null,r.entry.revision)});b.disabled=!fresh();summary.append(b);
   }
   summary.append(row("獲得合計ポイント",record.combine===true?value(a.totalPoints):"未確認（合算なし）"));
   const combine=btn(record.combine===true?"合算確認を取り消す":"同じランキング・期間で加算可能と確認",()=>{if(!fresh())return;if(record.combine!==true&&!window.confirm("ギフトポイントとミッションポイントは重複せず、同一ランキング・期間で加算できますか？"))return;actualCommand("combine",record.combine!==true,r.entry.revision)});combine.disabled=!fresh()||!Number.isSafeInteger(record.giftPoints)||!Number.isSafeInteger(record.bonusPoints);summary.append(combine,node("small","実際のコイン数は結果として記録します。残り必要コイン・コイン基準進捗率は表示しません。ポイントを修正すると合算確認が解除されます。","muted"));
  }else summary.append(node("p","手入力の実績は管理権限者のみ確認できます。","muted"));
  list.append(summary);
  for(const d of r.details){
   const card=node("article","","shared-card"),fixed=d.fixed;
   card.append(node("h3",d.mission.name),node("p","全達成時の固定指標","muted"));
   if(fixed.isGift)card.append(row(fixed.minimum?"必要総コイン数（最低目安）":"必要総コイン数（固定）",value(fixed.coins,"コイン")));
   for(const rw of fixed.rewards)card.append(row(rewardNames[rw.unit]||rw.unit,value(rw.amount,unitFor(rw.unit))));
   for(const rw of fixed.referenceRewards)card.append(row((rewardNames[rw.unit]||rw.unit)+"（暫定）",value(rw.amount,unitFor(rw.unit))));
   if(fixed.scenarios.length)for(const sc of fixed.scenarios){card.append(row("条件付き追加ポイント試算",value(sc.points)),row("条件付き合計（要確認）",value(sc.total)))}
   else card.append(row("達成時の合計ポイント",value(fixed.total)));
   card.append(node("p","入力数に基づく実績試算","muted"));
   if(!d.actual)card.append(node("p","未記録","muted"));else{const x=d.actual;if(x.isGift&&!x.minimum)card.append(row("入力ギフトからの換算実績",value(x.coins,"コイン")));for(const rw of x.rewards)card.append(row(rewardNames[rw.unit]||rw.unit,value(rw.amount,unitFor(rw.unit))))}
   if(!fixed.confirmed)card.append(node("small","条件は暫定・要確認","muted"));list.append(card);
  }
 }
 function actualCommand(field,value,expectedRevision){
  if(closed||!fresh()||!editable())return;
  pending={id:crypto.randomUUID(),version:snapshot.publication_version,type:"actual",change:{filters:{...filters},field,value,expectedRevision}};send();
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
  try{const result=p.type==="actual"?await store.actualApply(room,p.id,p.version,p.change):await store.progressApply(room,p.id,p.version,p.type,p.changes);if(closed)return;if(!Number.isSafeInteger(result?.revision))throw Error("invalid receipt");requiredRevision=Math.max(requiredRevision,result.revision);pending=null;notice.textContent="保存しました。最新データを取得します。";stale=true;await read()}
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
 return {refresh:read,destroy,hasPending:()=>!!pending,setTab(next){if(closed||!["progress","comments","actual"].includes(next))return false;tab=next;render();return true}};
}
