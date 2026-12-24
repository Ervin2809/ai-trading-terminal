
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const symbols: Record<string,string> = { EURUSD:"EUR/USD", GBPUSD:"GBP/USD", XAUUSD:"XAU/USD", BTCUSD:"BTC/USD", USDJPY:"USD/JPY" };
const intervals: Record<string,string> = { "1m":"1min", "5m":"5min", "15m":"15min", "1h":"1h", "4h":"4h", "1D":"1day" };
Deno.serve(async (req:Request) => {
  if(req.method==="OPTIONS") return new Response("ok",{headers:corsHeaders});
  if(req.method!=="POST") return Response.json({error:"Method not allowed"},{status:405,headers:corsHeaders});
  const apiKey=Deno.env.get("TWELVE_DATA_API_KEY");
  if(!apiKey) return Response.json({error:"Market feed belum dikonfigurasi. Atur TWELVE_DATA_API_KEY di Supabase Edge Function Secrets."},{status:503,headers:corsHeaders});
  try {
    const body=await req.json();
    const symbol=symbols[String(body.symbol||"").toUpperCase()];
    const interval=intervals[String(body.interval||"")];
    if(!symbol||!interval) return Response.json({error:"Simbol atau timeframe tidak didukung."},{status:400,headers:corsHeaders});
    const url=new URL("https://api.twelvedata.com/time_series");
    url.searchParams.set("symbol",symbol);url.searchParams.set("interval",interval);
    url.searchParams.set("outputsize","120");url.searchParams.set("format","JSON");url.searchParams.set("apikey",apiKey);
    const upstream=await fetch(url.toString(),{headers:{Accept:"application/json"}});
    const payload=await upstream.json();
    if(!upstream.ok||payload.status==="error"||!Array.isArray(payload.values))
      return Response.json({error:payload.message||"Penyedia data pasar belum mengembalikan candle."},{status:502,headers:corsHeaders});
    const candles=payload.values.map((v:Record<string,string>)=>({
      time:Math.floor(new Date(v.datetime.replace(" ","T")+"Z").getTime()/1000),
      open:Number(v.open),high:Number(v.high),low:Number(v.low),close:Number(v.close)
    })).filter((v:{time:number;open:number;high:number;low:number;close:number})=>
      Number.isFinite(v.time)&&Number.isFinite(v.open)&&Number.isFinite(v.high)&&Number.isFinite(v.low)&&Number.isFinite(v.close)
    ).sort((a:{time:number},b:{time:number})=>a.time-b.time);
    return Response.json({symbol,interval,candles,source:"Twelve Data"},{headers:{...corsHeaders,"Cache-Control":"private, max-age=15"}});
  } catch {
    return Response.json({error:"Permintaan data pasar gagal diproses."},{status:500,headers:corsHeaders});
  }
});
