import {progress,jstDay,filterMissions,countKey,getCommentSettings,renderCommentTemplate} from "./tracker-model.mjs";
import {summarize,missionBreakdown} from "./summary-model.mjs";
export function mountTracker(event,{scope,preview=false}={}){
 const doc=document,el=(tag,cls,text)=>{const x=doc.createElement(tag);if(cls)x.className=cls;if(text!==undefined)x.textContent=text;return x},btn=(label,fn,cls="")=>{const b=el("button",cls,label);b.type="button";b.addEventListener("click",fn);return b};
 if(!event.missions.length)return;
 const storageKey="kazz-navigator-tracker-v1:"+scope;
 let counts=Object.create(null),saved=true;
 try{const raw=JSON.parse(localStorage.getItem(storageKey)||"{}");if(raw&&typeof raw==="object"&&!Array.isArray(raw))for(const [k,v] of Object.entries(raw))if(Number.isSafeInteger(v)&&v>=0&&v<=999999999)counts[k]=v}catch{saved=false}
 const summaryKey="kazz-navigator-summary-v1:"+scope;
 let records=Object.create(null),summarySaved=true;
 try{const raw=JSON.parse(localStorage.getItem(summaryKey)||"{}");if(raw&&typeof raw==="object"&&!Array.isArray(raw))for(const [k,v] of Object.entries(raw)){if(v&&typeof v==="object"&&!Array.isArray(v))records[k]=v}}catch{summarySaved=false}
 let history=[],step=5,mode="list",section="progress",focusId="",today=jstDay(),closed=false;
 const audience=event.missions.some(m=>m.audience==="creator")?"creator":"viewer";
 const f={audience,team:event.teams[0]?.id||"",phase:event.phases[0]?.id||"",period:event.missions.some(m=>m.audience===audience&&m.period==="day")?"day":event.missions.find(m=>m.audience===audience)?.period||"day",day:today};
 const units={gift_quantity:"個",unique_people:"人",person_occurrences:"人（延べ）",likes:"いいね",follows:"件",minutes:"分",visits:"回",comments:"件",manual:"回"};
 const rewardNames={event_pt:"イベントpt",lottery_pt:"抽選pt",support_pt:"応援pt",vote_ticket:"通常投票券",special_ticket:"特別投票券"};
 const periods={day:"デイリー",phase:"ラウンド・週間",event:"イベント期間"};
 const fmt=n=>n===null?"未確定":n.toLocaleString("ja-JP");
 const dialog=el("dialog","kt-dialog"),head=el("header","kt-head"),title=el("div","kt-title"),status=el("div","kt-status"),filters=el("div","kt-filters"),list=el("div","kt-list"),foot=el("footer","kt-foot");
 title.append(el("strong","","ミッション進捗管理"),el("small","",event.title+(preview?"｜開発プレビュー":"")));
 head.append(title,btn("閉じる ×",()=>dialog.close()));dialog.append(head,status,filters,list,foot);doc.body.append(dialog);
 const persist=()=>{try{localStorage.setItem(storageKey,JSON.stringify(counts));saved=true}catch{saved=false}};
 const get=m=>counts[countKey(m,f)]||0;
 const change=(m,n)=>{const k=countKey(m,f),v=Math.max(0,Math.min(999999999,Math.trunc(n)));if(v===get(m))return;history.push([{k,old:get(m)}]);if(history.length>100)history.shift();counts[k]=v;persist();render()};
 const select=(label,options,value,onchange,resetFocus=true)=>{const wrap=el("label","kt-select"),s=el("select");wrap.append(el("span","",label));for(const [v,n] of options){const o=el("option","",n);o.value=v;s.append(o)}s.value=value;s.addEventListener("change",()=>{onchange(s.value);if(resetFocus)focusId="";render()});wrap.append(s);return wrap};
 const switches=(options,value,onchange)=>{const wrap=el("div","kt-switch");for(const [v,n] of options){const b=btn(n,()=>{onchange(v);focusId="";render()},v===value?"kt-selected":"");b.setAttribute("aria-pressed",String(v===value));wrap.append(b)}return wrap};
 const openKeypad=m=>{let digits=String(get(m)),replace=true;const d=el("dialog","kt-keypad"),display=el("div","kt-digits",digits),pad=el("div","kt-pad");
 d.append(el("strong","",m.name),display);
 for(const k of ["1","2","3","4","5","6","7","8","9","クリア","0","⌫"]){pad.append(btn(k,()=>{if(k==="クリア"){digits="";replace=false}else if(k==="⌫"){digits=digits.slice(0,-1);replace=false}else{digits=(replace?k:digits+k).replace(/^0+(?=\d)/,"").slice(0,9);replace=false}display.textContent=digits||"0"}))}
 const row=el("div","kt-switch");row.append(btn("取消",()=>d.close()),btn("確定",()=>{change(m,Number(digits)||0);d.close()},"kt-primary"));d.append(pad,row);doc.body.append(d);d.addEventListener("close",()=>d.remove(),{once:true});d.showModal();d.addEventListener("click",e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()}})};
 const summaryRecordKey=(kind="actual")=>JSON.stringify([event.slug,event.revision,kind,f.audience,f.team,f.period,f.period==="event"?"event":f.phase,kind==="actual"&&f.period==="day"?f.day:""]);
 const record=(kind="actual")=>records[summaryRecordKey(kind)]||{};
 const updateRecord=(field,value,kind="actual")=>{const key=summaryRecordKey(kind),next={...record(kind)};if(value===null)delete next[field];else next[field]=value;records[key]=next;try{localStorage.setItem(summaryKey,JSON.stringify(records));summarySaved=true}catch{summarySaved=false}render()};
 const openSummaryPad=(field,label,kind="actual")=>{let digits=Number.isSafeInteger(record(kind)[field])?String(record(kind)[field]):"",replace=true;const d=el("dialog","kt-keypad"),display=el("div","kt-digits",digits||"未入力"),pad=el("div","kt-pad");
 d.append(el("strong","",label),display);
 for(const k of ["1","2","3","4","5","6","7","8","9","クリア","0","⌫"]){pad.append(btn(k,()=>{if(k==="クリア"){digits="";replace=false}else if(k==="⌫"){digits=digits.slice(0,-1);replace=false}else{digits=(replace?k:digits+k).replace(/^0+(?=\d)/,"").slice(0,12);replace=false}display.textContent=digits||"未入力"}))}
 const actions=el("div","kt-switch");actions.append(btn("取消",()=>d.close()),btn("確定",()=>{d.close();updateRecord(field,digits===""?null:Number(digits),kind)},"kt-primary"));d.append(pad,actions);doc.body.append(d);d.addEventListener("close",()=>d.remove(),{once:true});d.showModal()};
 const openComments=(rows,initialMission="")=>{
  const d=el("dialog","kt-keypad"),heading=el("div","kt-card-top"),content=el("div","kt-name"),notice=el("small","kt-note","");
  const config=getCommentSettings(event),templates=config.templates.filter(t=>t.enabled);
  let templateId=templates[0]?.id||"",maxLength=config.maxLength,missionId=initialMission,includeTitle=true;
  heading.append(el("strong","","定期コメント生成"),btn("閉じる ×",()=>d.close()));d.append(heading,content,notice);doc.body.append(d);
  const rebuild=()=>{
   content.replaceChildren();notice.textContent="";
   const makeSwitch=(items,value,update)=>{const line=el("div","kt-switch");for(const [id,label] of items){const b=btn(label,()=>{update(id);rebuild()},id===value?"kt-primary":"");b.setAttribute("aria-pressed",String(id===value));line.append(b)}return line};
   if(!templates.length){content.append(el("p","kt-note","表示中の定期コメントはありません。"));return}
   const template=templates.find(t=>t.id===templateId)||templates[0];
   const choose=el("label","kt-select"),ts=el("select");choose.append(el("span","","定期コメントを選択"));
   for(const t of templates){const o=el("option","",t.category+"｜"+t.name);o.value=t.id;ts.append(o)}ts.value=template.id;ts.addEventListener("change",()=>{templateId=ts.value;rebuild()});choose.append(ts);
   content.append(choose,makeSwitch([["80","80文字"],["141","141文字"]],String(maxLength),v=>maxLength=Number(v)));
   if(template.kind!=="static"){
    const label=el("label","kt-select"),s=el("select");label.append(el("span","","対象ミッション"));for(const [id,name] of [["","選択条件内の全ミッション"],...rows.map(m=>[m.id,m.name])]){const o=el("option","",name);o.value=id;s.append(o)}s.value=missionId;s.addEventListener("change",()=>{missionId=s.value;rebuild()});label.append(s);content.append(label);
   }
   content.append(makeSwitch([["yes","イベント名あり"],["no","イベント名なし"]],includeTitle?"yes":"no",v=>includeTitle=v==="yes"));
   const {messages,errors}=renderCommentTemplate(event,rows.filter(m=>!missionId||m.id===missionId),counts,f,template,{maxLength,includeTitle,fanMark:config.fanMark});
   for(const err of errors)content.append(el("p","kt-note",err));
   for(const [i,message] of messages.entries()){
    const card=el("article","kt-card"),label=el("small","","コメント "+(i+1)+"/"+messages.length+"｜"+message.length+"/"+maxLength+"文字"),area=el("textarea");area.value=message;area.readOnly=true;area.rows=3;area.setAttribute("aria-label","生成コメント "+(i+1));
    const copy=btn("コピー",async()=>{try{await navigator.clipboard.writeText(message);notice.textContent="コメント "+(i+1)+" をコピーしました。"}catch{area.focus();area.select();notice.textContent="自動コピーできません。選択した文字を手動でコピーしてください。"}},"kt-primary");card.append(label,area,copy);content.append(card);
   }
   content.append(el("small","kt-note","手動記録の状況から生成。自動投稿はしません。文字数は安全側のUTF-16単位で数えます。"));
  };
  rebuild();d.addEventListener("close",()=>d.remove(),{once:true});d.showModal();
  d.addEventListener("click",e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()}});
 };
 function render(){
  if(closed)return;
  const possible=event.missions.filter(m=>m.audience===f.audience);
  const periodOpts=Object.entries(periods).filter(([p])=>possible.some(m=>m.period===p));if(!periodOpts.some(([p])=>p===f.period))f.period=periodOpts[0]?.[0]||"day";
  const rows=filterMissions(event,f);if(!rows.some(m=>m.id===focusId))focusId=rows[0]?.id||"";
  const scroll=list.scrollTop;filters.replaceChildren();list.replaceChildren();foot.replaceChildren();
  const auds=[["creator","配信者"],["viewer","視聴者"]].filter(([a])=>event.missions.some(m=>m.audience===a));
  if(auds.length>1)filters.append(switches(auds,f.audience,v=>f.audience=v));
  if(periodOpts.length>1)filters.append(switches(periodOpts,f.period,v=>f.period=v));else if(periodOpts.length)filters.append(el("small","",periodOpts[0][1]));
  const scopeRow=el("div","kt-scope");
  if(event.teams.length)scopeRow.append(select("チーム",event.teams.map(t=>[t.id,t.name]),f.team,v=>f.team=v));
  if(event.phases.length>1)scopeRow.append(select("日程",event.phases.map(t=>[t.id,t.name]),f.phase,v=>f.phase=v));
  if(f.period==="day"){const l=el("label","kt-select"),d=el("input");d.type="date";d.value=f.day;d.addEventListener("change",()=>{if(d.value){f.day=d.value;render()}});l.append(el("span","","集計日（JST・手動選択）"),d);scopeRow.append(l)}
  filters.append(scopeRow);
  filters.append(switches([["missions","イベントミッション"],["progress","進捗管理"]],section,v=>section=v));
  if(section==="missions"){
   title.firstChild.textContent="イベントミッション";
   status.textContent="全回数達成時の固定値｜実績は各ミッション内で確認";
   if(!rows.length){list.append(el("p","kt-empty","該当するミッションはありません。"));return}
   const point=(n,u="pt")=>fmt(n)+(n===null?"":" "+u);
   const row=(label,value)=>{const r=el("div","kt-card-top");r.append(el("small","",label),el("strong","",value));return r};
   const fixedEntry=record("fixed"),actualEntry=record("actual");
   const observed=m=>Object.hasOwn(counts,countKey(m,f))?get(m):null;
   const metricNames={...units,likes:"Tap（いいね）",follows:"フォロー",gift_quantity:"ギフト個数",unique_people:"異なる視聴者数",person_occurrences:"延べ人数"};
   for(const m of rows){
    const b=missionBreakdown(event,m,f,null,fixedEntry),n=observed(m),card=el("article","kt-card");
    card.append(el("strong","",m.name),el("small","",(metricNames[m.metric]||m.metric)+(b.gift?"｜対象ギフト："+b.gift:"")),el("small","",fmt(m.target)+(units[m.metric]||"")+" × 最大 "+fmt(m.limit)+"回｜全達成数 "+fmt(b.target)+(units[m.metric]||"")));
    if(m.note)card.append(el("small","kt-note",m.note));
    card.append(el("small","","全回数達成時"+(b.confirmed?"":"（暫定・要確認）")));
    if(b.isGift)card.append(row(b.minimum?"必要コイン数（最低目安）":"必要コイン数",point(b.coins,"コイン")),row("ギフトポイント",point(b.direct)));
    else if(!b.noDirect)card.append(row("条件による追加ポイント",point(b.direct)));
    if(m.rewards.some(r=>r.unit==="event_pt"))card.append(row("ミッションポイント",point(b.missionPoints)));
    for(const r of b.rewards.filter(r=>r.unit!=="event_pt"))card.append(row(rewardNames[r.unit]||r.unit,point(r.amount,r.unit.includes("ticket")?"枚":"pt")));
    if(m.rewards.some(r=>r.unit==="event_pt")||b.isGift)card.append(row("合計獲得ポイント",point(b.total)));
    if(b.referenceRewards.some(r=>r.amount!==null)){const ref=el("div","kt-note");ref.append(el("strong","","登録値による暫定試算（公式条件要確認）"));for(const r of b.referenceRewards.filter(r=>r.amount!==null))ref.append(row(r.unit==="event_pt"?"ミッションポイント":rewardNames[r.unit]||r.unit,point(r.amount,r.unit.includes("ticket")?"枚":"pt")));card.append(ref)}
    if(b.total===null&&b.scenarios.length)for(const c of b.scenarios){card.append(el("small","kt-note","条件付き参考試算：換算率 "+c.rate+" pt/単位｜追加 "+point(c.points)+"｜合計 "+point(c.total)+"（上限・倍率なし、同じランキングで加算可能な場合）"+(c.note?"｜"+c.note:"")))}
    const d=el("details","kt-note");d.append(el("summary","","実績を見る"));
    if(n===null)d.append(el("p","kt-note","進捗の入力なし"));
    else{const a=missionBreakdown(event,m,f,n,actualEntry);if(a.isGift&&!a.minimum)d.append(row("入力ギフトからの換算実績",point(a.coins,"コイン")));if(a.isGift||!a.noDirect)d.append(row(a.isGift?"ギフトポイント試算":"追加ポイント試算",point(a.direct)));for(const r of a.rewards)d.append(row("獲得 "+(rewardNames[r.unit]||r.unit),point(r.amount,r.unit.includes("ticket")?"枚":"pt")));if(m.rewards.some(r=>r.unit==="event_pt")||a.isGift)d.append(row("獲得合計ポイント試算",point(a.total)));d.append(el("small","", "入力数に基づく個別試算。ミッション間の重複は合算しません。"))}
    card.append(d);list.append(card);
   }
   for(const kind of ["fixed","actual"]){
    const fixed=kind==="fixed",entry=record(kind),result=summarize(event,rows,f,fixed?null:observed,entry),wrap=el("details","kt-card");
    wrap.append(el("summary","",fixed?"選択条件全体の集計・確認設定":"選択条件全体の実績・確認設定"));
    const add=(label,value,unit,note,field)=>{const box=el("div","kt-name");box.append(row(label,point(value,unit)));if(note)box.append(el("small","kt-note",note));if(field)box.append(btn(Number.isSafeInteger(entry[field])?"入力値を修正・解除":"確認済み数値を入力",()=>openSummaryPad(field,label,kind)));wrap.append(box);return box};
    add(fixed?"全ミッション必要総コイン数（ギフト個数条件）":"入力ギフトからの換算実績",result.coins,"コイン","重複・条件不明の場合は未確定。");
    if(!fixed)add(f.audience==="creator"?"実際に受け取ったコイン数":"実際に送ったコイン数",result.actualCoins,"コイン","換算値とは別の実績。","actualCoins");
    const gp=add(fixed?"全達成ギフトポイント":"獲得ギフトポイント",result.giftPoints,"pt","確認済み集計値の手入力も可能。個別ミッションには配分しません。","giftPoints");
    if(result.simpleRule){const active=entry.rateKey===result.simpleRule.key;gp.append(btn(active?"換算率の確認を解除":"換算率 "+result.simpleRule.rate+" pt/コインを確認",()=>{if(active){updateRecord("rateKey",null,kind);return}if(window.confirm("全対象ギフトにこの率が適用され、上限・倍率・会員条件による差がないと確認しましたか？"))updateRecord("rateKey",result.simpleRule.key,kind)}))}
    add("ミッションポイント",result.bonusPoints,"pt","確認済み集計値の手入力も可能。","bonusPoints");
    const total=add("合計イベントポイント（試算）",result.totalPoints,"pt","同じランキング・期間で重複なく加算可能な場合のみ。");
    total.append(btn(entry.combine===true?"合算条件の確認を解除":"合算条件を確認",()=>{if(entry.combine===true){updateRecord("combine",null,kind);return}if(window.confirm("同じランキング・期間で重複なく加算できることを確認しましたか？"))updateRecord("combine",true,kind)}));
    for(const unit of ["support_pt","lottery_pt","vote_ticket","special_ticket"])if(rows.some(m=>m.rewards.some(r=>r.unit===unit)))add(rewardNames[unit],result.rewards[unit],unit.includes("ticket")?"枚":"pt");
    if(result.reasons.length)wrap.append(el("small","kt-note",result.reasons.join("。")));list.append(wrap);
   }
   foot.append(el("small","kt-footnote","達成時の指標と実績は差し引きません。条件不明は未確定。"+(summarySaved?"集計設定は端末内保存。":"集計設定の保存不可。")));list.scrollTop=scroll;return;
  }
  title.firstChild.textContent="ミッション進捗管理";
  const options=el("div","kt-options");options.append(switches([["list","一覧"],["focus","集中"]],mode,v=>mode=v),switches([["5","+5"],["10","+10"],["50","+50"]],String(step),v=>step=Number(v)));filters.append(options);
  const assessed=rows.map(m=>progress(m,get(m))),known=assessed.filter(p=>p.total!==null),done=known.filter(p=>p.remaining===0).length;
  status.textContent=(saved?"端末内に保存":"保存不可・この画面のみ")+"｜"+done+"/"+known.length+"件 全達成"+(assessed.some(p=>p.provisional)?"（暫定含む）":"")+(known.length<rows.length?"｜全達成数未確定 "+(rows.length-known.length)+"件":"");
  if(!rows.length)list.append(el("p","kt-empty","この条件に該当するミッションはありません。"));
  if(mode==="focus"&&rows.length){const chooser=select("ミッション",rows.map(m=>[m.id,m.name]),focusId,v=>focusId=v,false);filters.append(chooser)}
  for(const m of mode==="focus"?rows.filter(r=>r.id===focusId):rows){
   const n=get(m),p=progress(m,n),unit=units[m.metric]||"",card=el("article","kt-card"+(p.remaining===0?" kt-done":""));
   const top=el("div","kt-card-top"),left=el("div","kt-name"),right=el("div","kt-remain");
   left.append(el("strong","",m.name),el("small","",p.provisional?"暫定・公式条件要確認":"確認済み"));
   right.append(el("small","",p.remaining===null?"全達成数":p.remaining===0?"達成":"残り"),el("strong","",p.remaining===null?"未確定":fmt(p.remaining)+unit));top.append(left,right);
   const info=el("div","kt-info", "達成 "+fmt(p.clears)+" / "+fmt(p.limit)+"回｜目標 "+fmt(p.total)+(p.total===null?"":unit));
   const bar=el("div","kt-bar"),fill=el("span");fill.style.width=p.total===null?"0%":Math.min(100,n/p.total*100)+"%";bar.append(fill);
   const controls=el("div","kt-count"),minus=btn("−1",()=>change(m,n-1)),value=btn(fmt(n)+unit,()=>openKeypad(m),"kt-value");minus.disabled=n===0;value.setAttribute("aria-label",m.name+"の達成数を修正");
   controls.append(minus,value,btn("+1",()=>change(m,n+1),"kt-primary"),btn("+"+step,()=>change(m,n+step),"kt-primary"));
   const rewards=p.rewards.map(r=>(rewardNames[r.unit]||r.unit)+" "+fmt(r.amount)+" / "+fmt(r.maximum)).join("｜");
   card.append(top,info,bar,controls,el("small","kt-reward","報酬試算："+rewards));
   if(mode==="focus")card.append(btn("このミッションの定期コメント",()=>openComments(rows,m.id)));
   if(m.metric==="unique_people")card.append(el("small","kt-note","異なる視聴者の人数を入力（同じ人の重複に注意）"));
   if(mode==="focus"&&m.note)card.append(el("p","kt-note",m.note));
   list.append(card);
  }
  const undo=btn("↶ 戻す",()=>{const h=history.pop();if(h){for(const x of h)counts[x.k]=x.old;persist();render()}});undo.disabled=!history.length;
  const copy=btn("定期コメント",()=>openComments(rows),"kt-primary");copy.disabled=!rows.length;
  const reset=btn("選択中をリセット",()=>{if(!window.confirm("現在表示中の条件の進捗を0に戻しますか？"))return;const changes=rows.map(m=>({k:countKey(m,f),old:get(m)}));history.push(changes);if(history.length>100)history.shift();for(const x of changes)counts[x.k]=0;persist();render()});reset.disabled=!rows.length;
  foot.append(undo,copy,reset,el("small","kt-footnote","手動記録・報酬は試算。日付変更で別集計（自動消去なし）。公式の集計時刻・重複条件は要確認。"));list.scrollTop=scroll;
 }
 dialog.addEventListener("close",()=>{closed=true;dialog.remove()},{once:true});render();dialog.showModal();
}