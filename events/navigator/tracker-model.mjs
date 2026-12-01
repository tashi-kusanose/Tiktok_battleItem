export function progress(m,count){
 const valid=n=>Number.isSafeInteger(n)&&n>0;
 const target=valid(m.target)?m.target:null,limit=valid(m.limit)?m.limit:null;
 const total=target&&limit&&Number.isSafeInteger(target*limit)?target*limit:null;
 const clears=target?Math.min(limit??Infinity,Math.floor(count/target)):null;
 const remaining=total===null?null:Math.max(0,total-count);
 const rewards=m.rewards.map(r=>({unit:r.unit,amount:clears!==null&&Number.isSafeInteger(r.amount)&&r.amount>=0&&Number.isSafeInteger(r.amount*clears)?r.amount*clears:null,maximum:total!==null&&Number.isSafeInteger(r.amount)&&Number.isSafeInteger(r.amount*limit)?r.amount*limit:null}));
 return {target,limit,total,clears,remaining,rewards,provisional:m.certainty!=="confirmed"};
}
export function jstDay(date=new Date()){return new Date(date.getTime()+9*3600000).toISOString().slice(0,10)}
export function filterMissions(event,filters){return event.missions.filter(m=>m.audience===filters.audience&&m.period===filters.period&&(!m.teamIds.length||m.teamIds.includes(filters.team))&&(!m.phaseIds.length||m.phaseIds.includes(filters.phase)))}
export function countKey(m,filters){return JSON.stringify([m.id,m.metric,m.target,m.limit,m.audience,m.period,m.teamIds,m.phaseIds,filters.team,m.period==="event"?"event":filters.phase,m.period==="day"?filters.day:""])}
export function copyRemaining(rows,counts,filters){
 const units={gift_quantity:"個",unique_people:"人",person_occurrences:"人（延べ）",likes:"いいね",follows:"件",minutes:"分",visits:"回",comments:"件",manual:"回"};
 return rows.map(m=>{const p=progress(m,counts[countKey(m,filters)]||0);return p.remaining===null?m.name+"：全達成数未確定（現在"+(counts[countKey(m,filters)]||0)+(units[m.metric]||"")+"）":p.remaining===0?m.name+"：達成"+(p.provisional?"（暫定）":""):m.name+"：残り"+p.remaining.toLocaleString("ja-JP")+(units[m.metric]||"")+(p.provisional?"（暫定）":"")}).join("｜");
}

// Phase 4-D: copy-ready, length-bounded, count-only comments.
export function commentMessages(event,rows,counts,filters,{kind="remaining",maxLength=80,missionId="",includeTitle=true}={}){
 const max=maxLength===141?141:80;
 const clean=s=>String(s??"").replace(/[\r\n\t]+/g," ").trim();
 const unsafe=s=>/コイン|coin|課金|購入|投げて|投げよう|円|¥|￥/iu.test(s);
 const shorten=(s,n)=>{let out="";for(const c of s){if(out.length+c.length>n-1)return out+"…";out+=c}return out};
 const names={gift_quantity:"ギフト個数",unique_people:"人数",person_occurrences:"延べ人数",likes:"Tap",follows:"フォロー",minutes:"配信時間",visits:"訪問",comments:"コメント",manual:"ミッション"};
 const units={gift_quantity:"個",unique_people:"人",person_occurrences:"人（延べ）",likes:"回",follows:"件",minutes:"分",visits:"回",comments:"件",manual:"回"};
 const rawTitle=clean(event.title),title=includeTitle&&rawTitle&&!unsafe(rawTitle)?shorten(rawTitle,22):"イベント";
 if(kind==="intro")return [title+"参加中！初見さんも気軽にコメント・Tapで楽しんでください♪"];
 if(kind==="thanks")return ["応援・コメントありがとうございます！一緒にイベントを楽しみましょう♪"];
 const prefix=title+(kind==="done"?"｜達成":"｜ミッション状況");
 const selected=rows.filter(m=>!missionId||m.id===missionId);
 const entries=[];
 for(const m of selected){
  const k=countKey(m,filters),recorded=Object.hasOwn(counts,k)&&Number.isSafeInteger(counts[k])&&counts[k]>=0;
  const p=progress(m,recorded?counts[k]:0),name=clean(m.name),gift=event.gifts.find(g=>g.id===m.giftId);
  let label=gift?clean(gift.name)+(m.metric==="unique_people"?"（人数）":m.metric==="person_occurrences"?"（延べ人数）":""):name;
  if(!label||unsafe(label))label=(names[m.metric]||"ミッション")+" "+(rows.indexOf(m)+1);
  if(kind==="done"&&(!recorded||p.remaining!==0||p.provisional))continue;
  if(kind==="remaining"&&recorded&&p.remaining===0&&!p.provisional)continue;
  const suffix=kind==="done"?"達成！":!recorded?"未記録":p.remaining===null?"上限未確定":p.remaining===0?"達成相当（暫定）":"残り"+p.remaining.toLocaleString("ja-JP")+(units[m.metric]||"")+(p.provisional?"（暫定）":"");
  const available=max-prefix.length-1-1-suffix.length;
  entries.push(shorten(label,Math.max(1,available))+"："+suffix);
 }
 if(!entries.length)return [kind==="done"?"確認済みの達成ミッションはありません。":"表示対象の未達成ミッションはありません。"];
 const messages=[];let current=prefix;
 for(const entry of entries){if(current.length+1+entry.length>max){messages.push(current);current=prefix}current+="｜"+entry}
 if(current!==prefix)messages.push(current);
 return messages;
}


