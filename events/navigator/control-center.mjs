import {createDemoProvider,controlProjection,ITEM_TYPES,TABS} from "./control-center-model.mjs";
const $=id=>document.getElementById(id);
const provider=createDemoProvider(),panel=$("panel"),notice=$("notice");
let creator="a",mode="manage",tab="items",item="glove",template="remaining",limit=80;
const scrolls=new Map(),fmt=(n,unit="")=>Number.isSafeInteger(n)?n.toLocaleString("ja-JP")+unit:"未確定";
const el=(tag,text="",cls="")=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e};
const btn=(text,fn,{disabled=false,primary=false,cls=""}={})=>{const b=el("button",text,"btn "+(primary?"primary ":"")+cls);b.type="button";b.disabled=disabled;b.addEventListener("click",fn);return b};
const card=(...xs)=>{const c=el("article","","card");c.append(...xs);return c};
const row=(...xs)=>{const r=el("div","","row");r.append(...xs);return r};
const select=(label,options,value,onChange)=>{const l=el("label",label),s=el("select");s.setAttribute("aria-label",label);for(const [v,t] of options){const o=el("option",t);o.value=v;s.append(o)}s.value=value;s.addEventListener("change",()=>onChange(s.value));l.append(s);return l};
const valueRow=(label,value)=>row(el("span",label,"compact"),el("strong",value));
function say(s){notice.textContent=s}
function update(fn){try{fn();say("試作用データを更新しました。");render()}catch{say("操作できません。入力値・操作モードを確認してください。")}}
async function copy(s){try{await navigator.clipboard.writeText(s);say("コピーしました（架空データ）。")}catch{say("コピーできません。表示された文章を手動でコピーしてください。")}}
function switchTab(t){if(!TABS.includes(t))return;scrolls.set(creator+":"+tab,panel.scrollTop);tab=t;render();panel.scrollTop=scrolls.get(creator+":"+tab)||0}
function render(){
 const top=panel.scrollTop,data=provider.read(creator,mode),p=controlProjection(data,template,limit),editable=mode==="manage";
 $("status").textContent="架空データ｜"+data.context.displayName+"｜"+(editable?"管理モード":"閲覧専用")+"｜更新 "+data.snapshot.revision;
 for(const b of $("tabs").querySelectorAll("button"))b.setAttribute("aria-pressed",String(b.dataset.tab===tab));
 panel.replaceChildren();
 if(tab==="items"){
  const c=card(row(el("h2","アイテム所持状況"),el("span",p.holders+"人","muted")));
  const grid=el("div","","grid");
  for(const x of ITEM_TYPES){const b=btn("",()=>{item=x.key;render()},{cls:"tile"});b.setAttribute("aria-label",x.name);b.setAttribute("aria-pressed",String(item===x.key));if(item===x.key)b.style.borderColor="#79d4d5";b.append(el("span",x.icon),el("strong",String(p.totals[x.key])),el("small",x.name));grid.append(b)}
  c.append(grid,el("p","アイテムを選択すると、その所持者を表示します。","muted"));panel.append(c);
  const selected=ITEM_TYPES.find(x=>x.key===item),holderList=data.people.filter(h=>h.counts[item]>0);
  if(!holderList.length)panel.append(card(el("p","このアイテムの所持者はいません。","muted")));
  for(const h of data.people){
   if(!editable&&!h.counts[item])continue;
   const c=card(row(el("h3",h.name),el("strong",selected.icon+" "+h.counts[item]+"個","big")));
   if(editable)c.append(row(btn("−1",()=>update(()=>provider.changeItem(creator,mode,h.id,item,-1)),{disabled:h.counts[item]===0}),btn("＋1",()=>update(()=>provider.changeItem(creator,mode,h.id,item,1)),{primary:true})));
   panel.append(c);
  }
  if(editable)panel.append(card(btn("＋ 所持者を追加",()=>{const n=window.prompt("架空の所持者名（40文字以内）");if(n!==null)update(()=>provider.addPerson(creator,mode,n,item))})));
  panel.append(card(el("p","この試作版は個数操作のみ。取得時刻・有効期限・既存データ連携は次工程です。","muted")));
 }else if(tab==="progress"){
  panel.append(card(el("h2",data.snapshot.event.title),el("p","集計日（日本時間）："+data.filters.day,"muted")));
  for(const d of p.missions){const unit=d.mission.metric==="likes"?"回":"個",c=card(el("h3",d.mission.name),row(el("strong",d.recorded?fmt(d.count,unit):"未記録","big"),el("span",d.progress.total===null?"全達成数未確定":fmt(d.progress.total,unit)+"まで","muted")));
   if(d.progress.total!==null){const bar=el("progress");bar.max=d.progress.total;bar.value=Math.min(d.count,d.progress.total);bar.setAttribute("aria-label",d.mission.name+"の達成数");c.append(bar);c.append(el("p",d.recorded?"残り "+fmt(d.progress.remaining,unit):"達成数未記録","muted"))}
   if(editable){const actions=el("div","","actions");for(const n of [-1,1,5,10])actions.append(btn(n>0?"+"+n:String(n),()=>update(()=>provider.changeMission(creator,mode,d.mission.id,n)),{disabled:n<0&&d.count===0,primary:n>0}));actions.append(btn("数値修正",()=>{const raw=window.prompt("達成数（整数）",String(d.count));if(raw!==null){if(!/^\d{1,9}$/.test(raw.trim()))return say("0以上の整数を入力してください。");update(()=>provider.changeMission(creator,mode,d.mission.id,Number(raw.trim()),"set"))}},{cls:"full"}));c.append(actions)}
   panel.append(c)
  }
 }else if(tab==="comments"){
  const c=card(el("h2","定期コメント"),select("テンプレート",p.comment.templates.map(t=>[t.id,t.category+"｜"+t.name]),p.comment.template?.id||"",v=>{template=v;render()}),select("文字数上限",[["80","80文字"],["141","141文字"]],String(limit),v=>{limit=Number(v);render()}));
  panel.append(c);
  for(const msg of p.comment.messages){const area=el("textarea");area.readOnly=true;area.value=msg;area.setAttribute("aria-label","生成コメント");panel.append(card(row(el("small",msg.length+"/"+p.comment.limit+"文字","muted"),btn("コピー",()=>copy(msg),{primary:true})),area))}
  for(const err of p.comment.errors)panel.append(card(el("p",err,"muted")));
  panel.append(card(el("p","この画面内で共有された試作用の達成数を元に生成しています。TikTokへの自動送信はありません。","muted")));
 }else if(tab==="actual"){
  panel.append(card(el("h2","実績集計"),el("p","固定指標と記録済み実績を分けて表示します。","muted"),valueRow("ギフト換算実績",fmt(p.actual.coins,"コイン")),valueRow("ミッションポイント試算",fmt(p.actual.rewards.event_pt," pt"))));
  if(editable){const c=card(el("h3","確認済み実績（管理者のみ）"));for(const [field,label,unit] of [["actualCoins","実績コイン数","コイン"],["giftPoints","ギフトポイント"," pt"],["bonusPoints","ミッションポイント"," pt"]])c.append(row(el("span",label,"compact"),el("strong",p.record[field]===undefined?"未入力":fmt(p.record[field],unit)),btn("修正",()=>{const raw=window.prompt(label+"（空欄で未入力）",String(p.record[field]??""));if(raw===null)return;const s=raw.trim();if(s&&!/^\d{1,12}$/.test(s))return say("整数を入力してください。");update(()=>provider.setActual(creator,mode,field,s?Number(s):null))})));
   c.append(valueRow("確認済み合計",fmt(p.actual.totalPoints," pt")),btn(p.record.combine?"合算確認を取り消す":"合算可能と確認",()=>{if(p.record.combine||window.confirm("同じランキング・期間で重複せず加算できることを確認しましたか？"))update(()=>provider.setActual(creator,mode,"combine",!p.record.combine))},{disabled:!Number.isSafeInteger(p.record.giftPoints)||!Number.isSafeInteger(p.record.bonusPoints)}));panel.append(c)
  }
  for(const d of p.missions){const c=card(el("h3",d.mission.name),el("small","全達成時の固定指標","muted"));if(d.fixed.isGift)c.append(valueRow("必要総コイン数（固定）",fmt(d.fixed.coins,"コイン")));c.append(valueRow("ミッションポイント",fmt(d.fixed.missionPoints," pt")),valueRow("達成時の合計ポイント",fmt(d.fixed.total," pt")),el("small","記録済み実績","muted"));if(!d.actual)c.append(el("p","未記録","muted"));else{if(d.actual.isGift)c.append(valueRow("ギフト換算実績",fmt(d.actual.coins,"コイン")));c.append(valueRow("ミッションポイント試算",fmt(d.actual.missionPoints," pt")))}panel.append(c)}
 }
 panel.scrollTop=top;
}
$("creator").addEventListener("change",()=>{creator=$("creator").value;render();panel.scrollTop=0;say("配信者を切り替えました。")});
$("mode").addEventListener("change",()=>{mode=$("mode").value;render();say(mode==="view"?"閲覧専用モードです。":"管理モードです。")});
for(const b of $("tabs").querySelectorAll("button"))b.addEventListener("click",()=>switchTab(b.dataset.tab));
render();
