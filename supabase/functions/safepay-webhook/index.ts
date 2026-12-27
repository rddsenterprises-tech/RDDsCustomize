import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const hex=(b:Uint8Array)=>Array.from(b).map(x=>x.toString(16).padStart(2,"0")).join("");
Deno.serve(async(req)=>{
 if(req.method!=="POST") return new Response("Method not allowed",{status:405});
 const raw=await req.text();
 const signature=req.headers.get("X-SFPY-SIGNATURE")||"";
 const secret=Deno.env.get("SAFEPAY_WEBHOOK_SECRET");
 if(!secret||!signature) return new Response("Webhook signature configuration missing",{status:401});
 const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-512"},false,["sign"]);
 const expected=hex(new Uint8Array(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(raw))));
 const a=expected.toLowerCase(),b=signature.toLowerCase();
 let diff=a.length^b.length; for(let i=0;i<Math.max(a.length,b.length);i++) diff|=(a.charCodeAt(i)||0)^(b.charCodeAt(i)||0);
 if(diff!==0) return new Response("Invalid signature",{status:401});
 let event:any; try{event=JSON.parse(raw)}catch{return new Response("Invalid JSON",{status:400})}
 const data=event?.data||{},tracker=data?.tracker;
 if(typeof tracker!=="string") return new Response("No tracker",{status:400});
 const admin=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
 if(event?.type==="payment.succeeded" && data?.state==="TRACKER_ENDED" && data?.currency==="PKR" && Number.isFinite(Number(data?.amount))){
  const {data:order,error}=await admin.from("orders").select("id,total").eq("safepay_tracker",tracker).eq("payment_method","safepay").maybeSingle();
  if(error) return new Response("Database lookup failed",{status:500});
  if(order && Math.round(Number(order.total)*100)===Number(data.amount)){
   const {error:updateError}=await admin.from("orders").update({payment_status:"Paid",payment_verified_at:new Date().toISOString()}).eq("id",order.id);
   if(updateError) return new Response("Database update failed",{status:500});
  }
 }
 return Response.json({received:true});
});