import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const tools=[
{name:"get_terminal_status",description:"Read broker connection and risk controls.",inputSchema:{type:"object",properties:{}}},
{name:"list_watchlist",description:"Read user's market watchlist.",inputSchema:{type:"object",properties:{}}},
{name:"list_open_positions",description:"Read open trade journal entries; not live broker positions.",inputSchema:{type:"object",properties:{}}},
{name:"set_chart_view",description:"Queue chart symbol and timeframe change.",inputSchema:{type:"object",properties:{symbol:{type:"string",enum:["EURUSD","GBPUSD","XAUUSD","BTCUSD","USDJPY"]},timeframe:{type:"string",enum:["1m","5m","15m","1h","4h","1D"]}},required:["symbol","timeframe"]}},
{name:"add_chart_indicator",description:"Queue chart indicator.",inputSchema:{type:"object",properties:{indicator:{type:"string",enum:["SMA","EMA","RSI","MACD","Bollinger Bands","VWAP"]},length:{type:"integer",minimum:2,maximum:300}},required:["indicator"]}},
{name:"draw_chart_level",description:"Queue a horizontal chart price level.",inputSchema:{type:"object",properties:{price:{type:"number",exclusiveMinimum:0},label:{type:"string",maxLength:80}},required:["price"]}}
];
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return Response.json({error:"MCP uses POST."},{status:405,headers:cors});
 const authorization=req.headers.get("Authorization")||"";
 if(!authorization.startsWith("Bearer "))return Response.json({error:"Supabase user access token required."},{status:401,headers:cors});
 const sb=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_ANON_KEY")!,{global:{headers:{Authorization:authorization}}});
 const {data:{user},error}=await sb.auth.getUser();
 if(error||!user)return Response.json({error:"Invalid or expired user token."},{status:401,headers:cors});
 const reply=(id,result)=>Response.json({jsonrpc:"2.0",id,result},{headers:{...cors,"Content-Type":"application/json"}});
 try{
 const b=await req.json(),id=b.id??null;
 if(b.method==="initialize")return reply(id,{protocolVersion:"2025-03-26",capabilities:{tools:{}},serverInfo:{name:"ai-trading-terminal",version:"0.1.0"}});
 if(b.method==="notifications/initialized")return new Response(null,{status:202,headers:cors});
 if(b.method==="ping")return reply(id,{});
 if(b.method==="tools/list")return reply(id,{tools});
 if(b.method!=="tools/call")return Response.json({jsonrpc:"2.0",id,error:{code:-32601,message:"Method not found"}},{headers:cors});
 const n=b.params?.name,a=b.params?.arguments||{};let data;
 if(n==="get_terminal_status"){
 const [ac,risk]=await Promise.all([sb.from("trading_accounts").select("broker,platform,account_mode,connection_status,is_enabled").eq("user_id",user.id),sb.from("risk_settings").select("*").eq("user_id",user.id).maybeSingle()]);
 if(ac.error||risk.error)throw new Error(ac.error?.message||risk.error?.message);
 data={accounts:ac.data,risk:risk.data,execution:"DISABLED_UNTIL_MT5_BRIDGE_VALIDATED"};
 }else if(n==="list_watchlist"){
 const q=await sb.from("watchlist").select("symbol,market_type,sort_order").eq("user_id",user.id).order("sort_order");if(q.error)throw q.error;data=q.data;
 }else if(n==="list_open_positions"){
 const q=await sb.from("trade_journal").select("id,symbol,side,volume,entry_price,stop_loss,take_profit,status,opened_at").eq("user_id",user.id).eq("status","open");if(q.error)throw q.error;data={records:q.data,note:"Journal only; live MT5 positions need bridge."};
 }else if(["set_chart_view","add_chart_indicator","draw_chart_level"].includes(n)){
 const symbol=String(a.symbol||"EURUSD").toUpperCase(),timeframe=String(a.timeframe||"15m");
 if(n==="set_chart_view"&&(!["EURUSD","GBPUSD","XAUUSD","BTCUSD","USDJPY"].includes(symbol)||!["1m","5m","15m","1h","4h","1D"].includes(timeframe)))throw new Error("Unsupported symbol/timeframe");
 if(n==="add_chart_indicator"&&!["SMA","EMA","RSI","MACD","Bollinger Bands","VWAP"].includes(a.indicator))throw new Error("Unsupported indicator");
 if(n==="draw_chart_level"&&(!Number.isFinite(a.price)||a.price<=0))throw new Error("Invalid price");
 const action=n==="set_chart_view"?"set_view":n==="add_chart_indicator"?"add_indicator":"draw_level";
 const q=await sb.from("chart_commands").insert({user_id:user.id,symbol,timeframe,action,payload:a}).select("id,action,status").single();if(q.error)throw q.error;data={queued:true,command:q.data};
 }else throw new Error("Unknown tool");
 return reply(id,{content:[{type:"text",text:JSON.stringify(data)}]});
 }catch(e){return reply(id,{content:[{type:"text",text:String(e?.message||e)}],isError:true});}
});