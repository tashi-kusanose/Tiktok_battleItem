import {validCommentSettings} from "./tracker-model.mjs";
export function validateEvent(e) {
  const errors=[];
  const check=(ok,msg)=>{if(!ok)errors.push(msg)};
  const id=v=>typeof v==="string"&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v);
  const name=v=>typeof v==="string"&&v.trim().length>0&&v.length<=120;
  const uint=v=>Number.isSafeInteger(v)&&v>=0;
  const pos=v=>uint(v)&&v>0;
  const iso=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+09:00$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(Date.parse(v)+32400000).toISOString().slice(0,19)===v.slice(0,19);
  const obj=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
  if(!obj(e)) return ["event must be an object"];
  check(e.schemaVersion===1,"schemaVersion");
  check(id(e.slug),"slug");
  check(name(e.title),"title");
  check(e.timezone==="Asia/Tokyo","timezone");
  check(pos(e.revision),"revision");
  check(e.status==="draft"||e.status==="reviewed","status (publishing is separate)");
  check(typeof e.summary==="string","summary");
  const lists=["sources","phases","teams","gifts","missions","pointRules","multipliers","rewards"];
  for(const key of lists) {
    check(Array.isArray(e[key]),key);
    const rows=Array.isArray(e[key])?e[key]:[];
    const seen=new Set();
    for(const row of rows){
      if(!obj(row)){errors.push(key+" object");continue}
      check(id(row.id)&&!seen.has(row.id),key+" id");
      seen.add(row.id);
    }
  }
  const rows=k=>Array.isArray(e[k])?e[k].filter(obj):[];
  const has=(k,v)=>rows(k).some(x=>x.id===v);
  const scopes=x=>{
    for(const [field,key] of [["phaseIds","phases"],["teamIds","teams"]]){
      check(Array.isArray(x[field])&&x[field].every(v=>has(key,v))&&new Set(x[field]).size===x[field].length,x.id+" "+field);
    }
    check(["creator","viewer"].includes(x.audience),x.id+" audience");
    check(["confirmed","provisional","conflict","unknown"].includes(x.certainty),x.id+" certainty");
    check(Array.isArray(x.sourceIds)&&x.sourceIds.length>0&&x.sourceIds.every(v=>has("sources",v)),x.id+" sources");
  };
  for(const s of rows("sources"))check(name(s.label)&&typeof s.locator==="string"&&s.locator.trim().length>0,s.id+" source");
  for(const p of rows("phases")){
    check(name(p.name),p.id+" name");
    check((p.start===null||iso(p.start))&&(p.end===null||iso(p.end)),p.id+" dates");
    if(p.start!==null&&p.end!==null)check(Date.parse(p.start)<Date.parse(p.end),p.id+" interval");
  }
  for(const t of rows("teams"))check(name(t.name),t.id+" name");
  for(const g of rows("gifts")){
    check(name(g.name),g.id+" name");
    check(g.coins===null||uint(g.coins),g.id+" coins");
    scopes(g);
  }
  for(const m of rows("missions")){
    scopes(m);
    check(name(m.name),m.id+" name");
    check(["day","phase","event"].includes(m.period),m.id+" period");
    check(["gift_quantity","unique_people","person_occurrences","likes","follows","minutes","visits","comments","manual"].includes(m.metric),m.id+" metric");
    check(m.target===null||pos(m.target),m.id+" target");
    check(m.limit===null||pos(m.limit),m.id+" limit");
    check(m.giftId===null||has("gifts",m.giftId),m.id+" giftId");
    check(Array.isArray(m.rewards)&&m.rewards.length>0&&m.rewards.every(r=>obj(r)&&["event_pt","vote_ticket","special_ticket","lottery_pt","support_pt"].includes(r.unit)&&(r.amount===null||uint(r.amount))),m.id+" rewards");
    check(typeof m.note==="string",m.id+" note");
  }
  for(const r of rows("pointRules")){
    scopes(r);
    check(["coins","diamonds","likes","vote_ticket","special_ticket","manual"].includes(r.input),r.id+" input");
    check(["event_pt","support_pt","lottery_pt"].includes(r.output),r.id+" output");
    check(r.rate===null||uint(r.rate),r.id+" rate");
    check(r.cap===null||uint(r.cap),r.id+" cap");
    check(r.cap===null||["day","phase","event"].includes(r.capPeriod),r.id+" capPeriod");
    check(typeof r.note==="string",r.id+" note");
  }
  for(const w of rows("multipliers")){
    scopes(w);
    check(typeof w.start==="string"&&/^([01]\d|2[0-3]):[0-5]\d$/.test(w.start),w.id+" start");
    check(typeof w.end==="string"&&/^([01]\d|2[0-3]):[0-5]\d$/.test(w.end),w.id+" end");
    check(w.start!==w.end,w.id+" window");
    check(pos(w.factor),w.id+" factor");
    check(Array.isArray(w.pointRuleIds)&&w.pointRuleIds.length>0&&w.pointRuleIds.every(v=>has("pointRules",v)),w.id+" pointRuleIds");
    check(typeof w.note==="string",w.id+" note");
  }
  for(const r of rows("rewards"))check(name(r.name)&&typeof r.description==="string",r.id+" reward");
  check(obj(e.presentation)&&typeof e.presentation.accent==="string"&&/^#[0-9a-fA-F]{6}$/.test(e.presentation.accent),"presentation accent");
  if(obj(e.presentation)&&e.presentation.categories!==undefined){
    const c=e.presentation.categories,allowed=["overview","schedule","teams","gifts","missions","points","bonus","rankings","rewards"];
    check(Array.isArray(c)&&c.length<=allowed.length&&c.every(r=>obj(r)&&Object.keys(r).every(k=>["key","label","mode"].includes(k))&&allowed.includes(r.key)&&typeof r.label==="string"&&r.label.trim().length>0&&r.label.length<=40&&["show","merge","hide"].includes(r.mode)&&(r.key!=="overview"||r.mode==="show"))&&new Set(c.map(r=>r.key)).size===c.length,"presentation categories");
  }
  if(obj(e.presentation)&&e.presentation.comments!==undefined)check(validCommentSettings(e.presentation.comments),"定期コメント設定：文章・変数・文字数設定を確認してください");
  return errors;
}

