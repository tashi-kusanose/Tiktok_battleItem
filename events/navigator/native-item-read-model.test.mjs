import {projectNativeItems,remainingNativeTime} from "./native-item-read-model.mjs";

const now=1000000000,hr=3600000;
const row={public_room_id:"test-room",updated_at:"2026-12-03",state_data:[
{id:"a",name:"A",counts:{glove:3,mist:1},expirations:{glove:[now-1,now+2*hr],mist:[now-1]}},
{id:"b",name:"B",counts:{glove:1},expirations:{glove:[now+hr]}},
{id:"c",name:"C",counts:{glove:1},expirations:{}},
{id:"d",name:"D",counts:{hammer:1},expirations:{hammer:[now]}},
{id:"e",name:"E",counts:{booster2:1},expirations:{}}]};
const original=JSON.stringify(row),p=projectNativeItems(row,"test-room",{now});
const checks=[],ok=(v,n)=>{if(!v)throw Error(n);checks.push(n)},deny=(fn,n)=>{let y=false;try{fn()}catch{y=true}ok(y,n)};
ok(p.readOnly,"read only");ok(p.totals.glove===4&&p.totals.mist===0,"expired deduction");ok(p.holders.map(h=>h.id).join("")==="bace","stable earliest glove ordering and empty holder removal");ok(p.holders[1].untracked.glove===1,"untracked expiry retained");ok(p.holders[2].expiry.glove===null,"no fabricated expiry");ok(JSON.stringify(row)===original,"original snapshot unchanged");ok(remainingNativeTime(now+25*hr+1,now)==="1日2時間","native rounded hours");ok(remainingNativeTime(now,now)===null,"expired boundary");deny(()=>projectNativeItems(row,"other",{now}),"room mismatch");deny(()=>projectNativeItems({...row,state_data:[row.state_data[0],row.state_data[0]]},"test-room",{now}),"duplicate holders");deny(()=>projectNativeItems({...row,state_data:[{id:"x",name:"X",counts:{glove:0},expirations:{glove:[now+1]}}]},"test-room",{now}),"inconsistent expiry");deny(()=>projectNativeItems({...row,state_data:[{id:"x",name:"X",counts:{glove:-1}}]},"test-room",{now}),"negative count");console.log(checks.length+" checks passed: "+checks.join(", "));
