import {mountSharedProgress} from "./shared-progress-ui.mjs";

class N{constructor(tag){this.tag=tag;this.children=[];this.events={};this._text="";this.hidden=false;this.disabled=false}set textContent(v){this._text=String(v);this.children=[]}get textContent(){return this._text+this.children.map(c=>c.textContent).join(" ")}append(...xs){this.children.push(...xs)}replaceChildren(...xs){this.children=xs}setAttribute(){}addEventListener(k,f){this.events[k]=f}click(){if(!this.disabled&&!this.hidden)this.events.click?.()}}
const events=new Map(),docEvents=new Map();
const listen=(map,k,f)=>{if(!map.has(k))map.set(k,new Set());map.get(k).add(f)};
const unlisten=(map,k,f)=>map.get(k)?.delete(f);
const fire=(map,k)=>{for(const f of [...(map.get(k)||[])])f()};
const doc={hidden:false,createElement:t=>new N(t),addEventListener:(k,f)=>listen(docEvents,k,f),removeEventListener:(k,f)=>unlisten(docEvents,k,f)};
const win={addEventListener:(k,f)=>listen(events,k,f),removeEventListener:(k,f)=>unlisten(events,k,f),prompt:()=>"3",confirm:()=>true};
const net={onLine:true};let id=0,removed=0;const channels=new Set();const client={channel(){const c={callbacks:[],on(t,o,fn){c.callbacks.push(fn);return c},subscribe(fn){c.state=fn;channels.add(c);return c}};return c},async removeChannel(c){removed++;channels.delete(c)}};
const notify=revision=>{for(const c of channels)c.callbacks[0]({new:{revision}})};
const connected=()=>{for(const c of channels)c.state("SUBSCRIBED")};
const mission={id:"g",name:"ハート",metric:"gift_quantity",target:10,limit:2,audience:"creator",period:"day",teamIds:[],phaseIds:[],rewards:[],certainty:"confirmed"},event={teams:[],phases:[],missions:[mission],gifts:[]};
let snapshot={role:"owner",event,publication_version:1,revision:0,cells:[]},calls=[],receipts=new Map(),failAfterCommit=false,denied=false,readGate=null;
const store={async progressRead(){if(denied)return null;if(readGate){const gate=readGate;readGate=null;return await gate}return snapshot},async progressApply(room,op,version,type,changes){calls.push({op,type,changes});if(receipts.has(op))return {revision:receipts.get(op),duplicate:true};const c=changes[0],old=snapshot.cells[0]?.count||0,newCount=type==="delta"?old+c.value:c.value,rev=snapshot.revision+1;snapshot={...snapshot,revision:rev,cells:[{key:[mission.id,mission.metric,mission.target,mission.limit,mission.audience,mission.period,[],[],c.filters.team,c.filters.phase,c.filters.day],count:newCount,revision:rev}]};receipts.set(op,rev);notify(rev);if(failAfterCommit){failAfterCommit=false;throw Error("lost response")}return {revision:rev,duplicate:false}}};
const mount=(root,mode,onDenied)=>mountSharedProgress({root,client,store,room:"test-room",mode,onDenied});
const flush=async()=>{for(let i=0;i<60;i++)await Promise.resolve()};
const walk=n=>[n,...n.children.flatMap(walk)],find=(r,t)=>walk(r).find(n=>n.tag==="button"&&n.textContent===t),tests=[],ok=(v,n)=>{if(!v)throw Error(n);tests.push(n)};
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r});return {promise,resolve}};
async function main(){
 const a=new N("div"),b=new N("div"),v=new N("div");let denials=0;
 const ca=mount(a,"manage",()=>denials++),cb=mount(b,"manage",()=>denials++),cv=mount(v,"view",()=>denials++);
 await flush();connected();await flush();
 ok(!find(v,"+1"),"viewer has no edit buttons");
 // Capture both clicks before simulated notification can replace the second control.
 const plusA=find(a,"+1"),plusB=find(b,"+5");
 plusA.click();plusB.click();await flush();
 // The signal may block a stale second click: retry only after fresh fetch, not a lost accepted write.
 if(snapshot.cells[0].count===1){find(b,"+5").click();await flush()}
 ok(snapshot.cells[0].count===6&&[a,b,v].every(r=>r.textContent.includes("6 個")),"two management instances and viewer converge");
 failAfterCommit=true;find(a,"+1").click();await flush();
 ok(ca.hasPending()&&snapshot.cells[0].count===7,"committed write with lost response pending");
 const retryId=calls.at(-1).op;find(a,"同じ操作を再送").click();await flush();
 ok(calls.at(-1).op===retryId&&snapshot.cells[0].count===7&&!ca.hasPending(),"same operation ID retry does not double add");
 const before=snapshot;
 const gate=deferred();readGate=gate.promise;ca.refresh();await flush();
 net.onLine=false;fire(events,"offline");await flush();
 ok(find(a,"+1").disabled&&find(b,"+1").disabled&&channels.size===0,"offline immediately freezes both editors and unsubscribes");
 gate.resolve(before);await flush();
 ok(find(a,"+1").disabled&&a.textContent.includes("同期未確認"),"old in-flight read cannot re-enable offline editor");
 net.onLine=true;fire(events,"online");await flush();connected();await flush();
 ok(!find(a,"+1").disabled&&!find(b,"+1").disabled,"fresh read after reconnect enables editors");
 const gate2=deferred();readGate=gate2.promise;ca.refresh();await flush();
 notify(snapshot.revision+1);await flush();
 ok(find(a,"+1").disabled,"notified newer revision blocks stale editing");
 const newer={...snapshot,revision:snapshot.revision+1,cells:snapshot.cells.map(c=>({...c,count:8,revision:snapshot.revision+1}))};snapshot=newer;
 gate2.resolve(before);await flush();ok(!find(a,"+1").disabled&&a.textContent.includes("8 個"),"queued fresh read resolves notified revision");
 doc.hidden=true;fire(docEvents,"visibilitychange");await flush();
 ok(channels.size===0&&find(a,"+1").disabled,"hidden page stops subscriptions and input");
 doc.hidden=false;fire(docEvents,"visibilitychange");await flush();connected();await flush();
 ok(!find(a,"+1").disabled&&channels.size===3,"visible page refreshes and resubscribes");
 denied=true;await ca.refresh();await cb.refresh();await cv.refresh();await flush();
 ok(denials===3&&a.children.length===0&&b.children.length===0&&v.children.length===0&&channels.size===0,"revocation clears all screens and subscriptions");
 ok(removed>=3,"subscription cleanup");
 console.log(tests.length+" checks passed: "+tests.join(", "));
}

for(const [key,value] of Object.entries({document:doc,window:win,navigator:net,crypto:{randomUUID:()=>String(++id)},setInterval:()=>1,clearInterval:()=>{}}))Object.defineProperty(globalThis,key,{value,configurable:true,writable:true});
await main();
