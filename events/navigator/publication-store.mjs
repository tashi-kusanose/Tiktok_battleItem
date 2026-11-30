export function makeSnapshot(event,images,shape,validate){
 if(!shape(event)||validate(event).length)throw Error("入力確認で形式エラーを修正してください。");
 if(event.slug==="new-event"||event.slug.startsWith("community-boost-example")||/設計検証用|テスト専用/.test(event.title))throw Error("設計検証用サンプルは公開できません。");
 const pick=(o,keys)=>Object.fromEntries(keys.map(k=>[k,o[k]])),sc=["id","phaseIds","teamIds","audience","certainty","sourceIds"],srcMap=new Map(event.sources.map((s,i)=>[s.id,"source-"+(i+1)]));
 const scoped=(r,keys)=>({...pick(r,[...sc,...keys]),sourceIds:r.sourceIds.map(s=>srcMap.get(s))});
 const e={...pick(event,["schemaVersion","slug","title","timezone","revision","summary"]),status:"reviewed",presentation:pick(event.presentation,["accent","categories","comments"]),sources:event.sources.map((s,i)=>({id:"source-"+(i+1),label:"確認資料 "+(i+1),locator:"公開用"})),phases:event.phases.map(r=>pick(r,["id","name","start","end"])),teams:event.teams.map(r=>pick(r,["id","name"])),gifts:event.gifts.map(r=>scoped(r,["name","coins"])),missions:event.missions.map(r=>({...scoped(r,["name","period","metric","target","limit","giftId","note"]),rewards:r.rewards.map(v=>pick(v,["unit","amount"]))})),pointRules:event.pointRules.map(r=>scoped(r,["input","output","rate","cap","capPeriod","note"])),multipliers:event.multipliers.map(r=>scoped(r,["start","end","factor","pointRuleIds","note"])),rewards:event.rewards.map(r=>pick(r,["id","name","description"]))};
 if(!shape(e)||validate(e).length)throw Error("公開用データ生成に失敗しました。");
 const out=Object.create(null);
 for(const slot of ["banner",...e.gifts.slice(0,24).map(g=>"gift-"+g.id)]){if(!Object.hasOwn(images,slot))continue;const src=images[slot];if(typeof src!=="string"||src.length>350000||!/^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/.test(src))throw Error("画像を再登録してください。");out[slot]=src}
 const snapshot={event:e,images:out};
 const str=JSON.stringify(snapshot);let bytes=0;for(const c of str){const n=c.codePointAt(0);bytes+=n<128?1:n<2048?2:n<65536?3:4}if(bytes>3900000)throw Error("公開データが約3.9MBを超えています。画像容量を減らしてください。");
 return snapshot;
}
export function createPublicationStore(client,authorized){
 const table="navigator_publications",cols="public_id,draft_id,draft_version,title,active,version,first_published_at,updated_at";
 const unwrap=r=>{if(r.error)throw Error("公開処理に失敗しました（"+(r.error.code||"接続エラー")+"）。");return r.data};
 async function get(id){await authorized();return unwrap(await client.from(table).select(cols).eq("draft_id",id).maybeSingle())}
 async function publish(current,snapshot,previous){await authorized();const payload={draft_version:current.version,title:snapshot.event.title,snapshot,active:true};const q=previous?client.from(table).update(payload).eq("public_id",previous.public_id).eq("version",previous.version):client.from(table).insert({...payload,draft_id:current.id});const r=unwrap(await q.select(cols).maybeSingle());if(!r)throw Error("別端末で変更されました。公開管理を開き直してください。");return r}
 async function stop(previous){await authorized();const r=unwrap(await client.from(table).update({active:false}).eq("public_id",previous.public_id).eq("version",previous.version).select(cols).maybeSingle());if(!r)throw Error("別端末で変更されました。開き直してください。");return r}
 return {get,publish,stop};
}