// Phase 4-D: event-specific editable templates.
export function defaultCommentSettings(){return {maxLength:80,fanMark:"",templates:[
{id:"remaining",category:"ミッション状況",name:"残りミッション",kind:"remaining",enabled:true,text:"{イベント名}｜{残りミッション}"},
{id:"done",category:"達成報告",name:"達成報告",kind:"done",enabled:true,text:"{イベント名}｜{ミッション名}達成！{推しマ}"},
{id:"intro",category:"初見さん向け",name:"初見さん向け",kind:"static",enabled:true,text:"{イベント名}参加中！初見さんも気軽にコメント・Tapで楽しんでください♪{推しマ}"},
{id:"battle",category:"バトル中",name:"バトル中",kind:"static",enabled:true,text:"{イベント名}参戦中！応援ありがとうございます♪{推しマ}"},
{id:"thanks",category:"感謝",name:"感謝",kind:"static",enabled:true,text:"応援・コメントありがとうございます！{推しマ}"}
]}}

export function validCommentSettings(c){
 const obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
 const str=(x,min,max)=>typeof x==="string"&&x.trim().length>=min&&x.length<=max;
 if(!obj(c)||Object.keys(c).some(k=>!["maxLength","fanMark","templates"].includes(k))||![80,141].includes(c.maxLength)||!str(c.fanMark,0,24)||!Array.isArray(c.templates)||c.templates.length>40)return false;
 const ids=new Set();
 return c.templates.every(t=>{
  if(!obj(t)||Object.keys(t).some(k=>!["id","category","name","kind","enabled","text"].includes(k))||!str(t.id,1,60)||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(t.id)||ids.has(t.id)||!str(t.category,1,24)||!str(t.name,1,40)||!str(t.text,1,500)||!["remaining","done","static"].includes(t.kind)||typeof t.enabled!=="boolean")return false;
  ids.add(t.id);const tokens=[...t.text.matchAll(/\{([^{}]+)\}/g)].map(m=>m[1]);const allowed=["イベント名","推しマ",...(t.kind==="remaining"?["残りミッション","ミッション名","残り数"]:t.kind==="done"?["ミッション名"]:[])];
  if(tokens.some(k=>!allowed.includes(k))||/[{}]/.test(t.text.replace(/\{[^{}]+\}/g,"")))return false;
  if(t.kind==="remaining"&&!tokens.some(k=>["残りミッション","残り数"].includes(k)))return false;
  if(t.kind==="done"&&!tokens.includes("ミッション名"))return false;
  return !/コイン|coin|課金|購入|投げて|投げよう|円|¥|￥/iu.test(t.text+" "+c.fanMark);
 });
}

