import {progress,jstDay,filterMissions,countKey,copyRemaining} from "./tracker-model.mjs";
import {summarize} from "./summary-model.mjs";
export function mountTracker(event,{scope,preview=false}={}){
 const doc=document,el=(tag,cls,text)=>{const x=doc.createElement(tag);if(cls)x.className=cls;if(text!==undefined)x.textContent=text;return x},btn=(label,fn,cls="")=>{const b=el("button",cls,label);b.type="button";b.addEventListener("click",fn);return b};
 if(!event.missions.length)return;
 const storageKey="kazz-navigator-tracker-v1:"+scope;
 let counts=Object.create(null),saved=true;
 try{const raw=JSON.parse(localStorage.getItem(storageKey)||"{}");if(raw&&typeof raw==="object"&&!Array.isArray(raw))for(const [k,v] of Object.entries(raw))if(Number.isSafeInteger(v)&&v>=0&&v<=999999999)counts[k]=v}catch{saved=false}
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
 const showCopy=async text=>{try{await navigator.clipboard.writeText(text);status.textContent="残りのミッションをコピーしました。"}catch{const d=el("dialog","kt-keypad"),area=el("textarea");area.value=text;area.readOnly=true;d.append(el("strong","","コピー用テキスト"),area,btn("閉じる",()=>d.close()));doc.body.append(d);d.addEventListener("close",()=>d.remove(),{once:true});d.showModal();area.select()}};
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
  filters.append(switches([["fixed","事前指標"],["progress","進捗管理"],["actual","実績集計"]],section,v=>section=v));
  if(section!=="progress"){
   title.firstChild.textContent=section==="fixed"?"事前指標":"実績集計";
   status.textContent=(section==="fixed"?"全達成時の固定値・進捗と連動しません":"手動記録に基づく換算・公式実績ではありません");
   if(!rows.length){list.append(el("p","kt-empty","該当するミッションはありません。"));return}
   const result=summarize(event,rows,f,section==="actual"?get:null);
   const add=(name,value,unit,note)=>{const card=el("article","kt-card");card.append(el("strong","",name),el("strong","",fmt(value)+(value===null?"":" "+unit)));if(note)card.append(el("small","",note));list.append(card)};
   add(section==="fixed"?"全達成時の必要総コイン数（ギフト個数条件）":"入力ギフト個数からの換算実績",result.coins,"コイン",section==="fixed"?"対象・期間・チームごとの固定値。人数等の条件は別途確認。":"受取総コイン数とは異なります。");
   add(section==="fixed"?"全達成時のギフトポイント":"獲得ギフトポイント",result.giftPoints,"pt");
   add(section==="fixed"?"ミッションボーナス":"獲得ミッション報酬",result.rewards.event_pt,"pt","共有上限が不明な場合は集計しません。");
   add("合計イベントポイント",result.totalPoints,"pt");
   for(const unit of ["support_pt","lottery_pt","vote_ticket","special_ticket"]){
    if(rows.some(m=>m.rewards.some(r=>r.unit===unit)))add(rewardNames[unit],result.rewards[unit],unit.includes("ticket")?"枚":"pt");
   }
   if(result.reasons.length)list.append(el("p","kt-note",result.reasons.join("。")));
   foot.append(el("small","kt-footnote","未確定の数値は推測しません。集計対象は現在選択中のミッションです。"));
   list.scrollTop=0;return;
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
   if(m.metric==="unique_people")card.append(el("small","kt-note","異なる視聴者の人数を入力（同じ人の重複に注意）"));
   if(mode==="focus"&&m.note)card.append(el("p","kt-note",m.note));
   list.append(card);
  }
  const undo=btn("↶ 戻す",()=>{const h=history.pop();if(h){for(const x of h)counts[x.k]=x.old;persist();render()}});undo.disabled=!history.length;
  const copy=btn("残りをコピー",()=>showCopy(copyRemaining(rows,counts,f)),"kt-primary");copy.disabled=!rows.length;
  const reset=btn("選択中をリセット",()=>{if(!window.confirm("現在表示中の条件の進捗を0に戻しますか？"))return;const changes=rows.map(m=>({k:countKey(m,f),old:get(m)}));history.push(changes);if(history.length>100)history.shift();for(const x of changes)counts[x.k]=0;persist();render()});reset.disabled=!rows.length;
  foot.append(undo,copy,reset,el("small","kt-footnote","手動記録・報酬は試算。日付変更で別集計（自動消去なし）。公式の集計時刻・重複条件は要確認。"));list.scrollTop=scroll;
 }
 dialog.addEventListener("close",()=>{closed=true;dialog.remove()},{once:true});render();dialog.showModal();
}