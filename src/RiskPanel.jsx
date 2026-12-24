import React from 'react';
import {formatPrice} from './risk.js';

const usd=v=>v.toFixed(2)+' USD';
const pct=v=>v===null?'—':v.toFixed(2)+' %';

export function RiskTable({symbol,risk}){
  if(!risk||risk.error)return null;
  const rows=[
    ['tp','Movement TP',pct(risk.tp.move)],
    ['tp','PNL TP (modal)',pct(risk.tp.ofEquity)],
    ['tp','TP',usd(risk.tp.gross)],
    ['tp','TP & Fees',usd(risk.tp.net)],
    ...(risk.tp2?[['tp','TP2 & Fees',usd(risk.tp2.net)]]:[]),
    ['','Risk Factor',risk.ratio.toFixed(2)],
    ['sl','Movement SL',pct(risk.sl.move)],
    ['sl','PNL SL (modal)',pct(risk.sl.ofEquity===null?null:Math.abs(risk.sl.ofEquity))],
    ['sl','SL',usd(Math.abs(risk.sl.gross))],
    ['sl','SL & Fees',usd(Math.abs(risk.sl.net))],
    ['sl','Modal habis',risk.wipeout?formatPrice(symbol,risk.wipeout):'—']
  ];
  return <table className="risk-table"><caption>{risk.side} {symbol}</caption><tbody>{rows.map(([kind,name,value])=><tr key={name}><th className={kind}>{name}</th><td>{value}</td></tr>)}</tbody></table>;
}

export function RiskInputs({plan,risk,onChange,onClear}){
  const fields=[['entry','Entry'],['sl','Stop Loss'],['tp','Take Profit'],['tp2','TP2 (opsional)'],['lot','Lot'],['commission','Komisi / lot (USD)'],['equity','Modal (USD)']];
  return <div className="risk-inputs">
    {fields.map(([key,name])=><label key={key}>{name}<input type="number" inputMode="decimal" step="any" min="0" value={plan[key]} onChange={e=>onChange({[key]:e.target.value})}/></label>)}
    <button type="button" onClick={onClear}>Hapus posisi</button>
    {risk?.error&&<p className="risk-error" role="alert">{risk.error}</p>}
    <p>Simulasi saja, tidak membuka order. Ukuran kontrak standar dipakai; cek spesifikasi broker.</p>
  </div>;
}
