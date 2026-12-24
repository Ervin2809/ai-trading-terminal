import React from 'react';
import {createRoot} from 'react-dom/client';
import {createClient} from '@supabase/supabase-js';
import {Activity,BookOpen,Bot,CandlestickChart,LayoutDashboard,LockKeyhole,LogOut,Menu,Settings2,ShieldAlert,Wifi} from 'lucide-react';
import {createChart,CandlestickSeries} from 'lightweight-charts';
import './styles.css';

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


function LiveChart({pair,tf,onStatus}){
  const host=React.useRef(null),chartRef=React.useRef(null),seriesRef=React.useRef(null);
  const [status,setStatus]=React.useState('Memuat data pasar…');
  const [lastUpdate,setLastUpdate]=React.useState('');
  const firstLoad=React.useRef(true);
  React.useEffect(()=>{
    if(!host.current)return;
    const chart=createChart(host.current,{width:host.current.clientWidth,height:360,layout:{background:{color:'#0c1421'},textColor:'#91a0b7'},grid:{vertLines:{color:'#1b2940'},horzLines:{color:'#1b2940'}},rightPriceScale:{borderColor:'#293750'},timeScale:{borderColor:'#293750',timeVisible:true,secondsVisible:false,rightOffset:5},crosshair:{mode:1}});
    const series=chart.addSeries(CandlestickSeries,{upColor:'#25b98a',downColor:'#ef6475',borderUpColor:'#25b98a',borderDownColor:'#ef6475',wickUpColor:'#25b98a',wickDownColor:'#ef6475'});
    chartRef.current=chart;seriesRef.current=series;
    const resize=new ResizeObserver(entries=>{for(const entry of entries){const width=Math.floor(entry.contentRect.width);if(width>0)chart.applyOptions({width,height:360});}});
    resize.observe(host.current);
    return ()=>{resize.disconnect();chart.remove();chartRef.current=null;seriesRef.current=null;};
  },[]);
  React.useEffect(()=>{
    let active=true;
    firstLoad.current=true;
    async function load(){
      if(!lastUpdate)setStatus('Mengambil candle dari Twelve Data…');
      const {data,error}=await supabase.functions.invoke('market-data',{body:{symbol:pair,interval:tf}});
      if(!active)return;
      if(error||data?.error){const message=data?.error||error?.message||'Feed belum tersedia.';onStatus?.('Unavailable');if(!lastUpdate)setStatus(message);return;}
      if(!Array.isArray(data?.candles)||!data.candles.length){onStatus?.('Unavailable');if(!lastUpdate)setStatus('Belum ada candle untuk simbol ini.');return;}
      seriesRef.current?.setData(data.candles);
      if(firstLoad.current){chartRef.current?.timeScale().fitContent();firstLoad.current=false;}
      setLastUpdate(new Date().toLocaleTimeString());setStatus('');onStatus?.('Connected');
    }
    onStatus?.('Connecting');
    load();
    const timer=setInterval(load,30000);
    return ()=>{active=false;clearInterval(timer);};
  },[pair,tf]);
  return <div className="live-chart-wrap"><div ref={host} className="live-chart"/>{status&&<div className="chart-status"><b>{status}</b><small>Pastikan secret TWELVE_DATA_API_KEY sudah diatur di Supabase.</small></div>}{lastUpdate&&<div className="chart-updated">Data terakhir dimuat {lastUpdate} · Twelve Data</div>}</div>;
}

