import {missionBreakdown} from "./summary-model.mjs";
export const categoryDefinitions=[["overview","概要"],["schedule","日程"],["teams","チーム"],["gifts","ギフト"],["missions","ミッション"],["points","ポイント獲得方法"],["bonus","ボーナス"],["rankings","ランキング"],["rewards","特典"]];
export function categorySettings(event){const raw=event.presentation?.categories||[];const known=new Map(categoryDefinitions);const rows=raw.filter(r=>known.has(r.key)).map(r=>({key:r.key,label:r.label,mode:r.key==="overview"?"show":r.mode}));for(const [key,label] of categoryDefinitions)if(!rows.some(r=>r.key===key))rows.push({key,label,mode:"show"});return rows;}
export function generateEventPage(event,shape,validate,images={},isPublic=false,initialSection="overview"){
  if(!shape(event))throw Error("イベントデータの形式が不正です。");
  const errors=validate(event);if(errors.length)throw Error("入力確認で修正してください："+errors.slice(0,8).join(" / "));
  const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const image=(slot,css,alt)=>{const src=Object.hasOwn(images,slot)?images[slot]:null;return typeof src==="string"&&src.length<=350000&&/^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/.test(src)?`<img class="${css}" src="${src}" alt="${esc(alt)}">`:""};
  const fmt=x=>x===null||x===undefined?"未確定":typeof x==="number"?x.toLocaleString("ja-JP"):String(x);
  const labels={creator:"配信者",viewer:"視聴者",confirmed:"確認済み",provisional:"暫定・要確認",conflict:"資料不一致",unknown:"未確認",day:"日次",phase:"ラウンド内",event:"イベント期間",gift_quantity:"ギフト個数",unique_people:"異なる視聴者数",person_occurrences:"延べ人数",likes:"いいね",follows:"フォロー",minutes:"分",visits:"訪問",comments:"コメント",manual:"手動判定",coins:"コイン",diamonds:"ダイヤモンド",event_pt:"イベントpt",support_pt:"応援pt",vote_ticket:"通常投票券",special_ticket:"特別投票券",lottery_pt:"抽選pt"};
  const l=x=>labels[x]||x;
  const scope=x=>`${l(x.audience)}｜${l(x.certainty)}｜日程：${x.phaseIds.length?x.phaseIds.map(id=>event.phases.find(p=>p.id===id)?.name||id).join("、"):"全対象"}｜チーム：${x.teamIds.length?x.teamIds.map(id=>event.teams.find(t=>t.id===id)?.name||id).join("、"):"全対象"}`;
  const tile=(title,body,meta="",note="")=>`<article class="tile"><h3>${esc(title)}</h3>${meta?`<p class="meta">${esc(meta)}</p>`:""}<p class="value">${esc(body)}</p>${note?`<p class="note">${esc(note)}</p>`:""}</article>`;
  const date=x=>x?x.slice(0,16).replace("T"," ")+" JST":"未確定";
  const settings=categorySettings(event),setting=k=>settings.find(x=>x.key===k);
  let sections=[{key:"overview",label:"概要",groups:[{label:"概要",cards:[tile("イベント概要",event.summary||"概要未登録",event.phases.length===1&&setting("schedule").mode==="show"?date(event.phases[0].start)+" ～ "+date(event.phases[0].end)+"（終了時刻を含まない）":"")]}]}];
  const add=(key,label,rows,fn)=>{if(rows.length)sections.push({key,label,groups:[{label,cards:rows.map(fn)}]})};
  const missionGroups=new Map();
  const teamOrder=event.teams.map(t=>t.id);
  for(const m of event.missions){
    const ids=[...m.teamIds].sort((a,b)=>teamOrder.indexOf(a)-teamOrder.indexOf(b));
    const key=JSON.stringify([m.audience,m.period,ids]);
    if(!missionGroups.has(key))missionGroups.set(key,{audience:m.audience,period:m.period,ids,rows:[]});
    missionGroups.get(key).rows.push(m);
  }

  add("schedule","日程",event.phases,p=>tile(p.name,`${date(p.start)} ～ ${date(p.end)}`,"終了時刻は含みません"));
  add("teams","チーム",event.teams,t=>tile(t.name,""));
  if(event.gifts.length)sections.push({key:"gifts",label:"ギフト",grid:true,groups:[{label:"ギフト",cards:event.gifts.map(g=>{
    const pic=image("gift-"+g.id,"gift-grid-image",g.name);
    return '<article class="gift-grid-card">'+(pic||'<div class="gift-placeholder" aria-hidden="true">◇</div>')+'<h3>'+esc(g.name)+'</h3><p class="gift-price">'+esc(g.coins===null?"価格未確定":fmt(g.coins)+" コイン")+'</p><p class="gift-meta">'+esc(scope(g))+'</p></article>';
  })}]});
  const missionCard=m=>{
    const b=missionBreakdown(event,m),gift=m.giftId?event.gifts.find(g=>g.id===m.giftId):null;
    const point=(n,u="pt")=>fmt(n)+(n===null?"":" "+u);
    const lines=[`${l(m.period)}｜${m.metric==="likes"?"Tap（いいね）":l(m.metric)}`,`1回：${fmt(m.target)} ／ 上限：${fmt(m.limit)} 回`,gift?"対象ギフト："+gift.name:"",...m.rewards.map(r=>`1回の報酬：${fmt(r.amount)} ${l(r.unit)}`)].filter(Boolean);
    lines.push("","【全回数達成時】", "全達成数："+fmt(b.target)+(b.confirmed?"":"（暫定・要確認）"));
    if(b.isGift)lines.push((b.minimum?"必要コイン数（最低目安）":"必要コイン数")+"："+point(b.coins,"コイン"),"ギフトポイント："+point(b.direct));
    else if(!b.noDirect)lines.push("条件による追加ポイント："+point(b.direct));
    if(m.rewards.some(r=>r.unit==="event_pt"))lines.push("ミッションポイント："+point(b.missionPoints));
    for(const r of b.rewards.filter(r=>r.unit!=="event_pt"))lines.push(l(r.unit)+"："+point(r.amount,r.unit.includes("ticket")?"枚":"pt"));
    if(m.rewards.some(r=>r.unit==="event_pt")||b.isGift)lines.push("合計獲得ポイント："+point(b.total));
    if(b.referenceRewards.some(r=>r.amount!==null))lines.push("","【登録値による暫定試算・公式条件要確認】",...b.referenceRewards.filter(r=>r.amount!==null).map(r=>(r.unit==="event_pt"?"ミッションポイント":l(r.unit))+"："+point(r.amount,r.unit.includes("ticket")?"枚":"pt")));
    for(const c of b.scenarios)lines.push("", "条件付き参考試算：換算率 "+c.rate+" pt/単位", "追加ポイント："+point(c.points)+"｜合計："+point(c.total),c.note,"（上限・倍率なし、同じランキングで加算できる場合。共有上限は要確認）");
    return tile(m.name,lines.join("\n"),scope(m),m.note)
  };
  if(missionGroups.size){
    const grouped=[...missionGroups.values()];
    const audiences=["creator","viewer"].filter(a=>grouped.some(g=>g.audience===a)).map(a=>{
      const periods=new Map();
      for(const g of grouped.filter(g=>g.audience===a)){
        const period=g.period==="day"?"デイリー":g.period==="phase"&&g.rows.every(m=>/週間/.test(m.note||""))?"週間":l(g.period);
        if(!periods.has(period))periods.set(period,[]);
        periods.get(period).push({label:g.ids.length?g.ids.map(id=>event.teams.find(t=>t.id===id)?.name||id).join(" & "):"全チーム",cards:g.rows.map(missionCard),titles:g.rows.map(m=>m.name)});
      }
      return {label:a==="creator"?"配信者向け":"視聴者向け",children:[...periods.entries()].sort(([a],[b])=>(a==="デイリー"?0:a==="週間"?1:2)-(b==="デイリー"?0:b==="週間"?1:2)).map(([label,children])=>({label,children}))};
    });
    sections.push({key:"missions",label:"ミッション",audiences,groups:[]});
  }
  const pointUnit=x=>({coins:"コイン",diamonds:"ダイヤモンド",likes:"いいね",vote_ticket:"通常投票券",special_ticket:"特別投票券"}[x]||"");
  const pointRows=event.pointRules.map(r=>{
    const full=r.note.trim(), ranking=full.match(/^([^。\n]{1,40}ランキング)[。\n]/),note=ranking?full.slice(ranking[0].length).trim():full;
    const first=note.split(/[。\n]/)[0]||"";
    const condition=first.replace(/と\s*(?:1名|1人|1コイン|1ダイヤ(?:モンド)?|1いいね|1枚)\s*[=＝].*$/u,"").replace(/[：:]\s*(?:1名|1人|1コイン|1ダイヤ(?:モンド)?|1いいね|1枚)\s*[=＝].*$/u,"").trim();
    const isMission=/ミッション/.test(condition),isGift=/ギフト/.test(condition),isMember=/ファン|メンバー/.test(condition)&&!isGift;
    const category=isMission?"ミッションを達成する":isGift?"ギフトを受け取る":isMember?"ファンクラブ・ファンを増やす":ranking?ranking[1]:"その他のポイント獲得方法";
    const unit=pointUnit(r.input),person=/1名|1人/.test(note),basis=r.rate===null?"":unit?"1"+unit+"につき":person?"1名につき":"条件達成時の換算値";
    const amount=r.rate!==null?fmt(r.rate):r.cap!==null?"最大"+fmt(r.cap):null;
    const output=r.output==="event_pt"?"pt":l(r.output);
    const cap=r.cap!==null?(r.capPeriod==="event"?"期間中":r.capPeriod==="day"?"1日":/週間/.test(note)?"1週間":"ラウンド内")+"最大"+fmt(r.cap)+" "+output:/上限なし/.test(note)?"上限なし":/チーム別.{0,12}上限/.test(note)?"チーム別上限あり":"上限未確認";
    return {r,ranking:ranking?.[1]||"",category,title:condition||(unit?unit+"によるポイント獲得":"ポイント獲得条件（詳細確認）"),basis,amount,output,cap,full};
  });
  if(pointRows.length)sections.push({key:"points",label:"ポイント獲得方法",pointRows,groups:[]});
  add("bonus","ボーナス",event.multipliers,w=>tile(`${w.start} ～ ${w.end} JST`,`${fmt(w.factor)} 倍\n対象：${w.pointRuleIds.map(id=>{const r=event.pointRules.find(p=>p.id===id);return r?l(r.input)+" → "+l(r.output):id}).join("、")}`,scope(w),w.note));
  const rankings=event.rewards.filter(r=>r.id.startsWith("ranking-info-"));
  const rewards=event.rewards.filter(r=>!r.id.startsWith("ranking-info-"));
  if(rankings.length)sections.push({key:"rankings",label:"ランキング",popup:true,groups:[{label:"ランキング",titles:rankings.map(r=>r.name),cards:rankings.map(r=>tile(r.name,r.description,"資料から整理・公開前に要確認"))}]});
  if(rewards.length)sections.push({key:"rewards",label:"特典",popup:true,groups:[{label:"特典",titles:rewards.map(r=>r.name),cards:rewards.map(r=>tile(r.name,r.description))}]});
  const allSections=new Map(sections.map(s=>[s.key,s]));
  const merged=settings.filter(r=>r.mode==="merge"&&allSections.has(r.key)).map(r=>({...allSections.get(r.key),label:r.label}));
  sections=settings.filter(r=>r.mode==="show"&&allSections.has(r.key)).map(r=>({...allSections.get(r.key),label:r.label}));
  if(!sections.some(s=>s.key===initialSection))initialSection="overview";
  const columnCount=Math.min(4,sections.length<=4?sections.length:sections.length===5||sections.length===6?3:4);
  const accent=/^#[0-9a-fA-F]{6}$/.test(event.presentation.accent)?event.presentation.accent:"#69C9D0";
  const rules=sections.map(s=>`#tab-${s.key}:checked~.panels #panel-${s.key}{display:flex}#tab-${s.key}:checked~.tabs label[for="tab-${s.key}"]{background:#203344;border-color:var(--accent);color:#fff}#tab-${s.key}:focus-visible~.tabs label[for="tab-${s.key}"]{outline:2px solid white;outline-offset:2px}`).join("\n");
  const radio=sections.map((s,i)=>`<input class="tab-radio" type="radio" name="section" id="tab-${s.key}" aria-label="${esc(s.label)}" ${s.key===initialSection?"checked":""}>`).join("");
  const tabs=sections.map(s=>`<label for="tab-${s.key}">${esc(s.label)}</label>`).join("");
  const pagingRules=[];
  const pager=(cards,prefix)=>{
    if(cards.length===1)return '<div class="page-card single-card"><div class="card-body" tabindex="0">'+cards[0]+'</div></div>';
    const controls=cards.map((_,i)=>'<input class="tab-radio" type="radio" name="'+prefix+'" id="'+prefix+'-'+i+'" aria-label="'+(i+1)+' / '+cards.length+'" '+(i===0?'checked':'')+'>').join("");
    const items=cards.map((card,i)=>{
      const id=prefix+"-"+i;
      pagingRules.push("#"+id+":checked~.cards #card-"+id+"{display:flex}");
      const prev=i?'<label for="'+prefix+'-'+(i-1)+'">‹ 前へ</label>':'<span class="inactive">‹ 前へ</span>';
      const next=i<cards.length-1?'<label for="'+prefix+'-'+(i+1)+'">次へ ›</label>':'<span class="inactive">次へ ›</span>';
      return '<div class="page-card" id="card-'+id+'"><div class="card-body" tabindex="0">'+card+'</div><div class="pager">'+prev+'<span>'+String(i+1)+' / '+cards.length+'</span>'+next+'</div></div>';
    }).join("");
    return controls+'<div class="cards">'+items+'</div>';
  };
  const popupGrid=(group,prefix)=>{
    const buttons=group.cards.map((_,i)=>'<button class="detail-button" type="button" popovertarget="'+prefix+'-'+i+'"><span>'+esc(group.titles[i])+'</span><span class="detail-arrow" aria-hidden="true">›</span></button>').join("");
    const details=group.cards.map((card,i)=>{
      const id=prefix+"-"+i;
      return '<div class="detail-popup" popover="auto" id="'+id+'" role="dialog" aria-label="'+esc(group.titles[i])+'"><div class="detail-head"><span>詳細情報</span><button type="button" class="detail-close" popovertarget="'+id+'" popovertargetaction="hide" aria-label="詳細を閉じる" autofocus>閉じる ×</button></div><div class="detail-body" tabindex="0">'+card+'</div></div>';
    }).join("");
    return '<div class="detail-list" aria-label="詳細項目一覧"><div class="detail-grid">'+buttons+'</div>'+details+'</div>';
  };
  const selectLevel=(nodes,prefix,level=0)=>{
    const kind=["audience","period","team"][level]||"team";
    const render=(n,i)=>n.children?selectLevel(n.children,prefix+"-"+i,level+1):popupGrid(n,"detail-"+prefix+"-"+i);
    if(nodes.length===1){
      const label=level===2&&nodes[0].label!=="全チーム"?'<div class="single-selection">'+esc(nodes[0].label)+'</div>':"";
      return label+render(nodes[0],0);
    }
    const controls=nodes.map((n,i)=>'<input class="tab-radio" type="radio" name="'+prefix+'" id="'+prefix+'-'+i+'" aria-label="'+esc(n.label)+'" '+(i===0?'checked':'')+'>').join("");
    const buttons=nodes.map((n,i)=>'<label for="'+prefix+'-'+i+'">'+esc(n.label)+'</label>').join("");
    const bodies=nodes.map((n,i)=>{
      const id=prefix+"-"+i;
      pagingRules.push("#"+id+":checked~.choice-pages > #content-"+id+"{display:flex}#"+id+":checked~.choice-tabs > label[for='"+id+"']{border-color:var(--accent-light);background:#263a50;color:#fff}#"+id+":focus-visible~.choice-tabs > label[for='"+id+"']{outline:2px solid white}");
      return '<div class="choice-page" id="content-'+id+'">'+render(n,i)+'</div>';
    }).join("");
    return '<div class="choice-level">'+controls+'<div class="choice-tabs '+kind+'-tabs" aria-label="'+["対象","期間","チーム"][level]+'">'+buttons+'</div><div class="choice-pages">'+bodies+'</div></div>';
  };
  const pointContent=rows=>{
    const groups=new Map();
    for(const row of rows){
      const key=JSON.stringify([row.ranking,row.category,row.r.audience]);
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(row);
    }
    const body=[...groups.values()].map((items,i)=>{
      const first=items[0];
      return '<article class="point-group"><h3>'+esc(first.category)+'</h3>'+(first.ranking&&first.ranking!==first.category?'<p class="point-context">'+esc(first.ranking)+'</p>':'')+items.map((x,j)=>{
        const id="point-detail-"+i+"-"+j;
        const amount=x.amount!==null?'<strong class="point-number">'+esc(x.amount)+' <small>'+esc(x.output)+'</small></strong>':'<strong class="point-unknown">'+esc(x.cap==="チーム別上限あり"?"チーム別上限あり":"条件別・要確認")+'</strong>';
        const status=x.r.certainty==="confirmed"?"確認済み":l(x.r.certainty);
        return '<div class="point-line"><button type="button" class="point-row" popovertarget="'+id+'"><span class="point-condition"><span>'+esc(x.title)+'</span><small>'+esc([x.basis,x.cap,status].filter(Boolean).join(" / "))+'</small></span>'+amount+'<span class="detail-arrow" aria-hidden="true">›</span></button><div class="detail-popup" popover="auto" id="'+id+'" role="dialog" aria-label="'+esc(x.title)+'"><div class="detail-head"><span>ポイント獲得条件</span><button type="button" class="detail-close" popovertarget="'+id+'" popovertargetaction="hide" autofocus>閉じる ×</button></div><div class="detail-body" tabindex="0">'+tile(x.title,x.full||"詳細未登録",scope(x.r),x.cap)+'</div></div></div>';
      }).join("")+'</article>';
    }).join("");
    return '<div class="point-list" tabindex="0" aria-label="ポイント獲得方法一覧">'+body+'</div>';
  };
  const flatten=n=>n.children?n.children.flatMap(flatten):n.cards||[];
  const overviewContent=s=>{
    const body=s.groups[0].cards.join("");
    const integrated=merged.map((m,i)=>{
      if(m.key==="teams")return '<article class="overview-merge"><h3>'+esc(m.label)+'</h3><div class="team-chips">'+event.teams.map(t=>'<span>'+esc(t.name)+'</span>').join("")+'</div></article>';
      if(m.key==="schedule")return '<article class="overview-merge"><h3>'+esc(m.label)+'</h3>'+event.phases.map(p=>'<div class="merge-date"><strong>'+esc(p.name)+'</strong><span>'+esc(date(p.start)+" ～ "+date(p.end))+'</span></div>').join("")+'</article>';
      let cards=m.pointRows?m.pointRows.map(x=>tile(x.title,[x.amount===null?"要確認":x.amount+" "+x.output,x.basis,x.cap].filter(Boolean).join(" / "),scope(x.r),x.full)):m.audiences?m.audiences.flatMap(flatten):m.groups.flatMap(flatten);
      const id="overview-merge-"+i;
      return '<article class="overview-merge"><button class="detail-button merge-button" type="button" popovertarget="'+id+'"><span>'+esc(m.label)+'</span><span class="detail-arrow" aria-hidden="true">›</span></button><div class="detail-popup" popover="auto" id="'+id+'" role="dialog" aria-label="'+esc(m.label)+'"><div class="detail-head"><span>'+esc(m.label)+'</span><button type="button" class="detail-close" popovertarget="'+id+'" popovertargetaction="hide" autofocus>閉じる ×</button></div><div class="detail-body merged-body" tabindex="0">'+cards.join("")+'</div></div></article>';
    }).join("");
    return '<div class="overview-scroll" tabindex="0">'+body+integrated+'</div>';
  };
  const groupContent=s=>{
    if(s.key==="overview")return overviewContent(s);
    if(s.pointRows)return pointContent(s.pointRows);
    if(s.grid)return '<div class="gift-grid-scroll" tabindex="0" aria-label="イベントギフト一覧"><div class="gift-grid">'+s.groups[0].cards.join("")+'</div></div>';
    if(s.audiences)return selectLevel(s.audiences,"mission-audience");
    if(s.popup)return popupGrid(s.groups[0],"detail-"+s.key);
    if(s.groups.length===1)return pager(s.groups[0].cards,"page-"+s.key+"-0");
    const controls=s.groups.map((g,i)=>'<input class="tab-radio" type="radio" name="group-'+s.key+'" id="group-'+s.key+'-'+i+'" aria-label="'+esc(g.label)+'" '+(i===0?'checked':'')+'>').join("");
    const labels=s.groups.map((g,i)=>'<label for="group-'+s.key+'-'+i+'">'+esc(g.label)+'</label>').join("");
    const groups=s.groups.map((g,i)=>{const id="group-"+s.key+"-"+i;pagingRules.push("#"+id+":checked~.group-pages #content-"+id+"{display:flex}#"+id+":checked~.group-tabs label[for='"+id+"']{border-color:var(--accent-light);background:#263a50;color:#fff}#"+id+":focus-visible~.group-tabs label[for='"+id+"']{outline:2px solid white}");return '<div class="group-page" id="content-'+id+'">'+pager(g.cards,"page-"+s.key+"-"+i)+'</div>'}).join("");
    return controls+'<div class="group-tabs" aria-label="対象・期間・チーム">'+labels+'</div><div class="group-pages">'+groups+'</div>';
  };
  const panels=sections.map(s=>'<section class="panel" id="panel-'+s.key+'" aria-label="'+esc(s.label)+'"><h2>'+esc(s.label)+'</h2>'+groupContent(s)+'</section>').join("");
  return `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'"><title>${esc(event.title)}${isPublic?" | イベントガイド":" | 下書きプレビュー"}</title><style>
:root{color-scheme:dark;--accent:${accent};font-family:system-ui,-apple-system,sans-serif;background:#080e18;color:#f0f5fc}*{box-sizing:border-box}body{margin:0}.app{position:relative;max-width:760px;margin:0 auto;height:100vh;height:100dvh;display:flex;flex-direction:column;gap:10px;padding:12px 14px max(12px,env(safe-area-inset-bottom));overflow:hidden}.hero{flex:none;border:1px solid var(--accent);border-radius:19px;padding:15px;background:linear-gradient(140deg,#182b3e,#0d1524);overflow:hidden}.eyebrow{color:#dce8f3;font-size:10px;font-weight:800;letter-spacing:1.8px}.hero h1{font-size:clamp(18px,5vw,30px);line-height:1.22;margin:7px 0;overflow-wrap:anywhere;font-size:clamp(15px,4.5vw,26px);max-height:none;overflow-wrap:anywhere}.draft{display:inline-block;font-size:11px;color:#ffe4b0;background:#49361b;border-radius:6px;padding:4px 8px}.tab-radio{position:absolute;width:1px;height:1px;opacity:0;pointer-events:none}.tabs{flex:none;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}.tabs label{display:flex;justify-content:center;align-items:center;text-align:center;min-height:38px;padding:6px 2px;border:1px solid #31435b;background:#162234;border-radius:9px;font-size:12px;font-weight:700;cursor:pointer}.panels{flex:1;min-height:0;overflow:auto;border:1px solid #29394e;border-radius:15px;background:#101b2a;padding:12px;overscroll-behavior:contain}.panel{display:none}.panel h2{font-size:16px;margin:0 0 10px}.tile{background:#18263a;border:1px solid #33455c;border-left:3px solid var(--accent);border-radius:11px;padding:12px;margin-bottom:9px;overflow-wrap:anywhere}.tile h3{font-size:15px;margin:0 0 6px;line-height:1.4}.tile p{white-space:pre-wrap;line-height:1.65;margin:6px 0;font-size:13px}.tile .meta{font-size:11px;color:#b9c9df}.tile .note{color:#d3deed}.tile .value{font-weight:650}.foot{flex:none;margin:0;text-align:center;font-size:10px;color:#bccad9;line-height:1.4}@media(max-height:440px){.app{gap:5px;padding:6px}.hero{padding:6px}.hero h1{font-size:16px;max-height:none;margin:3px 0}.eyebrow{display:none}.tabs label{min-height:30px}.foot{font-size:9px}}.event-banner{width:100%;height:clamp(70px,16dvh,145px);object-fit:contain;display:block;margin:0 0 7px;border-radius:9px;background:#0b1421}.gift-image{width:74px;height:74px;object-fit:contain;float:right;margin:0 0 6px 8px}.tile{display:flow-root}.hero h1{font-size:clamp(15px,4.5vw,26px)}@media(max-height:500px){.event-banner{height:55px}.hero h1{font-size:15px}}/* Compact fixed-shell guide. Long individual text remains readable. */
:root{--accent-light:var(--accent);--accent-light:color-mix(in srgb,var(--accent) 48%,white)}.app{gap:7px;padding:9px 10px max(9px,env(safe-area-inset-bottom))}.hero{padding:9px 11px;border-color:var(--accent-light)}.hero h1{font-size:clamp(15px,4.5vw,24px);margin:4px 0}.eyebrow{font-size:9px}.draft{font-size:10px;padding:2px 6px}.tabs{gap:4px}.tabs label{min-height:31px;font-size:11px;padding:4px 2px}.panels{overflow:hidden;padding:8px;display:flex;flex-direction:column}.panel{flex-direction:column;min-height:0;flex:1;gap:6px}.panel h2{font-size:14px;margin:0}.tile{margin:0;border-left-color:var(--accent-light);padding:10px}.tile h3{font-size:15px}.tile p{font-size:13px;margin:4px 0;line-height:1.5}.tile .value{color:#f3f6ff}.group-tabs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px;flex:none;max-height:30%;overflow:auto}.group-tabs label{font-size:10px;line-height:1.35;padding:5px 4px;background:#162234;border:1px solid #31435b;border-radius:6px;text-align:center;cursor:pointer;overflow-wrap:anywhere}.group-pages,.group-page,.cards,.page-card{min-height:0;flex:1;flex-direction:column;gap:5px}.group-pages,.cards,.single-card{display:flex}.group-page,.page-card:not(.single-card){display:none}.card-body{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin}.pager{flex:none;display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:7px;font-size:12px;text-align:center}.pager label,.pager .inactive{padding:6px;border:1px solid #33455c;border-radius:7px;background:#203344;font-weight:700}.pager label{cursor:pointer;color:#fff}.pager .inactive{color:#8494aa;background:transparent}.pager span{font-variant-numeric:tabular-nums}.event-banner{height:clamp(55px,12dvh,110px);margin-bottom:4px}.foot{font-size:9px}.tab-radio:focus-visible~.cards .pager{outline:1px solid white;outline-offset:1px}@media(max-height:480px){.app{gap:4px;padding:5px}.hero{padding:5px 8px}.hero h1{font-size:15px}.event-banner{height:40px}.tabs label{min-height:26px}.panels{padding:5px}.tile{padding:7px}.group-tabs label{font-size:9px;padding:3px}.pager label,.pager .inactive{padding:4px}}@media(max-height:320px){.app{height:auto;min-height:100dvh;overflow:visible}.panels{min-height:150px}.card-body{max-height:180px}.group-tabs{max-height:100px}}
.gift-grid-scroll{min-height:0;flex:1;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin}.gift-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;align-items:stretch}.gift-grid-card{min-width:0;display:flex;flex-direction:column;align-items:center;gap:3px;background:#18263a;border:1px solid #33455c;border-radius:10px;padding:7px;text-align:center;overflow-wrap:anywhere}.gift-grid-card h3{font-size:13px;line-height:1.3;margin:0}.gift-grid-card p{margin:0}.gift-grid-image,.gift-placeholder{width:100%;height:clamp(34px,8dvh,68px);object-fit:contain}.gift-placeholder{display:grid;place-items:center;color:#9eb3cb;font-size:26px;background:#111d2e;border-radius:6px}.gift-price{font-size:13px;font-weight:750;color:#ffe3a0}.gift-meta{font-size:10px;line-height:1.35;color:#b9c9df}.choice-level,.choice-pages,.choice-page{min-height:0;flex:1;flex-direction:column;gap:5px}.choice-level,.choice-pages{display:flex}.choice-page{display:none}.choice-tabs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px;flex:none;max-height:35%;overflow:auto}.choice-tabs label{display:flex;align-items:center;justify-content:center;text-align:center;min-height:28px;cursor:pointer;background:#162234;border:1px solid #31435b;border-radius:7px;font-size:11px;line-height:1.3;padding:5px 4px;overflow-wrap:anywhere}.audience-tabs label{min-height:36px;font-size:13px;font-weight:750}.team-tabs{grid-template-columns:repeat(3,minmax(0,1fr))}.single-selection{font-size:11px;color:#b9c9df;flex:none}@media(min-width:350px){.gift-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}@media(max-height:480px){.gift-grid-card{padding:4px;gap:2px}.gift-grid-image,.gift-placeholder{height:34px}.gift-grid-card h3,.gift-price{font-size:11px}.gift-meta{font-size:9px}.choice-tabs label{min-height:24px;padding:3px;font-size:10px}.audience-tabs label{min-height:28px}}
.detail-list{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;padding:2px}.detail-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;align-content:start}.detail-button{display:flex;align-items:center;justify-content:space-between;gap:5px;min-width:0;min-height:48px;padding:8px 9px;border:1px solid #3b506b;border-radius:9px;background:#182b44;color:#f0f5fc;font:600 12px/1.4 system-ui,sans-serif;text-align:left;cursor:pointer;overflow-wrap:anywhere}.detail-button span:first-child{min-width:0}.detail-arrow{flex:none;color:#b3c8e4;font-size:19px}.detail-button:focus-visible,.detail-close:focus-visible{outline:2px solid white;outline-offset:2px}.detail-popup{position:fixed;inset:0;margin:auto;width:min(calc(100% - 26px),460px);max-height:calc(100% - 32px);padding:0;border:1px solid var(--accent-light);border-radius:15px;background:#14243a;color:#f0f5fc;box-shadow:0 15px 60px #0009;overflow:hidden}.detail-popup:popover-open{display:flex;flex-direction:column}.detail-popup::backdrop{background:#040914b8}.detail-head{flex:none;display:flex;justify-content:space-between;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid #344b66;font-size:12px;color:#c6d5e9}.detail-close{border:1px solid #4b607d;border-radius:7px;padding:7px 10px;background:#233a56;color:#fff;font:600 12px system-ui;cursor:pointer}.detail-body{min-height:0;overflow:auto;padding:10px;overscroll-behavior:contain}.detail-body .tile{border:0;background:transparent;padding:3px;box-shadow:none}.detail-body .tile h3{font-size:17px}.detail-body .tile .value{font-size:14px;line-height:1.7}.detail-body .tile .note{font-size:13px;line-height:1.65}.detail-body .tile .meta{font-size:11px}@media(min-width:600px){.detail-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}@media(max-height:480px){.detail-button{min-height:36px;padding:5px 6px;font-size:11px}.detail-grid{gap:4px}}@supports not selector(:popover-open){.detail-button{display:none}.detail-popup{display:block;position:static;width:100%;max-height:none;margin:6px 0}.detail-close{display:none}.detail-body{overflow:visible}.detail-list{overflow:auto}}
.point-list{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;display:flex;flex-direction:column;gap:6px}.point-group{background:#18263a;border:1px solid #33455c;border-radius:9px;padding:7px 9px}.point-group h3{font-size:13px;margin:0 0 3px;color:#e5edff}.point-context{font-size:10px;color:#b9c9df;margin:0 0 3px}.point-line+.point-line{border-top:1px solid #33455c}.point-row{width:100%;display:flex;gap:6px;align-items:center;min-width:0;padding:7px 0;text-align:left;background:none;border:0;color:#f0f5fc;cursor:pointer;font:600 12px/1.4 system-ui,sans-serif}.point-condition{flex:1;min-width:0;overflow-wrap:anywhere;display:flex;flex-direction:column;gap:2px}.point-condition small{font-size:10px;color:#b9c9df;font-weight:400}.point-number{color:#ffe3a0;font-size:17px;line-height:1.2;white-space:nowrap;font-variant-numeric:tabular-nums}.point-number small{font-size:10px}.point-unknown{font-size:11px;color:#ffe3a0;max-width:32%;text-align:right}.point-row:focus-visible{outline:2px solid white;outline-offset:1px}.point-row .detail-arrow{font-size:14px}@media(max-width:360px){.point-number{font-size:14px}.point-row{gap:4px;font-size:11px}}@media(max-height:550px){.point-group{padding:4px 7px}.point-row{padding:4px 0}.point-group h3{font-size:12px}.point-condition small{font-size:9px}}@supports not selector(:popover-open){.point-line .detail-popup{display:block}.point-row{cursor:default}}
.tabs{display:flex;flex-wrap:wrap}.tabs label{flex:1 0 calc((100% - (var(--tab-columns) - 1)*4px)/var(--tab-columns));min-width:0;overflow-wrap:anywhere;line-height:1.3}.overview-scroll{flex:1;min-height:0;overflow:auto;display:flex;flex-direction:column;gap:6px;overscroll-behavior:contain;scrollbar-width:thin}.overview-merge{background:#18263a;border:1px solid #33455c;border-radius:9px;padding:8px}.overview-merge h3{font-size:13px;margin:0 0 6px}.team-chips{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px}.team-chips span{padding:5px 3px;background:#263b56;border-radius:5px;font-size:11px;text-align:center;overflow-wrap:anywhere}.merge-date{display:flex;flex-direction:column;gap:3px;padding:4px 0;font-size:12px}.merge-date span{font-size:11px;color:#c9d5e4}.merge-button{width:100%;min-height:32px}.merged-body{display:flex;flex-direction:column;gap:7px}.merged-body .gift-grid-card{flex:none}

/* Balanced guide: consistent, larger navigation and roomier sparse panels. */
.tabs{gap:6px}
.tabs label{flex:1 0 calc((100% - (var(--tab-columns) - 1)*6px)/var(--tab-columns));min-height:clamp(44px,6.4dvh,60px);padding:8px 4px;font-size:clamp(12px,3.3vw,15px);line-height:1.25;border-radius:11px;font-weight:750}
.panel:not(#panel-points){gap:9px}
.panel:not(#panel-points)>h2{font-size:16px}
#panel-missions .choice-level,#panel-missions .choice-pages,#panel-missions .choice-page{gap:8px}
#panel-missions .choice-tabs{gap:6px}
#panel-missions .choice-tabs label{min-height:clamp(36px,5.4dvh,48px);padding:7px 5px;font-size:12px;border-radius:9px}
#panel-missions .audience-tabs label{min-height:clamp(44px,6.7dvh,58px);font-size:14px}
#panel-missions .team-tabs label{font-size:11px}
.panel:not(#panel-points) .detail-grid{gap:9px}
.panel:not(#panel-points) .detail-grid>.detail-button{min-height:clamp(60px,10dvh,92px);padding:12px 10px;font-size:clamp(13px,3.4vw,15px);border-radius:11px}
#panel-rankings .detail-grid{grid-template-columns:1fr}
#panel-rankings .detail-grid>.detail-button{min-height:clamp(65px,11dvh,96px)}
.gift-grid{gap:8px}
.gift-grid-card{padding:9px;gap:5px}
.gift-grid-image,.gift-placeholder{height:clamp(48px,12dvh,100px)}
.gift-grid-card h3,.gift-price{font-size:14px}
.gift-meta{font-size:11px}
#panel-overview .overview-scroll,#panel-overview .merged-body{gap:9px}
#panel-overview .overview-merge{padding:11px}
#panel-overview .team-chips span{padding:9px 4px;font-size:12px}
#panel-overview .merge-button{min-height:44px;font-size:13px}
.panel:not(#panel-points) .tile{padding:13px}
.panel:not(#panel-points) .tile h3{font-size:16px}
.panel:not(#panel-points) .tile p{font-size:14px;line-height:1.55}
.panel:not(#panel-points) .tile .meta{font-size:11px}
.panel:not(#panel-points) .detail-body .tile{padding:3px}
.pager label,.pager .inactive{padding:9px;min-height:40px;display:flex;align-items:center;justify-content:center}
@media(max-width:350px){.tabs label{font-size:11px;padding-inline:2px}.panel:not(#panel-points) .detail-grid>.detail-button{font-size:12px;padding-inline:7px}.gift-grid-card{padding:6px}.gift-meta{font-size:10px}}
@media(max-height:680px){.tabs{gap:5px}.tabs label{flex-basis:calc((100% - (var(--tab-columns) - 1)*5px)/var(--tab-columns));min-height:40px;font-size:12px;padding:5px 3px}.panel:not(#panel-points){gap:6px}#panel-missions .choice-level,#panel-missions .choice-pages,#panel-missions .choice-page{gap:5px}#panel-missions .choice-tabs label{min-height:32px;padding:4px;font-size:11px}#panel-missions .audience-tabs label{min-height:38px;font-size:13px}.panel:not(#panel-points) .detail-grid{gap:6px}.panel:not(#panel-points) .detail-grid>.detail-button{min-height:48px;padding:7px;font-size:12px}.gift-grid-image,.gift-placeholder{height:clamp(38px,9dvh,62px)}.gift-grid-card{padding:6px;gap:3px}.gift-grid-card h3,.gift-price{font-size:12px}.gift-meta{font-size:10px}}
@media(max-height:480px){.tabs{gap:4px}.tabs label{flex-basis:calc((100% - (var(--tab-columns) - 1)*4px)/var(--tab-columns));min-height:32px;font-size:11px;padding:3px 2px}.panel:not(#panel-points)>h2{font-size:14px}#panel-missions .choice-tabs label{min-height:26px;font-size:10px}#panel-missions .audience-tabs label{min-height:30px;font-size:11px}.panel:not(#panel-points) .detail-grid>.detail-button{min-height:36px;font-size:11px;padding:5px}.gift-grid-image,.gift-placeholder{height:34px}.panel:not(#panel-points) .tile{padding:8px}.panel:not(#panel-points) .tile p{font-size:12px}.pager label,.pager .inactive{min-height:30px;padding:4px}}

${rules}
${pagingRules.join("\n")}
</style></head><body><main class="app"><header class="hero">${image("banner","event-banner",event.title)}<div class="eyebrow">${isPublic?"EVENT GUIDE":"EVENT GUIDE / PREVIEW"}</div><h1>${esc(event.title)}</h1>${isPublic?"":'<span class="draft">非公開プレビュー・内容確認用</span>'}</header>${radio}<nav class="tabs" style="--tab-columns:${columnCount}" aria-label="イベント項目">${tabs}</nav><div class="panels" tabindex="0">${panels}</div><p class="foot">日本時間表示｜未確認情報を含む場合があります。公式ルールをご確認ください。</p></main></body></html>`;
}
