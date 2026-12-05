import {createItemReadHandler} from "./item-read-handler.mjs";
import {projectNativeItems} from "./native-item-read-model.mjs";
const nav={url:Deno.env.get("SUPABASE_URL")||"",key:Deno.env.get("SUPABASE_ANON_KEY")||""};
if(nav.url!=="https://gsyddnwcpjzflnvtjmgy.supabase.co"||!nav.key)throw Error("Navigator development config required");
const external={url:"https://esfgrykcvdctnvdqipbj.supabase.co",key:"sb_publishable_Rwb3qaRXdWZoo05LrbFaDg_29tMI7uI"};
Deno.serve(createItemReadHandler({nav,external,project:projectNativeItems,serviceKey:Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"",origin:"https://kazz-event-navigator-dev.vercel.app"}));