function App(){
  const [session,setSession]=React.useState(null);
  const [authLoading,setAuthLoading]=React.useState(true);
  const [tab,setTab]=React.useState('Overview');
  const [pair,setPair]=React.useState('EURUSD');
  const [tf,setTf]=React.useState('15m');
  const [feedStatus,setFeedStatus]=React.useState('Connecting');
  const [menu,setMenu]=React.useState(false);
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
  const nav=[['Overview',LayoutDashboard],['Markets & Charts',CandlestickChart],['AI Analyst',Bot],['Positions',Activity],['Trading Journal',BookOpen],['Connections',Wifi],['Risk Controls',ShieldAlert],['Settings',Settings2]];
  const pairs=['EURUSD','GBPUSD','XAUUSD','BTCUSD','USDJPY'];
  async function signOut(){setSigningOut(true);await supabase?.auth.signOut();setSigningOut(false);}
  if(authLoading)return <div className="loading-screen">Loading secure workspace…</div>;
  if(!session)return <AuthScreen/>;
  return <div className="shell"><aside className={menu?'sidebar open':'sidebar'}><div className="brand"><CandlestickChart/><div><b>AT TERMINAL</b><small>AI TRADING WORKSPACE</small></div></div><label>WORKSPACE</label>{nav.map(([n,I])=><button key={n} className={tab===n?'nav active':'nav'} onClick={()=>{setTab(n);setMenu(false)}}><I size={17}/>{n}</button>)}<div className="safe"><LockKeyhole/><b>Protected workspace</b><p>Trading execution remains disabled until secure MT5 connection and risk checks are configured.</p><small>● EXECUTION DISABLED</small></div></aside>{menu&&<button className="scrim" onClick={()=>setMenu(false)}/>}<main><header><button className="hamb" onClick={()=>setMenu(!menu)}><Menu/></button><span>Workspace　/　<b>{tab}</b></span><div className="header-user"><i>● {feedStatus==='Connected'?'Market data live':feedStatus==='Connecting'?'Connecting market data':'Market data unavailable'}</i><span>{session.user.email}</span><button onClick={signOut} disabled={signingOut} title="Keluar"><LogOut size={15}/></button></div></header><section className="wrap"><div className="intro"><div><small>PERSONAL TRADING COMMAND CENTER</small><h1>{tab==='Overview'?'Good trading starts with a clear view.':tab}</h1><p>Monitor markets, review AI insights, and keep every trade accountable.</p></div><span className="chip">PRIVATE WORKSPACE</span></div><div className="stats">{[['Account balance','—','Connect MT5 account'],["Today's P&L",'—','Waiting for account data'],['Open positions','0','No account connected'],['Win rate','—','Journal calculates this']].map(x=><article key={x[0]}><small>{x[0]}</small><strong>{x[1]}</strong><p>{x[2]}</p></article>)}</div><div className="columns"><article className="panel chart"><div className="panelhead"><div><small>MARKET OVERVIEW</small><h2>{pair}　<span className="tag">FX / CFD</span></h2></div><span className="muted">{feedStatus==='Connected'?'LIVE DATA':feedStatus==='Connecting'?'CONNECTING…':'FEED ERROR'}</span></div><div className="tools"><select value={pair} onChange={e=>setPair(e.target.value)}>{pairs.map(p=><option key={p}>{p}</option>)}</select><div>{['1m','5m','15m','1h','4h','1D'].map(t=><button key={t} className={tf===t?'chosen':''} onClick={()=>setTf(t)}>{t}</button>)}</div></div><LiveChart pair={pair} tf={tf} onStatus={setFeedStatus}/><footer>Pair: {pair}<span>Timeframe: {tf}</span><span>Source: {feedStatus==='Connected'?'Twelve Data':feedStatus==='Connecting'?'Connecting':'Unavailable'}</span></footer></article><article className="panel"><small>YOUR MARKETS</small><h2>Watchlist</h2>{pairs.map((p,i)=><button key={p} className="pair" onClick={()=>setPair(p)}><b>{p}</b><span>—</span></button>)}<p className="muted">Prices will appear after a verified market feed is connected.</p></article></div><div className="columns lower"><article className="panel"><small>YOUR AI CO-PILOT</small><h2><Bot size={18}/> Market analyst</h2><p>Ask AI to review market structure, compare pairs, explain setups, or evaluate your journal.</p><div className="disabled">AI provider not connected</div></article><article className="panel"><small>BROKER CONNECTION</small><h2>Valetax · MetaTrader 5</h2><div className="modes"><div><LockKeyhole/>Investor<small>Read-only access</small></div><div><Activity/>Trader<small>Execution access</small></div></div><button className="connect" onClick={()=>setTab('Connections')}>Set up secure connection →</button><p className="muted">Do not enter broker passwords until encrypted credential storage and the MT5 bridge are ready.</p></article></div><div className="end"><span>AI Trading Terminal · Private build 0.2</span><span><ShieldAlert size={13}/> Execution locked by default</span></div></section></main></div>;
}
createRoot(document.getElementById('root')).render(<App/>);
