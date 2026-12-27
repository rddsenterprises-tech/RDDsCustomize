import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors={ "Access-Control-Allow-Origin":"*", "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods":"POST, OPTIONS" };
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS") return new Response("ok",{headers:cors});
 try {
  if(req.method!=="POST") return new Response("Method not allowed",{status:405,headers:cors});
  const auth=req.headers.get("Authorization")||"";
  const userClient=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_ANON_KEY")!,{global:{headers:{Authorization:auth}}});
  const {data:{user},error:userErr}=await userClient.auth.getUser();
  if(userErr||!user) return Response.json({error:"Authentication required"},{status:401,headers:cors});
  const {order_id}=await req.json();
  if(typeof order_id!=="string") return Response.json({error:"order_id is required"},{status:400,headers:cors});
  const admin=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const {data:order,error}=await admin.from("orders").select("id,user_id,total,payment_method,payment_status,order_number").eq("id",order_id).eq("user_id",user.id).single();
  if(error||!order||order.payment_method!=="safepay"||order.payment_status==="Paid") return Response.json({error:"Order unavailable for payment"},{status:404,headers:cors});
  const secret=Deno.env.get("SAFEPAY_SECRET_KEY"), merchant=Deno.env.get("SAFEPAY_API_KEY");
  const environment=(Deno.env.get("SAFEPAY_ENVIRONMENT")||"sandbox").toLowerCase();
  if(!secret||!merchant) return Response.json({error:"Safepay credentials are not configured yet. Please choose COD or SadaPay for now."},{status:503,headers:cors});
  const host=environment==="production"?"https://api.getsafepay.com":"https://sandbox.api.getsafepay.com";
  const trackerRes=await fetch(host+"/order/payments/v3/",{method:"POST",headers:{"Content-Type":"application/json","X-SFPY-MERCHANT-SECRET":secret},body:JSON.stringify({merchant_api_key:merchant,intent:"CYBERSOURCE",mode:"payment",entry_mode:"raw",currency:"PKR",amount:Math.round(Number(order.total)*100),metadata:{order_id:order.id,order_number:order.order_number}})});
  const trackerJson=await trackerRes.json();
  if(!trackerRes.ok) return Response.json({error:"Safepay could not create a payment session",details:trackerJson},{status:502,headers:cors});
  const tracker=trackerJson?.data?.tracker?.token||trackerJson?.tracker?.token;
  if(!tracker) return Response.json({error:"Safepay response did not contain a tracker"},{status:502,headers:cors});
  const passportRes=await fetch(host+"/client/passport/v1/token",{method:"POST",headers:{"Content-Type":"application/json","X-SFPY-MERCHANT-SECRET":secret},body:"{}"});
  const passportJson=await passportRes.json();
  if(!passportRes.ok) return Response.json({error:"Safepay authentication token could not be created",details:passportJson},{status:502,headers:cors});
  const tbt=passportJson?.data?.token||passportJson?.data||passportJson?.token;
  if(typeof tbt!=="string") return Response.json({error:"Safepay passport response was invalid"},{status:502,headers:cors});
  const site=Deno.env.get("STORE_URL")||"https://rddscustomize.vercel.app";
  const checkoutBase=environment==="production"?"https://getsafepay.com/checkout/pay":"https://sandbox.api.getsafepay.com/checkout/pay";
  const params=new URLSearchParams({tracker,tbt,environment,source:"hosted",redirect_url:site+"/shop?payment=complete",cancel_url:site+"/shop?payment=cancel"});
  const checkout_url=checkoutBase+"?"+params.toString();
  await admin.from("orders").update({safepay_tracker:tracker,payment_status:"Awaiting verification"}).eq("id",order.id);
  return Response.json({checkout_url,tracker},{headers:cors});
 } catch(e) { return Response.json({error:e instanceof Error?e.message:"Unexpected error"},{status:500,headers:cors}); }
});