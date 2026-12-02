import {creatorContext,integrationModel,homeContentCandidate} from "./home-integration.mjs";
const $=id=>document.getElementById(id);
const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const profile={id:id(1),owner_user_id:id(2),display_name:"テスト配信者"};
const context=creatorContext(profile,id(2));
$("name").textContent=context.displayName;$("profile").textContent=context.profileId;
let model;
const labels={standalone:"未連携・単体利用中",pending:"所有権確認待ち",verified:"所有権確認済み（架空）",different_profile:"配信者IDが異なります",cancelled:"連携取消済み",stopped:"共有停止済み"};
function render(){
 const scenario=$("scenario").value,room={id:id(3),display_name:"検証用イベント",active:scenario!=="stopped"};
 const binding=scenario==="standalone"?null:{profileId:scenario==="different_profile"?id(9):id(1),status:scenario==="different_profile"||scenario==="stopped"?"verified":scenario,itemPublicRoomId:id(4)};
 model=integrationModel(context,room,binding);
 $("status").textContent=labels[model.status]||"利用不可";
 $("item").textContent=model.item?"連携候補ID確認済み（架空）":"単体利用・連携なし";
 $("event").textContent=model.event?"閲覧用・管理用の接続先あり（架空）":"単体利用・連携なし";
 $("candidate").disabled=model.status!=="verified"||!$("consent").checked;
 $("result").textContent="未作成";
}
for(const key of ["scenario","consent","visible"])$(key).addEventListener("change",render);
$("candidate").addEventListener("click",()=>{try{$("result").textContent=JSON.stringify(homeContentCandidate(model,{consent:$("consent").checked,visible:$("visible").checked}),null,2)}catch{$("result").textContent="登録条件を満たしていません。"}});
render();
