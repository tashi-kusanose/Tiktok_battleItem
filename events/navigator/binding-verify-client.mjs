// Adapter for a future home-linked UI. Both clients must already have authenticated sessions.
// No password, token, or challenge is saved in storage or written into a URL.
import {config} from "./cloud-config.mjs";
export async function verifyCreatorBinding({navigatorClient,externalClient,store,room,revision,fetcher=fetch}){
 if(!navigatorClient||!externalClient||!store||!Number.isSafeInteger(revision)||revision<1)throw Error("連携設定を確認してください。");
 const [nav,ext]=await Promise.all([navigatorClient.auth.getSession(),externalClient.auth.getSession()]);
 if(nav.error||ext.error||!nav.data?.session?.access_token||!ext.data?.session?.access_token)throw Error("両方のサービスへのログインが必要です。");
 const challenge=await store.bindingBegin(room,revision);
 if(!challenge?.challenge||challenge.revision!==revision)throw Error("連携申請が変更されました。再確認してください。");
 const res=await fetcher(config.url+"/functions/v1/navigator-binding-proof",{method:"POST",headers:{apikey:config.publishableKey,Authorization:"Bearer "+nav.data.session.access_token,"Content-Type":"application/json"},body:JSON.stringify({room,challenge:challenge.challenge,revision,externalAccessToken:ext.data.session.access_token}),cache:"no-store",credentials:"omit",redirect:"error",signal:AbortSignal.timeout(45000)});
 if(!res.ok)throw Error("所有権確認に失敗しました。両方のログインと連携先を確認してください。");
 const result=await res.json();
 if(result?.status!=="verified"||result.revision!==revision+1)throw Error("確認結果を再取得してください。");
 return result;
}
