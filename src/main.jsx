import React from 'react';
import {createRoot} from 'react-dom/client';
import {createClient} from '@supabase/supabase-js';
import {Activity,BookOpen,Bot,CandlestickChart,LayoutDashboard,LockKeyhole,LogOut,Menu,Settings2,ShieldAlert,Wifi} from 'lucide-react';
import {createChart,CandlestickSeries,LineSeries} from 'lightweight-charts';
import './styles.css';
import {EMPTY_PLAN,computeRisk,createZonePrimitive,formatPrice,levelKind} from './risk.js';
import {RiskInputs,RiskTable} from './RiskPanel.jsx';

// Rejects levels that belong to another instrument, e.g. 3628 on EURUSD.
const fitsPrice=(price,last)=>!last||Math.abs(price/last-1)<0.3;
const loadPair=()=>{try{return localStorage.getItem('chart-pair')||'EURUSD';}catch{return 'EURUSD';}};
const loadPlans=()=>{try{return JSON.parse(localStorage.getItem('risk-plans'))||{};}catch{return {};}};

const supabase=import.meta.env.VITE_SUPABASE_URL&&import.meta.env.VITE_SUPABASE_ANON_KEY
  ? createClient(import.meta.env.VITE_SUPABASE_URL,import.meta.env.VITE_SUPABASE_ANON_KEY)
  : null;

function AuthScreen(){
  const [mode,setMode]=React.useState('signin');
  const [email,setEmail]=React.useState('');
  const [password,setPassword]=React.useState('');
  const [name,setName]=React.useState('');
  const [busy,setBusy]=React.useState(false);
  const [message,setMessage]=React.useState('');
  const [error,setError]=React.useState('');
  async function submit(e){
    e.preventDefault();setBusy(true);setError('');setMessage('');
    try{
      if(!supabase) throw new Error('Supabase belum dikonfigurasi. Tambahkan VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY di environment deployment.');
      if(mode==='signup'){
        const {data,error}=await supabase.auth.signUp({email:email.trim(),password,options:{data:{display_name:name.trim()}}});
        if(error) throw error;
        if(data.session) setMessage('Akun berhasil dibuat. Workspace sedang disiapkan…');
        else setMessage('Pendaftaran diterima. Periksa email untuk konfirmasi, lalu masuk.');
      }else{
        const {error}=await supabase.auth.signInWithPassword({email:email.trim(),password});
        if(error) throw error;
      }
    }catch(err){setError(err.message||'Tidak dapat memproses permintaan.');}
    finally{setBusy(false);}
  }
  async function resetPassword(){
    setError('');setMessage('');
    if(!supabase){setError('Supabase belum dikonfigurasi.');return;}
    if(!email.trim()){setError('Masukkan email terlebih dahulu.');return;}
    setBusy(true);
    const {error}=await supabase.auth.resetPasswordForEmail(email.trim(),{redirectTo:window.location.origin});
    setBusy(false);
    if(error)setError(error.message);else setMessage('Link reset password dikirim jika email terdaftar. Periksa kotak masuk.');
  }
  return <div className="auth-page"><div className="auth-card">
    <div className="auth-brand"><CandlestickChart size={25}/><div><b>AI TRADING TERMINAL</b><small>PRIVATE TRADING WORKSPACE</small></div></div>
    <div className="auth-kicker">SECURE ACCESS</div><h1>{mode==='signin'?'Welcome back.':'Create your workspace.'}</h1>
    <p className="auth-desc">Masuk untuk mengakses dashboard trading pribadi Anda.</p>
    <form onSubmit={submit}>
      {mode==='signup'&&<label>Nama tampilan<input value={name} onChange={e=>setName(e.target.value)} placeholder="Nama Anda" required autoComplete="name"/></label>}
      <label>Email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com" required autoComplete="email"/></label>
      <label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Minimal 8 karakter" minLength={8} required autoComplete={mode==='signin'?'current-password':'new-password'}/></label>
      <button className="auth-submit" disabled={busy}>{busy?'Memproses…':mode==='signin'?'Masuk ke terminal':'Buat akun'}</button>
    </form>
    {mode==='signin'&&<button className="text-button" onClick={resetPassword} disabled={busy}>Lupa password?</button>}
    {error&&<div className="auth-error" role="alert">{error}</div>}
    {message&&<div className="auth-message" role="status">{message}</div>}
    <div className="auth-switch">{mode==='signin'?'Belum punya akun?':'Sudah punya akun?'} <button onClick={()=>{setMode(mode==='signin'?'signup':'signin');setError('');setMessage('');}}>{mode==='signin'?'Daftar':'Masuk'}</button></div>
    <div className="auth-foot"><LockKeyhole size={13}/> Password ditangani Supabase Auth, bukan disimpan di aplikasi.</div>
  </div></div>;
}


