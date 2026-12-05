// Dedicated dev edge gateway client. Both sessions must be obtained separately by a supported flow.
import {config} from "./cloud-config.mjs";
const uuid=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export function createNativeReadAdapter({navigatorClient,externalClient,fetcher=fetch}){
 let epoch=0,closed=false,controller=null;
 function invalidate(){epoch++;controller?.abort();controller=null}
 async function read(room){
  if(closed||!uuid(room))throw Error("BAD_CONTEXT");
  invalidate();const ticket=epoch,abort=new AbortController();controller=abort;
  const current=()=>{if(closed||ticket!==epoch)throw Error("STALE_REQUEST")};
  try{
   const [nav,ext]=await Promise.all([navigatorClient.auth.getSession(),externalClient.auth.getSession()]);current();
   const a=nav.data?.session?.access_token,b=ext.data?.session?.access_token;
   if(nav.error||ext.error||!a||!b)throw Error("BOTH_SESSIONS_REQUIRED");
   const response=await fetcher(config.url+"/functions/v1/navigator-item-read",{method:"POST",headers:{apikey:config.publishableKey,Authorization:"Bearer "+a,"Content-Type":"application/json"},body:JSON.stringify({room,externalAccessToken:b}),cache:"no-store",credentials:"omit",redirect:"error",signal:abort.signal});current();
   if(!response.ok)throw Error("ITEM_READ_DENIED");
   const result=await response.json();current();
   const [n2,e2]=await Promise.all([navigatorClient.auth.getSession(),externalClient.auth.getSession()]);current();
   if(n2.error||e2.error||n2.data?.session?.access_token!==a||e2.data?.session?.access_token!==b)throw Error("SESSION_CHANGED");
   if(result?.snapshot?.readOnly!==true||!Array.isArray(result.snapshot.holders)||!Number.isSafeInteger(result.bindingRevision)||result.bindingRevision<1)throw Error("INVALID_RESULT");
   return result.snapshot;
  }finally{if(controller===abort)controller=null}
 }
 return Object.freeze({read,invalidate,close(){closed=true;invalidate()}});
}
// No write method. Not mounted until separate real-account auth flow is validated.
