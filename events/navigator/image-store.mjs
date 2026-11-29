function validSlot(slot){return typeof slot==="string"&&(slot==="banner"||/^gift-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slot)&&slot.length<=105)}
export function createAssetStore(client,authorized){
  const bucket=client.storage.from("navigator-images"),uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const unwrap=r=>{if(r.error)throw Error("画像処理に失敗しました。接続・権限・容量をご確認ください。");return r.data};
  async function prefix(draft){const u=await authorized();if(!uuid.test(u.id)||!uuid.test(draft))throw Error("先に下書きを保存してください。");return u.id+"/"+draft}
  async function list(draft){const p=await prefix(draft);const rows=[];for(let offset=0;offset<=2000;offset+=100){const data=unwrap(await bucket.list(p,{limit:100,offset,sortBy:{column:"name",order:"asc"}}))||[];rows.push(...data.filter(r=>r.name.endsWith(".webp")&&validSlot(r.name.slice(0,-5))).map(r=>r.name.slice(0,-5)));if(data.length<100)return [...new Set(rows)]}throw Error("画像数が多すぎます。管理者にご連絡ください。")}
  async function path(draft,slot){if(!validSlot(slot))throw Error("不正な画像IDです。");return (await prefix(draft))+"/"+slot+".webp"}
  async function upload(draft,slot,blob){if(blob.type!=="image/webp"||blob.size<=0||blob.size>262144)throw Error("WebP画像は256KB以内にしてください。");unwrap(await bucket.upload(await path(draft,slot),blob,{contentType:"image/webp",cacheControl:"0",upsert:true}))}
  async function remove(draft,slot){unwrap(await bucket.remove([await path(draft,slot)]))}
  async function load(draft,slot){const blob=unwrap(await bucket.download(await path(draft,slot)));if(!blob||blob.size>262144||blob.size<12)throw Error("画像のサイズが不正です。");const bytes=new Uint8Array(await blob.arrayBuffer());if(String.fromCharCode(...bytes.slice(0,4))!=="RIFF"||String.fromCharCode(...bytes.slice(8,12))!=="WEBP")throw Error("WebP画像の形式が不正です。");return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error("画像の読み込みに失敗しました。"));reader.readAsDataURL(new Blob([bytes],{type:"image/webp"}))})}
  return {list,upload,remove,load};
}
export async function compressImage(file,slot){
  if(!validSlot(slot)||!file||!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>12*1024*1024||file.size<=0)throw Error("JPEG・PNG・WebPの12MB以内の画像を選択してください。");
  const url=URL.createObjectURL(file);
  try{
    const img=new Image();img.src=url;await img.decode();
    if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth*img.naturalHeight>32000000)throw Error("画像の解像度が大きすぎます。");
    const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d");if(!ctx)throw Error("画像圧縮に対応していません。");
    const max=slot==="banner"?1280:512;
    for(const scale of [1,.8,.64,.5]){
      const f=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight))*scale;canvas.width=Math.max(1,Math.round(img.naturalWidth*f));canvas.height=Math.max(1,Math.round(img.naturalHeight*f));ctx.drawImage(img,0,0,canvas.width,canvas.height);
      for(const quality of [.88,.72,.55,.4]){
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/webp",quality));
        if(!blob||blob.type!=="image/webp")throw Error("WebP圧縮非対応のブラウザです。Chrome等をご利用ください。");
        if(blob.size<=262144)return blob;
      }
    }
    throw Error("256KB以内に圧縮できませんでした。小さい画像を選択してください。");
  }finally{URL.revokeObjectURL(url)}
}
export {validSlot};
