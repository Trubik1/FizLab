import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Download, GitCompareArrows } from 'lucide-react';
import type { LabReportSnapshot } from './labReport';
import { comparisonCsv,comparisonDifference,comparisonSeries,comparisonSummary,readRealValue,readLegacyRealValue,saveRealValue,comparisonAxis,formatComparisonNumber,relativeNotAvailable,emptyRealProtocol,hasRealProtocol,readRealProtocol,mergeRealProtocol,realProtocolStorageKey,realValueStorageKey,protocolLimits,type RealProtocol,type ComparisonPoint,type ComparisonSeries } from './realComparison';
import './RealComparison.css';

const fmt=formatComparisonNumber;
const pct=(n:number)=>n>=100_000?formatComparisonNumber(n,4):n>0&&n<.01?'< 0,01':n.toLocaleString('ru-RU',{useGrouping:false,maximumFractionDigits:2});
const tick=(n:number)=>formatComparisonNumber(n,3);
function ComparisonChart({series,values}:{series:ComparisonSeries;values:Record<string,string>}){
  const all=series.points.flatMap(point=>{const pair=comparisonDifference(point.reference,values[point.key]??'');return pair?[{row:point.row,model:point.reference,real:pair.real}]:[]});
  if(!all.length)return null;
  // Plot only complete pairs, with their original row numbers, on a shared axis.
  const marks=all.length>80?all.slice(0,80):all;
  const axis=comparisonAxis(marks.flatMap(p=>[p.model,p.real]));
  const x=(i:number)=>marks.length===1?238:72+i*332/(marks.length-1);
  const y=(n:number)=>162-axis.position(n)*125;
  const tickEvery=Math.max(1,Math.ceil(marks.length/7));
  return <figure className="real-comparison-chart">
    <figcaption>Сравнение пар измерений</figcaption>
    <svg viewBox="0 0 432 202" role="img" aria-label="График реальных и виртуальных измерений по строкам таблицы">
      {axis.ticks.map((value,i)=>{const py=y(value);return <g key={i}><line x1="65" y1={py} x2="412" y2={py} stroke="#dce4ec"/><text x="60" y={py+4} textAnchor="end" fontSize="11" fill="#50657b">{tick(value)}</text></g>})}
      <line x1="65" y1="162" x2="412" y2="162" stroke="#71859a"/>
      {marks.map((p,i)=><g key={p.row}><line x1={x(i)} y1={y(p.model)} x2={x(i)} y2={y(p.real)} stroke="#9eafbf" strokeWidth="1.5"/><circle cx={x(i)} cy={y(p.model)} r="5.3" fill="white" stroke="#246b8d" strokeWidth="2"/><rect x={x(i)-3} y={y(p.real)-3} width="6" height="6" rx="1" fill="#a14d24"/>{(i%tickEvery===0||i===marks.length-1)&&<text x={x(i)} y="181" textAnchor="middle" fill="#50657b" fontSize="11">{p.row}</text>}</g>)}
      <text x="238" y="198" textAnchor="middle" fill="#50657b" fontSize="11">Строка замера</text>
    </svg>
    <div className="real-comparison-legend"><span>○ Виртуальная модель</span><span>■ Реальный (введён вручную)</span></div>
    {marks.length!==all.length&&<p>На графике первые 80 пар; расчёт учитывает все пары.</p>}
  </figure>;
}