function LiveChart({pair,tf,onStatus,command,onReady,onCommandResult,risk,onPlanLevel,onPlanClear,onPrice,onSwitchPair}){
 const host=React.useRef(null),chartRef=React.useRef(null),candleRef=React.useRef(null),seriesRef=React.useRef([]),candlesDataRef=React.useRef([]),zoneRef=React.useRef(null),planLinesRef=React.useRef([]);
 const [chartVersion,setChartVersion]=React.useState(0);
 const [error,setError]=React.useState('');
 React.useEffect(()=>{
  if(!host.current)return;
  let chart,alive=true;onReady?.(false);
  const init=async()=>{
   try{
    chart=createChart(host.current,{layout:{background:{color:'#0c1421'},textColor:'#aab7cc'},grid:{vertLines:{color:'#1b2638'},horzLines:{color:'#1b2638'}},rightPriceScale:{borderColor:'#29364b'},timeScale:{borderColor:'#29364b',timeVisible:true},width:host.current.clientWidth,height:host.current.clientHeight||440});
    const candles=chart.addSeries(CandlestickSeries,{upColor:'#25b98a',downColor:'#e35d75',borderVisible:false,wickUpColor:'#25b98a',wickDownColor:'#e35d75'});
    const precision=pair==='EURUSD'||pair==='GBPUSD'?5:pair==='USDJPY'?3:2;candles.applyOptions({priceFormat:{type:'price',precision,minMove:1/10**precision}});
    chartRef.current=chart;candleRef.current=candles;
    zoneRef.current=createZonePrimitive();candles.attachPrimitive(zoneRef.current);planLinesRef.current=[];setChartVersion(v=>v+1);
    const {data,error:invokeError}=await supabase.functions.invoke('market-data',{body:{symbol:pair,interval:tf}});
    if(invokeError)throw invokeError;
    if(data?.error)throw new Error(data.error);
    if(!Array.isArray(data?.candles)||!data.candles.length)throw new Error('Data candle kosong.');
    if(!alive)return;
    candlesDataRef.current=data.candles;candles.setData(data.candles);chart.timeScale().fitContent();onStatus?.('Live · Twelve Data');setError('');onReady?.(true);onPrice?.(pair,data.candles.at(-1).close);setChartVersion(v=>v+1);
   }catch(e){if(alive){setError(e.message||'Gagal memuat chart');onStatus?.('Chart error');}}
  };
  init();
  const resize=new ResizeObserver(entries=>{if(chart&&entries[0])chart.applyOptions({width:entries[0].contentRect.width});});
  resize.observe(host.current);
  return ()=>{alive=false;onReady?.(false);resize.disconnect();chart?.remove();chartRef.current=null;candleRef.current=null;seriesRef.current=[];candlesDataRef.current=[];zoneRef.current=null;planLinesRef.current=[];};
 },[pair,tf]);
 React.useEffect(()=>{
  const candles=candleRef.current;if(!candles||!zoneRef.current)return;
  planLinesRef.current.forEach(line=>candles.removePriceLine(line));planLinesRef.current=[];
  const last=candlesDataRef.current.at(-1)?.close;
  const valid=risk&&!risk.error&&fitsPrice(risk.entry,last)?risk:null;zoneRef.current.setZones(valid);
  if(!valid)return;
  const add=(price,color,title)=>planLinesRef.current.push(candles.createPriceLine({price,color,lineWidth:2,lineStyle:0,axisLabelVisible:true,title}));
  const move=leg=>`${formatPrice(pair,leg.price)} (${leg.move.toFixed(2)}%)`;
  add(valid.entry,'#8a93a6',`Entry ${valid.side}: ${formatPrice(pair,valid.entry)}`);
  add(valid.tp.price,'#25c989',`Take Profit: ${move(valid.tp)}`);
  if(valid.tp2)add(valid.tp2.price,'#25c989',`TP2: ${move(valid.tp2)}`);
  add(valid.sl.price,'#ef5368',`Stop Loss: ${move(valid.sl)}`);
  if(valid.wipeout)add(valid.wipeout,'#a63d4b','Modal habis');
 },[risk,pair,chartVersion]);
 React.useEffect(()=>{
  if(!command)return;
  if(!chartRef.current||!candleRef.current){onCommandResult?.(command.id,false,'Chart belum siap.');return;}
  try{
   if(command.action==='add_indicator'){
    const rows=candlesDataRef.current||[];const indicator=command.payload?.indicator;
    if(!rows.length)throw new Error('Data candle belum tersedia.');
    if(indicator!=='SMA'&&indicator!=='EMA')throw new Error('Gunakan SMA atau EMA.');
    const period=Math.max(2,Math.min(300,Number(command.payload?.length)||14));let ema=rows[0].close;const values=[];
    rows.forEach((r,i)=>{if(indicator==='EMA')ema=i===0?r.close:(r.close*(2/(period+1))+ema*(1-2/(period+1)));const slice=rows.slice(Math.max(0,i-period+1),i+1);const value=indicator==='SMA'?slice.reduce((sum,x)=>sum+x.close,0)/slice.length:ema;if(i>=period-1)values.push({time:r.time,value});});
    if(!values.length)throw new Error('Candle tidak cukup untuk indikator '+indicator+' '+period+'.');
    const line=chartRef.current.addSeries(LineSeries,{color:indicator==='EMA'?'#f0b45d':'#7f9cff',lineWidth:2,title:indicator+' '+period});line.setData(values);seriesRef.current.push(line);
   }else if(command.action==='draw_level'){
    const price=Number(command.payload?.price);if(!Number.isFinite(price)||price<=0)throw new Error('Harga level tidak valid.');
    const levelLabel=String(command.payload?.label||'AI level');const kind=levelKind(levelLabel);if(kind){
      const last=candlesDataRef.current.at(-1)?.close;
      if(fitsPrice(price,last)){onPlanLevel?.(pair,kind,price);onCommandResult?.(command.id,true,null);return;}
      // The connector does not send a symbol with levels, so use the latest requested chart view.
      supabase.from('chart_commands').select('symbol').eq('action','set_view').order('created_at',{ascending:false}).limit(1).then(({data})=>{
       const target=data?.[0]?.symbol;
       if(!target||target===pair){const message='Level '+price+' tidak cocok dengan harga '+pair+'.';setError(message);onCommandResult?.(command.id,false,message);return;}
       onPlanLevel?.(target,kind,price);onCommandResult?.(command.id,true,null);onSwitchPair?.(target);
      });
      return;
     }const normalizedLabel=levelLabel.toUpperCase();const levelColor=normalizedLabel.includes('TP')||normalizedLabel.includes('TAKE PROFIT')?'#25c989':normalizedLabel.includes('SL')||normalizedLabel.includes('STOP LOSS')?'#ef5368':'#e9b65d';const line=candleRef.current.createPriceLine({price,color:levelColor,lineWidth:2,lineStyle:2,axisLabelVisible:true,title:levelLabel});seriesRef.current.push(line);
   }else if(command.action==='clear_drawings'){
    seriesRef.current.forEach(x=>{try{chartRef.current.removeSeries(x)}catch{try{candleRef.current.removePriceLine(x)}catch{}}});seriesRef.current=[];onPlanClear?.();
   }else throw new Error('Perintah chart tidak dikenal.');
   onCommandResult?.(command.id,true,null);
  }catch(e){setError(e.message||'Perintah chart gagal');onCommandResult?.(command.id,false,e.message||'Perintah chart gagal');}
 },[command,onCommandResult]);
 return <div className="live-chart-wrap"><div ref={host} className="live-chart"/><RiskTable symbol={pair} risk={risk}/>{error&&<div className="chart-error">{error}</div>}<div className="chart-updated">Candlestick chart · Twelve Data · Perintah AI melalui MCP</div></div>;
}

