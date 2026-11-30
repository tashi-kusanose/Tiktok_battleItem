import {validCommentSettings} from "./tracker-model.mjs";
export function createDraftStore(storage, clock=()=>new Date().toISOString(), makeId=()=>crypto.randomUUID()){
  const key="kazz-event-navigator-drafts-v1", max=100, maxSize=1500000;
  const clone=x=>JSON.parse(JSON.stringify(x));
  const object=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
  const str=x=>typeof x==="string";
  const nullableStr=x=>x===null||str(x);
  const num=x=>x===null||(typeof x==="number"&&Number.isFinite(x));
  const strings=x=>Array.isArray(x)&&x.every(str);
  const scope=x=>str(x.audience)&&str(x.certainty)&&strings(x.phaseIds)&&strings(x.teamIds)&&strings(x.sourceIds);
  const shapes={
    sources:x=>str(x.label)&&str(x.locator),
    phases:x=>str(x.name)&&nullableStr(x.start)&&nullableStr(x.end),
    teams:x=>str(x.name),
    gifts:x=>scope(x)&&str(x.name)&&num(x.coins),
    missions:x=>scope(x)&&str(x.name)&&str(x.period)&&str(x.metric)&&num(x.target)&&num(x.limit)&&nullableStr(x.giftId)&&str(x.note)&&Array.isArray(x.rewards)&&x.rewards.every(y=>object(y)&&str(y.unit)&&num(y.amount)),
    pointRules:x=>scope(x)&&str(x.input)&&str(x.output)&&num(x.rate)&&num(x.cap)&&nullableStr(x.capPeriod)&&str(x.note),
    multipliers:x=>scope(x)&&str(x.start)&&str(x.end)&&num(x.factor)&&strings(x.pointRuleIds)&&str(x.note),
    rewards:x=>str(x.name)&&str(x.description)
  };
  function shape(x){
    if(!object(x)||x.schemaVersion!==1||x.timezone!=="Asia/Tokyo"||!["draft","reviewed"].includes(x.status)||!str(x.slug)||!str(x.title)||!str(x.summary)||!num(x.revision)||!object(x.presentation)||!/^#[0-9a-f]{6}$/i.test(x.presentation.accent))return false;
    if(x.presentation.categories!==undefined){const c=x.presentation.categories,allowed=["overview","schedule","teams","gifts","missions","points","bonus","rankings","rewards"];if(!Array.isArray(c)||c.length>allowed.length||!c.every(r=>object(r)&&Object.keys(r).every(k=>["key","label","mode"].includes(k))&&allowed.includes(r.key)&&str(r.label)&&r.label.trim().length>0&&r.label.length<=40&&["show","merge","hide"].includes(r.mode)&&(r.key!=="overview"||r.mode==="show"))||new Set(c.map(r=>r.key)).size!==c.length)return false}
    if(x.presentation.comments!==undefined&&!validCommentSettings(x.presentation.comments))return false;
    return Object.entries(shapes).every(([k,fn])=>Array.isArray(x[k])&&x[k].length<=500&&x[k].every(y=>object(y)&&str(y.id)&&fn(y)));
  }
  function decode(raw){
    if(!str(raw)||raw.length>maxSize)throw Error("バックアップ／保存データのサイズが上限を超えています。");
    let d;try{d=JSON.parse(raw)}catch{throw Error("JSON形式が不正です。")}
    if(!object(d)||d.format!=="kazz-event-navigator-drafts"||d.version!==1||!Array.isArray(d.records)||d.records.length>max)throw Error("対応していないバックアップ形式です。");
    const ids=new Set();
    for(const a of d.records){
      if(!object(a)||!str(a.id)||!/^[a-zA-Z0-9-]{1,100}$/.test(a.id)||ids.has(a.id)||!str(a.updatedAt)||!Number.isFinite(Date.parse(a.updatedAt))||!Number.isSafeInteger(a.version)||a.version<1||!shape(a.event))throw Error("保存データに不正な項目があります。");
      ids.add(a.id);
    }
    return d.records;
  }
  function encode(records){const raw=JSON.stringify({format:"kazz-event-navigator-drafts",version:1,records});decode(raw);return raw}
  function read(){const raw=storage.getItem(key);return raw===null?[]:decode(raw)}
  function write(records){storage.setItem(key,encode(records));return clone(records)}
  function freshId(records){for(let i=0;i<10;i++){const id=makeId();if(!records.some(x=>x.id===id))return id}throw Error("IDの生成に失敗しました。")}
  function save(event,id=null,expected=null){
    if(!shape(event))throw Error("下書きの構造を確認してください。");
    const rows=read(),old=rows.find(x=>x.id===id);
    if(id&&(!old||old.version!==expected))throw Error("別の画面で更新・削除されています。再読込してから編集してください。");
    const rec={id:old?old.id:freshId(rows),version:old?old.version+1:1,updatedAt:clock(),event:clone(event)};
    if(old)rows[rows.indexOf(old)]=rec;else rows.push(rec);
    write(rows);return clone(rec);
  }
  function remove(id,expected){const rows=read(),old=rows.find(x=>x.id===id);if(!old||old.version!==expected)throw Error("別の画面で変更されています。");write(rows.filter(x=>x.id!==id))}
  function duplicate(id,expected){
    const rows=read(),old=rows.find(x=>x.id===id);if(!old||old.version!==expected)throw Error("別の画面で変更されています。");
    const event=clone(old.event);event.title=(event.title||"名称未設定").slice(0,114)+"（複製）";event.status="draft";event.revision=1;
    const base=/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(event.slug)?event.slug:"new-event";let n=1;do{event.slug=base+"-copy"+(n===1?"":"-"+n);n++}while(rows.some(x=>x.event.slug===event.slug));
    const rec={id:freshId(rows),version:1,updatedAt:clock(),event};rows.push(rec);write(rows);return clone(rec);
  }
  function backup(){return encode(read())}
  function restore(raw){
    const incoming=decode(raw),rows=read();
    for(const item of incoming){
      const rec=clone(item);
      rec.id=freshId(rows);rec.version=1;rec.updatedAt=clock();rec.event.status="draft";rows.push(rec);
    }
    write(rows);return incoming.length;
  }
  return {read,save,remove,duplicate,backup,restore,shape,key};
}