export function eventCommentDefaults(event){
 const c=defaultCommentSettings(),unsafe=s=>/コイン|coin|課金|購入|投げて|投げよう|円|¥|￥|[{}]/iu.test(s);
 const clean=s=>typeof s==="string"?s.replace(/[\r\n\t]+/g," ").trim():"";
 const title=clean(event.title),titleSize=title&&!unsafe(title)?title.length:0;
 const validName=s=>s&&s.length<=32&&!unsafe(s);
 const rows=Array.isArray(event.missions)?event.missions:[];
 const gifts=Array.isArray(event.gifts)?event.gifts:[];
 const available=gifts.filter(g=>["confirmed","provisional"].includes(g.certainty)&&validName(clean(g.name)));
 const missionRows=rows.filter(m=>["confirmed","provisional"].includes(m.certainty));
 const referenced=new Set(missionRows.map(m=>m.giftId).filter(Boolean));
 const named=[...new Set(available.filter(g=>referenced.has(g.id)).map(g=>clean(g.name)))];
 const giftNames=named.length?named:[...new Set(available.map(g=>clean(g.name)))];
 const has=metric=>missionRows.some(m=>m.metric===metric);
 const fit=body=>body.replaceAll("{イベント名}",title&&!unsafe(title)?title:"").replaceAll("{推しマ}","").length<=80;
 const add=(id,category,name,text)=>{const t={id,category,name,kind:"static",enabled:true,text};if(fit(text)&&validCommentSettings({...c,templates:[t]}))c.templates.push(t)};
 const activities=[...(has("likes")?["Tap"]:[]),...(has("follows")?["フォロー"]:[])];
 const intro=c.templates.find(t=>t.id==="intro");
 intro.text="{イベント名}参加中！初見さんも気軽に"+(activities.includes("Tap")?"コメント・Tap":"コメント")+"で楽しんでください♪{推しマ}";
 if(!fit(intro.text))intro.text="イベント参加中！初見さんも気軽にコメントしてください♪{推しマ}";
 const battle=c.templates.find(t=>t.id==="battle");
 if(giftNames.length)battle.text="{イベント名}参戦中！対象ギフトはイベント情報で確認できます♪{推しマ}";
 if(!fit(battle.text))battle.text="イベント参戦中！応援ありがとうございます♪{推しマ}";
 if(!rows.length)c.templates=c.templates.filter(t=>!["remaining","done"].includes(t.kind));
 for(let i=0;i<giftNames.length&&i<12;i++){
  const g=giftNames[i];let text="{イベント名}｜対象ギフト："+g+"。イベント情報で条件を確認できます♪{推しマ}";
  if(!fit(text))text="イベント対象ギフト："+g+"。条件はイベント情報で確認してください♪{推しマ}";
  add("event-gift-"+(i+1),"対象ギフト",g+"の案内",text);
 }
 if(has("likes"))add("event-tap","ミッション案内","Tapミッション","{イベント名}｜Tap（いいね）ミッションあり！気軽に参加してください♪{推しマ}");
 if(has("follows"))add("event-follow","ミッション案内","フォローミッション","{イベント名}｜フォローミッションあり！気になる方はフォローもぜひ♪{推しマ}");
 if(has("minutes"))add("event-minutes","ミッション案内","配信時間ミッション","{イベント名}｜配信時間のミッションもあります。ゆっくり楽しんでください♪{推しマ}");
 if(has("visits"))add("event-visits","ミッション案内","訪問ミッション","{イベント名}｜訪問ミッションがあります。条件はイベント情報で確認できます♪{推しマ}");
 if(has("comments"))add("event-comments","ミッション案内","コメントミッション","{イベント名}｜コメントミッションあり！気軽にコメントしてください♪{推しマ}");
 if(missionRows.some(m=>m.period==="day"))add("event-daily","ミッション案内","デイリーミッション","{イベント名}｜デイリーミッションの内容はイベント情報で確認できます♪{推しマ}");
 if(missionRows.some(m=>m.period==="phase"))add("event-phase","ミッション案内","期間別ミッション","{イベント名}｜ラウンド・期間別ミッションはイベント情報で確認できます♪{推しマ}");
 if(missionRows.some(m=>m.period==="event"))add("event-period","ミッション案内","イベント期間ミッション","{イベント名}｜イベント期間のミッションも確認してみてください♪{推しマ}");
 return c;
}