function App(){
  const [session,setSession]=React.useState(null);
  const [authLoading,setAuthLoading]=React.useState(true);
  const [tab,setTab]=React.useState('Overview');
  const [pair,setPair]=React.useState(loadPair);
  React.useEffect(()=>{try{localStorage.setItem('chart-pair',pair);}catch{}},[pair]);
  const [tf,setTf]=React.useState('15m');
 const [chartQueue,setChartQueue]=React.useState([]);
 const [chartReady,setChartReady]=React.useState(false);
 const chartQueueRef=React.useRef([]);
 const queueCommand=React.useCallback(cmd=>setChartQueue(current=>current.some(x=>x.id===cmd.id)?current:[...current,cmd]),[]);
  const [feedStatus,setFeedStatus]=React.useState('Connecting');
  const [menu,setMenu]=React.useState(false);
  const [plans,setPlans]=React.useState(loadPlans);
  const plan=React.useMemo(()=>({...EMPTY_PLAN,...plans[pair]}),[plans,pair]);
  const risk=React.useMemo(()=>computeRisk(pair,plan),[pair,plan]);
  const updatePlan=React.useCallback(patch=>setPlans(all=>({...all,[pair]:{...EMPTY_PLAN,...all[pair],...patch}})),[pair]);
  const setPlanLevel=React.useCallback((symbol,kind,price)=>setPlans(all=>({...all,[symbol]:{...EMPTY_PLAN,...all[symbol],[kind]:String(price)}})),[]);
  const dropForeignLevels=React.useCallback((symbol,last)=>setPlans(all=>{
   if(!all[symbol])return all;const next={...all[symbol]};
   ['entry','sl','tp','tp2'].forEach(key=>{if(next[key]&&!fitsPrice(Number(next[key]),last))next[key]='';});
   return {...all,[symbol]:next};
  }),[]);
  const clearPlan=React.useCallback(()=>updatePlan({entry:'',sl:'',tp:'',tp2:''}),[updatePlan]);
  React.useEffect(()=>{try{localStorage.setItem('risk-plans',JSON.stringify(plans));}catch{}},[plans]);
  const [signingOut,setSigningOut]=React.useState(false);
  React.useEffect(()=>{
    if(!supabase){setAuthLoading(false);return;}
    supabase.auth.getSession().then(({data})=>{setSession(data.session);setAuthLoading(false);});
    const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,next)=>{setSession(next);setAuthLoading(false);});
    return ()=>subscription.unsubscribe();
  },[]);
  React.useEffect(()=>{
    if(!session?.user||!supabase)return;
    const user=session.user;
    const displayName=user.user_metadata?.display_name||user.email?.split('@')[0]||'Trader';
    supabase.from('profiles').upsert({id:user.id,display_name:displayName},{onConflict:'id'}).then(()=>{});
    supabase.from('risk_settings').upsert({user_id:user.id},{onConflict:'user_id',ignoreDuplicates:true}).then(()=>{});
    supabase.from('watchlist').select('id').eq('user_id',user.id).limit(1).then(async({data})=>{
      if(!data?.length) await supabase.from('watchlist').insert(['EURUSD','GBPUSD','XAUUSD','BTCUSD','USDJPY'].map((symbol,index)=>({user_id:user.id,symbol,market_type:symbol==='BTCUSD'?'crypto':symbol==='XAUUSD'?'metal':'forex',sort_order:index})));
    });
  },[session?.user?.id]);
  React.useEffect(()=>{
   if(!session?.user||!supabase)return;
   let alive=true;
   const load=async()=>{
    const {data,error}=await supabase.from('chart_commands').select('id,symbol,timeframe,action,payload').eq('user_id',session.user.id).eq('status','pending').order('created_at',{ascending:true}).limit(50);
    if(!alive)return;if(error){console.error('Failed to load chart commands',error);return;}(data||[]).forEach(queueCommand);
   };load();
   const channel=supabase.channel('chart-commands-'+session.user.id).on('postgres_changes',{event:'INSERT',schema:'public',table:'chart_commands',filter:'user_id=eq.'+session.user.id},payload=>{if(alive&&payload.new?.status==='pending')queueCommand(payload.new);}).subscribe();
   return ()=>{alive=false;supabase.removeChannel(channel);};
  },[session?.user?.id,queueCommand]);
  React.useEffect(()=>{
   chartQueueRef.current=chartQueue;const cmd=chartQueue[0];if(!cmd||!session?.user||!supabase)return;
   if(cmd.action==='set_view'){
    if(pair!==cmd.symbol||tf!==cmd.timeframe){if(chartReady)setChartReady(false);setPair(cmd.symbol);setTf(cmd.timeframe);return;}
    if(!chartReady)return;
    supabase.from('chart_commands').update({status:'applied',applied_at:new Date().toISOString()}).eq('id',cmd.id).eq('user_id',session.user.id).then(({error})=>{if(error){console.error('Could not acknowledge chart view',error);return;}setChartQueue(q=>q.filter(x=>x.id!==cmd.id));});
   }
  },[chartQueue,chartReady,pair,tf,session?.user?.id]);
  const activeChartCommand=chartQueue[0]?.action==='set_view'?null:(chartQueue[0]||null);
  const handleChartCommandResult=React.useCallback(async(id,success,message)=>{
   const current=chartQueueRef.current[0];if(!current||current.id!==id||!session?.user)return;
   const status=success?'applied':'failed';const {error}=await supabase.from('chart_commands').update({status,applied_at:success?new Date().toISOString():null}).eq('id',id).eq('user_id',session.user.id);
   if(error){console.error('Could not save chart command result',error);return;}if(!success)console.error('Chart command failed',message);setChartQueue(q=>q.filter(x=>x.id!==id));
  },[session?.user?.id]);
  const nav=[['Overview',LayoutDashboard],['Markets & Charts',CandlestickChart],['AI Analyst',Bot],['Positions',Activity],['Trading Journal',BookOpen],['Connections',Wifi],['Risk Controls',ShieldAlert],['Settings',Settings2]];
  const pairs=['EURUSD','GBPUSD','XAUUSD','BTCUSD','USDJPY'];
  async function signOut(){setSigningOut(true);await supabase?.auth.signOut();setSigningOut(false);}
  if(authLoading)return <div className="loading-screen">Loading secure workspace…</div>;
  if(!session)return <AuthScreen/>;
  return <div className="shell"><aside className={menu?'sidebar open':'sidebar'}><div className="brand"><CandlestickChart/><div><b>AT TERMINAL</b><small>AI TRADING WORKSPACE</small></div></div><label>WORKSPACE</label>{nav.map(([n,I])=><button key={n} className={tab===n?'nav active':'nav'} onClick={()=>{setTab(n);setMenu(false)}}><I size={17}/>{n}</button>)}<div className="safe"><LockKeyhole/><b>Protected workspace</b><p>Trading execution remains disabled until secure MT5 connection and risk checks are configured.</p><small>● EXECUTION DISABLED</small></div></aside>{menu&&<button className="scrim" onClick={()=>setMenu(false)}/>}<main><header><button className="hamb" onClick={()=>setMenu(!menu)}><Menu/></button><span>Workspace　/　<b>{tab}</b></span><div className="header-user"><i>● {feedStatus==='Live · Twelve Data'?'● Market feed live':feedStatus==='Connecting'?'Loading market data':'Market feed issue'}</i><span>{session.user.email}</span><button onClick={signOut} disabled={signingOut} title="Keluar"><LogOut size={15}/></button></div></header><section className="wrap"><div className="intro"><div><small>PERSONAL TRADING COMMAND CENTER</small><h1>{tab==='Overview'?'Good trading starts with a clear view.':tab}</h1><p>Monitor markets, review AI insights, and keep every trade accountable.</p></div><span className="chip">PRIVATE WORKSPACE</span></div><div className="stats">{[['Account balance','—','Connect MT5 account'],["Today's P&L",'—','Waiting for account data'],['Open positions','0','No account connected'],['Win rate','—','Journal calculates this']].map(x=><article key={x[0]}><small>{x[0]}</small><strong>{x[1]}</strong><p>{x[2]}</p></article>)}</div><div className="columns"><article className="panel chart"><div className="panelhead"><div><small>MARKET OVERVIEW</small><h2>{pair}　<span className="tag">FX / CFD</span></h2></div><span className="muted">{feedStatus==='Live · Twelve Data'?'LIVE DATA':feedStatus==='Connecting'?'LOADING…':'DATA ISSUE'}</span></div><div className="tools"><select value={pair} onChange={e=>setPair(e.target.value)}>{pairs.map(p=><option key={p}>{p}</option>)}</select><div>{['1m','5m','15m','1h','4h','1D'].map(t=><button key={t} className={tf===t?'chosen':''} onClick={()=>setTf(t)}>{t}</button>)}</div></div><LiveChart pair={pair} tf={tf} onStatus={setFeedStatus} command={chartReady?activeChartCommand:null} onReady={setChartReady} onCommandResult={handleChartCommandResult} risk={risk} onPlanLevel={setPlanLevel} onPlanClear={clearPlan} onPrice={dropForeignLevels} onSwitchPair={setPair}/><RiskInputs plan={plan} risk={risk} onChange={updatePlan} onClear={clearPlan}/><footer>Pair: {pair}<span>Timeframe: {tf}</span><span>Source: {feedStatus==='Live · Twelve Data'?'Twelve Data':'Unavailable'}</span></footer></article><article className="panel"><small>YOUR MARKETS</small><h2>Watchlist</h2>{pairs.map((p,i)=><button key={p} className="pair" onClick={()=>setPair(p)}><b>{p}</b><span>—</span></button>)}<p className="muted">Prices will appear after a verified market feed is connected.</p></article></div><div className="columns lower"><article className="panel"><small>YOUR AI CO-PILOT</small><h2><Bot size={18}/> Market analyst</h2><p>Ask AI to review market structure, compare pairs, explain setups, or evaluate your journal.</p><div className="disabled">AI provider not connected</div></article><article className="panel"><small>BROKER CONNECTION</small><h2>Valetax · MetaTrader 5</h2><div className="modes"><div><LockKeyhole/>Investor<small>Read-only access</small></div><div><Activity/>Trader<small>Execution access</small></div></div><button className="connect" onClick={()=>setTab('Connections')}>Set up secure connection →</button><p className="muted">Do not enter broker passwords until encrypted credential storage and the MT5 bridge are ready.</p></article></div><div className="end"><span>AI Trading Terminal · Private build 0.2</span><span><ShieldAlert size={13}/> Execution locked by default</span></div></section></main></div>;
}
createRoot(document.getElementById('root')).render(<App/>);
