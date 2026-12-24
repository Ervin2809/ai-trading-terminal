// Standard contract sizes per 1.00 lot. Brokers can differ.
export const CONTRACT={EURUSD:100000,GBPUSD:100000,USDJPY:100000,XAUUSD:100,BTCUSD:1};
export const EMPTY_PLAN={entry:'',sl:'',tp:'',tp2:'',lot:'0.01',commission:'0',equity:''};

export function levelKind(label){
  const text=String(label||'').toUpperCase();
  if(/\bTP\s*2\b/.test(text))return 'tp2';
  if(/\bTP\s*1?\b|TAKE PROFIT/.test(text))return 'tp';
  if(/\bSL\b|STOP LOSS/.test(text))return 'sl';
  if(/\bENTRY\b/.test(text))return 'entry';
  return null;
}

const positive=v=>{const n=Number(v);return Number.isFinite(n)&&n>0?n:null;};

export function computeRisk(symbol,plan){
  const entry=positive(plan.entry),sl=positive(plan.sl),tp=positive(plan.tp),tp2=positive(plan.tp2);
  const lot=positive(plan.lot),equity=positive(plan.equity);
  const contract=CONTRACT[symbol];
  if(!entry||!sl||!tp||!lot||!contract)return null;
  const side=sl<entry&&tp>entry?'BUY':sl>entry&&tp<entry?'SELL':null;
  if(!side)return {error:'BUY: SL di bawah entry dan TP di atasnya. SELL: kebalikannya.'};
  const dir=side==='BUY'?1:-1;
  const fees=(positive(plan.commission)||0)*lot;
  // USDJPY profit is in JPY, so it is converted at the exit price.
  const usd=exit=>(exit-entry)*dir*lot*contract/(symbol==='USDJPY'?exit:1);
  const leg=exit=>({price:exit,move:Math.abs(exit-entry)/entry*100,gross:usd(exit),net:usd(exit)-fees,ofEquity:equity?(usd(exit)-fees)/equity*100:null});
  const result={side,entry,fees,tp:leg(tp),sl:leg(sl),tp2:tp2&&(tp2-entry)*dir>0?leg(tp2):null,wipeout:null};
  result.ratio=Math.abs(result.tp.gross/result.sl.gross);
  if(equity){
    const units=lot*contract;
    // Price where the loss equals the whole equity (before any broker stop out).
    const price=symbol==='USDJPY'
      ?(side==='BUY'?entry*units/(units+equity):(units>equity?entry*units/(units-equity):null))
      :entry-dir*equity/units;
    if(price&&price>0)result.wipeout=price;
  }
  return result;
}

export const formatPrice=(symbol,value)=>value.toFixed(symbol==='EURUSD'||symbol==='GBPUSD'?5:symbol==='USDJPY'?3:2);

// Draws the green / red position zones behind the candles.
export function createZonePrimitive(){
  let series=null,requestUpdate=()=>{},zones=null;
  const renderer={draw(target){
    target.useMediaCoordinateSpace(({context,mediaSize})=>{
      if(!series||!zones)return;
      const band=(from,to,color)=>{
        const a=series.priceToCoordinate(from),b=series.priceToCoordinate(to);
        if(a===null||b===null)return;
        context.fillStyle=color;
        context.fillRect(0,Math.min(a,b),mediaSize.width,Math.abs(b-a));
      };
      band(zones.entry,zones.tp2?zones.tp2.price:zones.tp.price,'rgba(37,201,137,0.10)');
      band(zones.entry,zones.tp.price,'rgba(37,201,137,0.08)');
      band(zones.entry,zones.sl.price,'rgba(239,83,104,0.20)');
      if(zones.wipeout&&Math.abs(zones.wipeout-zones.entry)>Math.abs(zones.sl.price-zones.entry))band(zones.sl.price,zones.wipeout,'rgba(239,83,104,0.09)');
    });
  }};
  const view={zOrder:()=>'bottom',renderer:()=>renderer};
  return {
    attached(param){series=param.series;requestUpdate=param.requestUpdate;requestUpdate();},
    detached(){series=null;},
    paneViews:()=>[view],
    // Keeps entry, SL and TP inside the visible price range.
    autoscaleInfo(){
      if(!zones)return null;
      const prices=[zones.entry,zones.sl.price,zones.tp.price,...(zones.tp2?[zones.tp2.price]:[])];
      return {priceRange:{minValue:Math.min(...prices),maxValue:Math.max(...prices)}};
    },
    setZones(next){zones=next;requestUpdate();}
  };
}