export function missionProgress(m,observed) {
  if(!Number.isSafeInteger(observed)||observed<0)throw new Error("Invalid observed count");
  if(m.certainty!=="confirmed"||!Number.isSafeInteger(m.target)||m.target<=0||!Number.isSafeInteger(m.limit)||m.limit<=0) return null;
  const total=m.target*m.limit;
  if(!Number.isSafeInteger(total))throw new Error("Unsafe target");
  const done=Math.min(total,observed);
  const clears=Math.floor(done/m.target);
  const rewards=m.rewards.map(r=>{
    if(r.amount===null)return {unit:r.unit,amount:null};
    const amount=r.amount*clears;
    if(!Number.isSafeInteger(amount))throw new Error("Unsafe reward");
    return {unit:r.unit,amount};
  });
  return {total,done,remaining:total-done,clears,rewards};
}

export function giftCost(m,gift) {
  if(m.certainty!=="confirmed"||!gift||gift.certainty!=="confirmed"||m.giftId!==gift.id||gift.coins===null||!["gift_quantity","unique_people","person_occurrences"].includes(m.metric))return null;
  if(!Number.isSafeInteger(gift.coins)||gift.coins<0||!Number.isSafeInteger(m.target)||m.target<=0||!Number.isSafeInteger(m.limit)||m.limit<=0)return null;
  const coins=gift.coins*m.target*m.limit;
  if(!Number.isSafeInteger(coins))throw new Error("Unsafe cost");
  return {coins,minimum:m.metric!=="gift_quantity"};
}
