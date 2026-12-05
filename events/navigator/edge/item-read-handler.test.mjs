import {createItemReadHandler} from "./item-read-handler.mjs";

const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const nav={url:"https://nav.test",key:"nav-public"},external={url:"https://item.test",key:"item-public"},origin="https://dev.test",serviceKey="server-only";
const base={room:id(1),externalAccessToken:"ext.jwt.test"},candidate={status:"verified",revision:2,profileId:id(3),itemPublicRoomId:"test-only"};
let flags={},calls=[],checks=0;const log=[],ok=(v,n)=>{if(!v)throw Error(n);log.push(n)};
const json=data=>({ok:true,json:async()=>data});
const fetcher=async(url,opt)=>{
 const body=opt.body?JSON.parse(opt.body):null;calls.push({url,body,headers:opt.headers});
 if(url===nav.url+"/auth/v1/user")return json(flags.navDenied?null:{id:id(2)});
 if(url===external.url+"/auth/v1/user")return json(flags.extDenied?null:{id:id(4)});
 if(url.endsWith("binding_read"))return json(flags.noBinding?null:flags.pending?{...candidate,status:"pending"}:candidate);
 if(url.endsWith("binding_check")){checks++;return json(!flags.invalidBinding&&!(flags.revokedDuringRead&&checks>1))}
 if(url.includes("streamer_profiles?"))return json(flags.profileDenied?[]:[{id:id(3)}]);
 if(url.includes("get_owner_room_state?"))return json(flags.itemDenied?[]:[{public_room_id:flags.wrongRoom?"wrong":"test-only",state_data:[],updated_at:"2026-12-05",viewer_access_token:"DO_NOT_RETURN"}]);
 throw Error("unexpected endpoint");
};
const handler=createItemReadHandler({nav,external,origin,serviceKey,fetcher,project:(row,room)=>({roomId:room,holders:[],totals:{},readOnly:true})});
const request=(body=base,o=origin,auth="Bearer nav.jwt.test")=>({method:"POST",headers:{get:k=>k==="origin"?o:k==="authorization"?auth:null},text:async()=>JSON.stringify(body)});
async function run(){
 async function check(name,opts,status,body=base,o=origin,auth="Bearer nav.jwt.test"){
  flags=opts;calls=[];checks=0;const r=await handler(request(body,o,auth));ok(r.status===status,name+" status "+r.status);return r;
 }
 const result=await check("verified owner read",{},200);
 const payload=await result.json();ok(payload.snapshot.readOnly&&!JSON.stringify(payload).includes("DO_NOT_RETURN"),"no token in projection");
 ok(checks===2,"verified mapping checked before and after read");
 ok(calls.filter(c=>c.url.startsWith(external.url)).every(c=>c.headers.apikey===external.key&&c.headers.Authorization==="Bearer ext.jwt.test"),"external only caller identity");
 ok(calls.filter(c=>c.url.includes("binding_check")).every(c=>c.headers.apikey===serviceKey&&c.body.p_external_owner===id(4)&&c.body.p_navigator_owner===id(2)&&c.body.p_item==="test-only"),"trusted proof inputs");
 ok(calls.find(c=>c.url.includes("get_owner_room_state")).url.endsWith("?select=public_room_id,state_data,updated_at"),"restricted select");
 await check("wrong origin",{},403,base,"https://evil.test");ok(calls.length===0,"origin fail closed");
 await check("missing auth",{},401,base,origin,"");await check("invalid Navigator user",{navDenied:true},401);
 await check("invalid item user",{extDenied:true},403);await check("no binding",{noBinding:true},403);await check("pending binding",{pending:true},403);
 await check("stale mapping",{invalidBinding:true},403);ok(!calls.some(c=>c.url.includes("get_owner_room_state")),"stale mapping prevents state read");
 await check("profile owner mismatch",{profileDenied:true},403);await check("item eligibility denied",{itemDenied:true},403);
 await check("wrong room",{wrongRoom:true},403);await check("cancel during read",{revokedDuringRead:true},403);
 await check("client supplied alternate room data",{},400,{...base,itemPublicRoomId:"other"});
 console.log(log.length+" checks passed");
}

await run();