export function getCommentSettings(event){const c=event.presentation?.comments;return c===undefined?eventCommentDefaults(event):validCommentSettings(c)?JSON.parse(JSON.stringify(c)):{maxLength:80,fanMark:"",templates:[]}}

export function renderCommentTemplate(event,rows,counts,filters,template,{maxLength,includeTitle=true,fanMark=""}={}){
 const max=maxLength===141?141:80,unsafe=s=>/コイン|coin|課金|購入|投げて|投げよう|円|¥|￥/iu.test(s);
 const clean=s=>String(s??"").replace(/[\r\n\t]+/g," ").trim();
 const title=includeTitle&&!unsafe(clean(event.title))?clean(event.title):"";
 const unit={gift_quantity:"個",unique_people:"人",person_occurrences:"人（延べ）",likes:"回",follows:"件",minutes:"分",visits:"回",comments:"件",manual:"回"};
 const fallback={gift_quantity:"ギフト",unique_people:"人数",person_occurrences:"延べ人数",likes:"Tap",follows:"フォロー",minutes:"配信時間",visits:"訪問",comments:"コメント",manual:"ミッション"};
 const fit=(value,vars={})=>clean(value.replace(/\{([^{}]+)\}/g,(_,k)=>({"イベント名":title,"推しマ":fanMark,...vars})[k]??"")).replace(/^[｜|\s]+|[｜|\s]+$/g,"").trim();
 const messages=[],errors=[];
 const push=s=>{if(!s)return;if(unsafe(s)){errors.push("コイン・課金関連の表現はコピー対象外です。");return}if(s.length>max){errors.push("文字数超過（"+s.length+"/"+max+"）：文章またはイベント名を短くしてください。");return}messages.push(s)};
 if(!validCommentSettings({maxLength:max,fanMark,templates:[template]}))return {messages:[],errors:["テンプレートの設定を確認してください。"]};
 if(template.kind==="static"){push(fit(template.text));return {messages,errors}}
 const items=[];
 for(const m of rows){
  const k=countKey(m,filters),recorded=Object.hasOwn(counts,k)&&Number.isSafeInteger(counts[k])&&counts[k]>=0,p=progress(m,recorded?counts[k]:0);
  const gift=event.gifts.find(g=>g.id===m.giftId);let name=clean(gift?.name||m.name);
  if(gift&&["unique_people","person_occurrences"].includes(m.metric))name+="（"+(m.metric==="unique_people"?"人数":"延べ人数")+"）";
  if(!name||unsafe(name))name=fallback[m.metric]||"ミッション";
  if(template.kind==="done"&&(!recorded||p.remaining!==0||p.provisional))continue;
  if(template.kind==="remaining"&&recorded&&p.remaining===0&&!p.provisional)continue;
  const remain=!recorded?"未記録":p.remaining===null?"上限未確定":p.remaining===0?"達成相当（暫定）":"残り"+p.remaining.toLocaleString("ja-JP")+(unit[m.metric]||"")+(p.provisional?"（暫定）":"");
  items.push({name,remain,line:name+"："+remain});
 }
 if(!items.length)return {messages:[],errors:[template.kind==="done"?"確認済みの達成ミッションはありません。":"表示対象の未達成ミッションはありません。"]};
 const perItem=template.text.includes("{ミッション名}")||template.text.includes("{残り数}")||template.kind==="done";
 if(perItem)for(const i of items)push(fit(template.text,{"ミッション名":i.name,"残り数":i.remain,"残りミッション":i.line}));
 else{let group=[];for(const i of items){const next=[...group,i.line];if(group.length&&fit(template.text,{"残りミッション":next.join("｜")}).length>max){push(fit(template.text,{"残りミッション":group.join("｜")}));group=[]}group.push(i.line)}if(group.length)push(fit(template.text,{"残りミッション":group.join("｜")}))}
 return {messages,errors:[...new Set(errors)]};
}

