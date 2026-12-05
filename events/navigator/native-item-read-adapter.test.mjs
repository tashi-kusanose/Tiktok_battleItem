import {createNativeReadAdapter} from "./native-item-read-adapter.mjs";

import {config} from "./cloud-config.mjs";
const room="00000000-0000-4000-8000-000000000001";
let navToken="nav",extToken="ext",calls=[],gate=null,denied=false,invalid=false;
const client=which=>({auth:{getSession:async()=>({data:{session:{access_token:which==="nav"?navToken:extToken}}})}});
const fetcher=async(url,options)=>{calls.push({url,options});if(gate)await gate;return {ok:!denied,json:async()=>({bindingRevision:2,snapshot:{readOnly:!invalid,holders:[]}})}};
const a=createNativeReadAdapter({navigatorClient:client("nav"),externalClient:client("ext"),fetcher});
const tests=[],ok=(v,n)=>{if(!v)throw Error(n);tests.push(n)},deny=async(fn,n)=>{let d=false;try{await fn()}catch{d=true}ok(d,n)};
async function run(){
 ok((await a.read(room)).readOnly,"read only gateway");
 ok(calls[0].url===config.url+"/functions/v1/navigator-item-read"&&calls[0].options.headers.Authorization==="Bearer nav"&&JSON.parse(calls[0].options.body).externalAccessToken==="ext","separate sessions in request body");
 ok(!("write" in a),"no write path");
 extToken="";await deny(()=>a.read(room),"missing external session denied");extToken="ext";
 denied=true;await deny(()=>a.read(room),"gateway refusal");denied=false;
 invalid=true;await deny(()=>a.read(room),"invalid result rejected");invalid=false;
 let release;gate=new Promise(r=>release=r);const pending=a.read(room);await Promise.resolve();await Promise.resolve();a.invalidate();release();await deny(()=>pending,"invalidated response rejected");gate=null;
 let release2;gate=new Promise(r=>release2=r);const pending2=a.read(room);await Promise.resolve();await Promise.resolve();extToken="new";release2();await deny(()=>pending2,"changed session rejected");gate=null;
 a.close();await deny(()=>a.read(room),"closed adapter rejected");
 console.log(tests.length+" checks passed");
}

await run();