export function RealComparison({snapshot,onSaveStatus}:{snapshot:LabReportSnapshot;onSaveStatus:(saved:boolean)=>void}){
  const series=useMemo(()=>comparisonSeries(snapshot),[snapshot]);
  const [values,setValues]=useState<Record<string,string>>(()=>Object.fromEntries(series.flatMap(s=>s.points.map(p=>{try{return [p.key,readRealValue(p,window.localStorage)]}catch{return [p.key,'']}}))));
  const [legacy,setLegacy]=useState<Record<string,string>>(()=>Object.fromEntries(series.flatMap(s=>s.points.map(p=>{try{return [p.key,readLegacyRealValue(p,window.localStorage)]}catch{return [p.key,'']}}))));
  const [selected,setSelected]=useState(()=>series.find(s=>s.points.some(p=>values[p.key]?.trim()||legacy[p.key]?.trim()))?.id??series.find(s=>s.preferred)?.id??series[0]?.id??'');
  const [protocols,setProtocols]=useState<Record<string,RealProtocol>>(()=>Object.fromEntries(series.map(s=>{
    try{return [s.id,readRealProtocol(s,window.localStorage)]}catch{return [s.id,emptyRealProtocol()]}
  })));
  const pendingValues=useRef(new Map<string,string>());
  const pendingProtocols=useRef(new Map<string,Partial<RealProtocol>>());
  const [failedCount,setFailedCount]=useState(0);
  const points=useMemo(()=>series.flatMap(s=>s.points),[series]);
  const selectId=useId();
  const active=series.find(s=>s.id===selected);
  const pairs=active?.points.map(p=>comparisonDifference(p.reference,values[p.key]??''))??[];
  const summary=comparisonSummary(pairs);
  const protocol=active?(protocols[active.id]??emptyRealProtocol()):emptyRealProtocol();
  const publishSaveStatus=()=>{
    const failed=pendingValues.current.size+pendingProtocols.current.size;
    setFailedCount(failed);onSaveStatus(failed===0);
  };
  // The virtual snapshot is intentionally frozen. Manually entered real
  // readings/notes are live shared fields for those exact frozen observations.
  // Refresh only matching keys; a blocked read cannot erase local pending input.
  useEffect(()=>{
    const keys=new Set([...points.flatMap(p=>[p.key,p.legacyKey,...(p.formerKeys??[])].filter((key):key is string=>Boolean(key)).map(key=>realValueStorageKey({...p,key}))),...series.map(realProtocolStorageKey)]);
    const refresh=()=>{
      try{
        const local=window.localStorage;
        setValues(old=>Object.fromEntries(points.map(p=>[p.key,pendingValues.current.get(p.key)??readRealValue(p,local,old[p.key])])));
        setLegacy(old=>Object.fromEntries(points.map(p=>[p.key,pendingValues.current.has(p.key)?'':readLegacyRealValue(p,local,old[p.key])])));
        setProtocols(old=>Object.fromEntries(series.map(s=>[s.id,{...readRealProtocol(s,local,old[s.id]),...pendingProtocols.current.get(s.id)}])));
      }catch{/* access denied: keep local snapshots */}
    };
    const storage=(event:StorageEvent)=>{if(event.key===null||keys.has(event.key))refresh();};
    window.addEventListener('storage',storage);
    window.addEventListener('pageshow',refresh);
    refresh();
    return()=>{window.removeEventListener('storage',storage);window.removeEventListener('pageshow',refresh);};
  },[series,points]);
  const edit=(point:ComparisonPoint,value:string)=>{
    setValues(prev=>({...prev,[point.key]:value}));
    setLegacy(prev=>({...prev,[point.key]:''}));
    pendingValues.current.set(point.key,value);
    try{if(saveRealValue(point,value,window.localStorage))pendingValues.current.delete(point.key);}catch{/* local storage may be blocked */}
    publishSaveStatus();
  };
  const saveProtocolEdits=(s:ComparisonSeries,base:RealProtocol,changes:Partial<RealProtocol>)=>{
    const edits={...pendingProtocols.current.get(s.id),...changes};
    pendingProtocols.current.set(s.id,edits);
    let next={...base,...edits};
    try{
      const result=mergeRealProtocol(s,base,edits,window.localStorage);
      next=result.notes;
      if(result.saved)pendingProtocols.current.delete(s.id);
    }catch{/* local notes and pending fields remain */}
    setProtocols(old=>({...old,[s.id]:next}));
  };
  const editProtocol=(field:keyof RealProtocol,value:string)=>{
    if(!active)return;
    saveProtocolEdits(active,protocol,{[field]:value});
    publishSaveStatus();
  };
  const retry=()=>{
    for(const point of points){
      const value=pendingValues.current.get(point.key);
      if(value===undefined)continue;
      try{if(saveRealValue(point,value,window.localStorage))pendingValues.current.delete(point.key);}catch{/* retry later */}
    }
    for(const s of series)if(pendingProtocols.current.has(s.id))saveProtocolEdits(s,protocols[s.id]??emptyRealProtocol(),{});
    publishSaveStatus();
  };
  const exportCsv=()=>{
    if(!active)return;
    let latest=values,notes=protocol;
    try{
      const local=window.localStorage;
      latest={...values,...Object.fromEntries(active.points.map(p=>[p.key,pendingValues.current.get(p.key)??readRealValue(p,local,values[p.key])]))};
      notes={...readRealProtocol(active,local,protocol),...pendingProtocols.current.get(active.id)};
    }catch{/* export unsaved local edits if storage is unavailable */}
    const csv=comparisonCsv(active,latest,notes);if(!csv)return;
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
    const a=document.createElement('a');a.href=url;a.download='FizLab-'+snapshot.meta.id+'-comparison.csv';document.body.appendChild(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  const hasPairs=(s:ComparisonSeries)=>s.points.some(p=>comparisonDifference(p.reference,values[p.key]??'')!==null);
  const printable=series.filter(s=>hasPairs(s)||(protocols[s.id]&&hasRealProtocol(protocols[s.id])));
  // The report includes every series with entered evidence or setup notes.
  // Notes on their own are not measurements and cannot generate comparison CSV.
  return <section className="real-comparison" data-has-pairs={printable.length>0}>
    <h2><GitCompareArrows size={18} aria-hidden="true"/> Сравнение с реальным опытом <small>необязательно</small></h2>
    <p>Повторите измерение на школьном приборе при тех же условиях и в тех же единицах. Запишите свой результат рядом с виртуальным. В каждой строке показаны остальные данные виртуального замера для ориентира. Не подставляйте вымышленные значения.</p>
    {!active?<p className="real-comparison-empty">Нет числовых записанных результатов для сравнения. Сначала снимите замеры на стенде и заново откройте отчёт.</p>:<>
      <div className="real-comparison-screen">
        <label htmlFor={selectId}>Что сравниваем?</label>
        <select id={selectId} value={selected} onChange={e=>setSelected(e.target.value)}>{series.map(s=><option key={s.id} value={s.id}>{s.label}{s.points.some(p=>values[p.key]?.trim())?' · есть ввод':s.points.some(p=>legacy[p.key]?.trim())?' · старый ввод':''}</option>)}</select>
        {active.context&&<p className="real-comparison-context">Условия серии: {active.context}</p>}
        <details key={active.id} className="real-protocol">
          <summary><span>Условия реального опыта</span><small>{hasRealProtocol(protocol)?'Есть записи':'Необязательно'}</small></summary>
          <div className="real-protocol-fields">
            <p>Заметки только для выбранной серии. Если прибор или условия изменились, уточните это. Оставьте неизвестное пустым.</p>
            <label>Прибор и фактические условия
              <textarea rows={2} value={protocol.apparatus} maxLength={protocolLimits.apparatus} onChange={e=>editProtocol('apparatus',e.target.value)} placeholder="Какой прибор и как проводили опыт"/>
            </label>
            <div className="real-protocol-instruments">
              <label>Цена деления / шаг прибора<input value={protocol.resolution} maxLength={protocolLimits.resolution} onChange={e=>editProtocol('resolution',e.target.value)} placeholder="Значение с единицей"/></label>
              <label>Неопределённость (если известна)<input value={protocol.uncertainty} maxLength={protocolLimits.uncertainty} onChange={e=>editProtocol('uncertainty',e.target.value)} placeholder="Значение с единицей или %"/></label>
            </div>
            <p>Цена деления сама по себе не является неопределённостью. Эти заметки не меняют расчёт расхождения.</p>
          </div>
        </details>
        <div className="real-comparison-rows">
          {active.points.map((point,i)=>{const pair=pairs[i],raw=values[point.key]??'';return <div className="real-comparison-row" key={point.key}>
            <div className="real-comparison-condition"><strong>Замер {point.row}</strong><p>{point.condition}</p></div>
            <div className="real-comparison-fields">
              <div><span>В модели</span><b>{fmt(point.reference)}</b></div>
              <label>На приборе<input aria-label={'Реальный результат, замер '+point.row} maxLength={48} inputMode="decimal" placeholder="Введите число" value={raw} onChange={e=>edit(point,e.target.value)} aria-invalid={Boolean(raw.trim()&&!pair)}/></label>
              <div><span>Разница</span><b>{pair?fmt(pair.absolute):'—'}</b><small>{pair?(pair.relative===null?relativeNotAvailable(point.reference):pct(pair.relative)+'%'):''}</small></div>
            </div>
            {legacy[point.key]?.trim()&&!raw.trim()&&<p className="real-comparison-foot">Старый ввод: <b>{legacy[point.key]}</b>. Принадлежность к этому замеру не подтверждена; введите заново только если запись соответствует.</p>}
            {raw.trim()&&!pair&&<p className="real-comparison-invalid">Введите число (например, 1,25).</p>}
          </div>})}
        </div>
        {!!summary.count&&<div className="real-comparison-result" aria-live="polite">
          <div><span>Сопоставлено</span><strong>{summary.count} / {active.points.length}</strong></div>
          <div><span>Средняя абсолютная разница</span><strong>{fmt(summary.meanAbsolute!)}</strong></div>
          <div><span>Среднее относительное расхождение</span><strong>{summary.meanRelative===null?'—':pct(summary.meanRelative)+'%'}</strong></div>
        </div>}
        <ComparisonChart series={active} values={values}/>
        <p className="real-comparison-foot">Разница = |реальное − модель|. Процент рассчитывается относительно модуля виртуального значения; при нуле не определяется, слишком большой процент вне числового диапазона. Это расхождение с моделью, а не установленная погрешность прибора.{summary.relativeCount<summary.count?' Средний процент учитывает только определённые значения.':''} Реальные замеры введены вами, ФизЛаб их не проверяет.</p>
        {failedCount>0&&<><p role="alert" className="real-comparison-invalid">Браузер не сохраняет некоторые реальные замеры или заметки. Сохраните CSV или PDF перед закрытием.</p><button className="real-comparison-download" type="button" onClick={retry}>Повторить сохранение замеров и заметок</button></>}
        <button className="real-comparison-download" type="button" disabled={!summary.count} onClick={exportCsv}><Download size={16}/> Скачать сравнение CSV</button>
      </div>
      <div className="fizlab-print-only">
        {printable.map(s=><div key={s.id} className="real-comparison-print-series"><h3>{s.label}</h3>{s.context&&<p>Условия модели: {s.context}</p>}{protocols[s.id]&&hasRealProtocol(protocols[s.id])&&<div className="real-protocol-print">
          <h4>Условия реального опыта (введены пользователем)</h4>
          {protocols[s.id].apparatus.trim()&&<p>Прибор и условия: {protocols[s.id].apparatus.trim()}</p>}
          {protocols[s.id].resolution.trim()&&<p>Цена деления / шаг прибора: {protocols[s.id].resolution.trim()}</p>}
          {protocols[s.id].uncertainty.trim()&&<p>Неопределённость: {protocols[s.id].uncertainty.trim()}</p>}
        </div>}{hasPairs(s)?<><table><thead><tr><th>Строка и условия</th><th>Модель</th><th>Реальное</th><th>Разница</th><th>Отн. %</th></tr></thead><tbody>{s.points.map(p=>{const pair=comparisonDifference(p.reference,values[p.key]??'');return pair?<tr key={p.key}><td>{p.row}. {p.condition}</td><td>{fmt(p.reference)}</td><td>{fmt(pair.real)}</td><td>{fmt(pair.absolute)}</td><td>{pair.relative===null?'—':pct(pair.relative)}</td></tr>:null})}</tbody></table><ComparisonChart series={s} values={values}/></>:<p>Нет внесённых пар измерений.</p>}</div>)}
        <p>Реальные значения введены пользователем и не проверены. Относительное расхождение рассчитано от модели; при нуле или за пределами числового диапазона не приводится. Расхождение не является установленной погрешностью прибора.</p>
      </div>
    </>}
  </section>;
}