// Additional candidates: distinct from defaults, bounded batches, no overwrite.
export function eventCommentCandidates(event,config,batchSize=5){
 const max=config.maxLength===141?141:80,remaining=Math.max(0,40-config.templates.length);
 const unsafe=s=>/コイン|coin|課金|購入|投げて|投げよう|円|¥|￥|[{}]/iu.test(s);
 const clean=s=>typeof s==="string"?s.replace(/[\r\n\t]+/g," ").trim():"";
 const allowed=x=>["confirmed","provisional"].includes(x.certainty);
 const stableId=(key)=>{let n=2166136261;for(const c of key)n=Math.imul(n^c.codePointAt(0),16777619);return "candidate-"+(n>>>0).toString(36)};
 const candidates=[...eventCommentDefaults(event).templates];
 const add=(key,category,name,text)=>{
  const t={id:stableId(key),category,name:name.slice(0,40),kind:"static",enabled:true,text};
  if(validCommentSettings({maxLength:max,fanMark:config.fanMark,templates:[t]})&&renderCommentTemplate(event,[],{}, {},t,{maxLength:max,fanMark:config.fanMark}).messages.length)candidates.push(t)
 };
 const gifts=event.gifts.filter(g=>allowed(g)&&clean(g.name)&&!unsafe(clean(g.name))&&clean(g.name).length<=32);
 const missions=event.missions.filter(allowed);
 const periodName={day:"デイリー",phase:"期間別",event:"イベント期間"};
 const unit={gift_quantity:"個",unique_people:"人",person_occurrences:"人（延べ）",likes:"回",follows:"件",minutes:"分",visits:"回",comments:"件"};
 const byId=new Map(gifts.map(g=>[g.id,g]));
 // One distinct guide per actual mission condition, without implying a team-specific target applies to everyone.
 for(const m of missions){
  const name=clean(m.name),gift=byId.get(m.giftId),period=periodName[m.period]||"ミッション",audience=m.audience==="viewer"?"視聴者向け":"配信者向け";
  if(!name||unsafe(name)||name.length>42||(m.giftId&&!gift))continue;
  const teams=m.teamIds?.length?"チーム別・":"";
  const detail=m.certainty==="confirmed"?"条件はイベント情報で確認♪":"（暫定）条件はイベント情報で確認♪";
  add("mission:"+m.audience+":"+m.period+":"+name+":"+teams,"ミッション詳細",name+"の案内",period+"｜"+teams+audience+"「"+name+"」"+detail+"{推しマ}");
 }
 // Alternative wording grounded in named event gifts, rather than re-adding the default text.
 for(const g of gifts){
  const name=clean(g.name);
  add("gift:"+g.id,"ギフト案内",name+"の確認","イベント対象ギフト「"+name+"」♪ 対象メンバー・達成条件はイベント情報でご確認ください{推しマ}");
 }
 if(missions.some(m=>m.metric==="likes"))add("tap","Tap","Tapの案内","Tap（いいね）もイベントミッションの対象です♪ 初見さんも気軽に楽しんでください{推しマ}");
 if(missions.some(m=>m.metric==="follows"))add("follow","フォロー","フォローの案内","フォローミッションもあります♪ 気になる方はイベント情報をご確認ください{推しマ}");
 const ids=new Set(config.templates.map(t=>t.id)),texts=new Set(config.templates.map(t=>t.text.trim())),fresh=[];
 for(const t of candidates){
  if(ids.has(t.id)||texts.has(t.text.trim()))continue;
  if(t.kind==="static"&&!renderCommentTemplate(event,[],{}, {},t,{maxLength:max,fanMark:config.fanMark}).messages.length)continue;
  ids.add(t.id);texts.add(t.text.trim());fresh.push(t);
 }
 return {available:fresh.length,capacity:remaining,templates:fresh.slice(0,Math.min(remaining,batchSize))};
}
