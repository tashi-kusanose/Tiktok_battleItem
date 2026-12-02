import {createHandler} from "./binding-proof-handler.mjs";

const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const origin="https://dev.example.test",nav={url:"https://nav.example.test",key:"nav-publishable"},external={url:"https://home.example.test",key:"home-publishable"},serviceKey="server-only",token="nav.jwt.token",extToken="ext.jwt.token";
const base={room:id(1),challenge:id(2),revision:1,externalAccessToken:extToken},candidate={profileId:id(3),itemPublicRoomId:id(4),status:"pending",revision:1};
let flags={},calls=[];
const json=(data,status=200)=>({ok:status>=200&&status<300,status,json:async()=>data});
const fetcher=async(url,opt)=>{
 const body=opt.body?JSON.parse(opt.body):null;
 calls.push({url,headers:opt.headers,body});
 if(url.endsWith("/auth/v1/user"))return url.startsWith(nav.url)?(flags.navDenied?json({},401):json({id:id(5)})):(flags.extDenied?json({},401):json({id:id(6)}));
 if(url.endsWith("binding_read"))return json(flags.noCandidate?null:flags.changed?{...candidate,revision:2}:flags.noItem?{...candidate,itemPublicRoomId:null}:candidate);
 if(url.includes("/streamer_profiles?")){
  if(!url.includes("owner_user_id=eq."+id(6))||!url.includes("id=eq."+id(3))||!url.includes("select=id"))throw Error("bad owner filter");
  return json(flags.profileDenied?[]:[{id:id(3)}]);
 }
 if(url.includes("get_owner_room_state")){
  if(!url.endsWith("?select=public_room_id")||body.p_public_room_id!==id(4))throw Error("bad item proof");
  return json(flags.itemDenied?[]:[{public_room_id:id(4)}]);
 }
 if(url.endsWith("binding_finish"))return flags.stale?json({},409):json({status:"verified",revision:2,verifiedAt:"2026-12-02T00:00:00Z"});
 throw Error("unexpected endpoint");
};
const handler=createHandler({nav,external,serviceKey,fetcher,origin});
const req=(body=base,headers={origin,authorization:"Bearer "+token})=>({method:"POST",headers:{get:k=>headers[k]??null},text:async()=>JSON.stringify(body)});
const tests=[],ok=(v,n)=>{if(!v)throw Error(n);tests.push(n)};
const check=async(name,opts,expected,body=base,headers={origin,authorization:"Bearer "+token})=>{flags=opts;calls=[];const res=await handler(req(body,headers));ok(res.status===expected,name+" got "+res.status);if(expected!==200)ok(!calls.some(c=>c.url.endsWith("binding_finish"))||opts.stale,name+" no unauthorized activation");return res};
async function main(){
 const result=await check("both owners verified",{},200);
 ok((await result.json()).status==="verified","verified response");
 ok(calls.at(-1).body.p_navigator_owner===id(5)&&calls.at(-1).body.p_external_owner===id(6)&&calls.at(-1).body.p_nonce===id(2),"trusted identities and challenge");
 ok(calls.filter(c=>c.url.startsWith(external.url)).every(c=>c.headers.apikey===external.key&&c.headers.Authorization==="Bearer "+extToken),"external only caller credential");
 ok(calls.filter(c=>c.url.endsWith("binding_finish")).every(c=>c.headers.apikey===serviceKey),"service role only final call");
 await check("wrong origin",{},403,base,{origin:"https://evil.example.test",authorization:"Bearer "+token});
 await check("no nav login",{},401,base,{origin});
 await check("nav invalid", {navDenied:true},401);
 await check("no owner candidate",{noCandidate:true},409);
 await check("changed request",{changed:true},409);
 await check("external login invalid",{extDenied:true},403);
 await check("profile not owned",{profileDenied:true},403);
 await check("item not owned or entitlement denied",{itemDenied:true},403);
 await check("expired challenge",{stale:true},409);
 await check("home-only binding",{noItem:true},200);
 ok(!calls.some(c=>c.url.includes("get_owner_room_state")),"optional item skipped");
 console.log(tests.length+" assertions passed");
}
await main();
