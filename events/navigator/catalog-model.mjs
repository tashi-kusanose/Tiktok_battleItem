export function catalogQuery(base,offset=0){
 if(!/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(base)||!Number.isSafeInteger(offset)||offset<0)throw Error("接続設定を確認してください。");
 return base.replace(/\/$/,"")+"/rest/v1/navigator_publications?select="+encodeURIComponent("public_id,title,banner:snapshot->images->>banner")+"&active=eq.true&order="+encodeURIComponent("first_published_at.desc,public_id.asc")+"&limit=7&offset="+offset;
}
export function normalizeCatalog(rows){
 if(!Array.isArray(rows)||rows.length>7)throw Error("一覧形式が不正です");
 const valid=rows.map(r=>{if(!r||typeof r.title!=="string"||r.title.length<1||r.title.length>120||typeof r.public_id!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(r.public_id))throw Error("イベント情報が不正です");
 return {id:r.public_id,title:r.title,banner:typeof r.banner==="string"&&r.banner.length<=350000&&/^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/.test(r.banner)?r.banner:null}});
 return {items:valid.slice(0,6),hasNext:valid.length>6};
}
export function eventHref(id){if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))throw Error("不正なイベントID");return "/view.html?id="+encodeURIComponent(id)}