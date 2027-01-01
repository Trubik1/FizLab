import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FileText, Printer, X } from 'lucide-react';
import { snapshotLabReport, reportDataKind, suggestedCalculation, suggestedConclusion, type LabReportSnapshot, type ReportMeta } from './labReport';
import { archivedReportTexts, legacyReportDraftKey, loadReportDraft, mergeReportDraft, refreshReportDraft, reportDraftKey, saveReportDraft, type ReportDraft } from './reportDraft';
import { RealComparison } from './RealComparison';
import './LabReport.css';

const MODE_LABELS={labwork:'Лабораторная работа',free:'Свободный опыт',mini:'Мини-опыт'} as const;
const ANSWER_LABELS={accepted:'Ответ принят системой',unchecked:'Не проверен',incorrect:'Ответ не принят системой'} as const;

/** A local, editable report preview. Native printing is deliberately used so
 * students can choose either an actual printer or the browser's Save as PDF. */
function ReportDialog({snapshot,onClose}:{snapshot:LabReportSnapshot;onClose:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null);
  const toolbar=useRef<HTMLDivElement>(null);
  const titleId=useId();
  const nameId=useId();
  const calcId=useId();
  const conclusionId=useId();
  const [draft,setDraft]=useState(()=>{
    try{return loadReportDraft(snapshot,window.localStorage);}
    catch{return {name:'',calculation:suggestedCalculation(snapshot),conclusion:suggestedConclusion(snapshot)};}
  });
  const {name,calculation,conclusion}=draft;
  const isSuggestedCalc=Boolean(calculation&&calculation===suggestedCalculation(snapshot));
  const isSuggestedConclusion=Boolean(conclusion&&conclusion===suggestedConclusion(snapshot));
  const calculated=reportDataKind(snapshot.meta.id,snapshot.mode)==='calculated';
  const [saved,setSaved]=useState<boolean|null>(null);
  const [comparisonSaved,setComparisonSaved]=useState(true);
  const comparisonRef=useRef<HTMLDivElement>(null);
  const archiveRef=useRef<HTMLDetailsElement>(null);
  const [archived]=useState(()=>{
    try{return archivedReportTexts(snapshot,window.localStorage);}catch{return [];}
  });
  const [archiveIndex,setArchiveIndex]=useState(0);
  const previous=archived[archiveIndex];
  const draftKey=reportDraftKey(snapshot);
  const pendingEdits=useRef<Partial<ReportDraft>>({});
  const editDraft=(changes:Partial<ReportDraft>)=>{
    const edits={...pendingEdits.current,...changes};
    try{
      const result=mergeReportDraft(snapshot,draft,edits,window.localStorage);
      setDraft(result.draft);setSaved(result.saved);
      pendingEdits.current=result.saved?{}:edits;
    } catch {setDraft({...draft,...edits});setSaved(false);pendingEdits.current=edits;}
  };
  const clearDraft=()=>{
    const next={name:'',calculation:suggestedCalculation(snapshot),conclusion:suggestedConclusion(snapshot)};
    setDraft(next);
    try{const ok=saveReportDraft(snapshot,next,window.localStorage);setSaved(ok);pendingEdits.current=ok?{}:next;}
    catch{setSaved(false);pendingEdits.current=next;}
  };
  useLayoutEffect(()=>{
    const el=dialog.current;if(!el)return;
    if(!el.open)el.showModal();
    const bar=toolbar.current;
    if(!bar)return;
    const update=()=>el.style.setProperty('--report-toolbar-height',`${bar.offsetHeight}px`);
    update();
    const observer=new ResizeObserver(update);observer.observe(bar);
    return ()=>observer.disconnect();
  },[]);
  // A second tab may have saved new text for these exact observations.
  // Keep unsaved local fields, but don't print an out-of-date saved field.
  useEffect(()=>{
    const sync=(e:StorageEvent)=>{
      if(e.key!==null&&e.key!==draftKey&&e.key!==legacyReportDraftKey(snapshot))return;
      try{
        const storage=window.localStorage;
        setDraft(current=>refreshReportDraft(snapshot,current,pendingEdits.current,storage));
        if(!Object.keys(pendingEdits.current).length)setSaved(null);
      }catch{/* leave the local text intact */}
    };
    window.addEventListener('storage',sync);
    return ()=>window.removeEventListener('storage',sync);
  },[snapshot,draftKey]);
  const canClose=()=>(saved!==false&&comparisonSaved)||window.confirm('Не все правки отчёта сохранены. Закрыть его и потерять несохранённые данные?');
  const close=()=>{if(canClose())dialog.current?.close();};
  return createPortal(<dialog className="fizlab-report-dialog" ref={dialog} aria-labelledby={titleId} onClose={onClose} onCancel={e=>{if(!canClose())e.preventDefault();}} onClick={e=>{if(e.target===e.currentTarget)close();}}>
    <div ref={toolbar} className="fizlab-report-actions">
      <div><p>ФизЛаб</p><h2 id={titleId}>Отчёт по опыту</h2></div>
      <button type="button" className="fizlab-report-jump" onClick={()=>comparisonRef.current?.scrollIntoView({block:'start'})}>Сравнить</button>
      <button type="button" className="fizlab-report-print" onClick={()=>window.print()}><Printer size={18} aria-hidden="true"/><span>Печать / PDF</span></button>
      <button type="button" className="fizlab-report-close" onClick={close} aria-label="Закрыть отчёт"><X size={21}/></button>
    </div>
    <article className="fizlab-report-paper" aria-label="Предпросмотр отчёта">
      <header className="fizlab-report-paper-heading">
        <p className="fizlab-report-kicker">ФИЗЛАБ · ВИРТУАЛЬНАЯ ЛАБОРАТОРИЯ</p>
        <h1>{snapshot.meta.title}</h1>
        <p className="fizlab-report-meta">{snapshot.meta.grade} · {snapshot.meta.category} · {MODE_LABELS[snapshot.mode]}</p>
        <p className="fizlab-report-source">Источник данных: компьютерная модель ФизЛаб. {calculated?'Это расчётные значения, а не наблюдения секундомером или измерения реального прибора.':'Это не измерения на реальном физическом приборе.'}</p>
        {previous&&<button type="button" className="fizlab-report-restore" onClick={()=>{
          const archive=archiveRef.current;
          if(archive){archive.open=true;archive.scrollIntoView({block:'start'});archive.querySelector('summary')?.focus({preventScroll:true});}
        }}>Посмотреть текст прошлых черновиков ({archived.length})</button>}
        <div className="fizlab-report-student">
          <label htmlFor={nameId}>Ученик (необязательно)
            <input id={nameId} value={name} onChange={e=>editDraft({name:e.target.value})} placeholder="Фамилия и имя" maxLength={100}/>
          </label>
          <p className="fizlab-print-only">Ученик: {name.trim()||'________________________'}</p>
          <p>Снимок: {snapshot.createdAt}</p>
        </div>
      </header>
      <section><h2>1. Цель работы</h2><p>{snapshot.goal}</p></section>
      <section className="fizlab-report-observations"><h2>2. {calculated?'Записанные расчёты':'Записанные виртуальные измерения'}</h2>
        {snapshot.recordedCount>0?<p className="fizlab-report-count">Записей в снимке таблицы и журнала: {snapshot.recordedCount}.</p>:<p className="fizlab-report-empty">{calculated?'Расчётов пока нет.':'Измерений пока нет.'}</p>}
        {snapshot.tables.map((table,i)=><div className="fizlab-report-table-group" key={i}>
          <h3>{table.title}</h3>{table.context&&<p className="fizlab-report-context">Условия: {table.context}</p>}
          <div className="fizlab-report-table-wrap"><table><thead><tr>{table.headers.map((header,col)=><th key={col} scope="col">{header}</th>)}</tr></thead>
            <tbody>{table.rows.map((row,rowIx)=><tr key={rowIx}>{row.map((cell,col)=><td key={col}>{cell}</td>)}</tr>)}</tbody>
          </table></div>
        </div>)}
        {snapshot.readings.length>0&&<dl className="fizlab-report-readings">{snapshot.readings.map((reading,i)=><div key={i}><dt>{reading.label}</dt><dd>{reading.value}</dd></div>)}</dl>}
      </section>
      <div ref={comparisonRef} className="fizlab-comparison-anchor"><RealComparison snapshot={snapshot} onSaveStatus={setComparisonSaved}/></div>
      <section className="fizlab-report-calc"><h2>3. Расчёты и результат</h2>
        {snapshot.formula&&<p className="fizlab-report-formula">{snapshot.formula}</p>}
        {snapshot.answers.length>0?<dl className="fizlab-report-readings">{snapshot.answers.map((answer,i)=><div key={i}><dt>{answer.label}</dt><dd>{answer.value}<small className={answer.verification==='accepted'?'fizlab-report-accepted':''}>{ANSWER_LABELS[answer.verification]}</small></dd></div>)}</dl>:<p className="fizlab-report-empty">Итоговый ответ не введён.</p>}
        <label htmlFor={calcId}>Ход расчёта (можно дополнить)<textarea id={calcId} rows={3} value={calculation} onChange={e=>editDraft({calculation:e.target.value})} placeholder={calculated?'Сравните записанные значения и напишите расчёт.':'Подставьте значения из своих замеров и напишите расчёт.'} maxLength={3000}/></label>
        {isSuggestedCalc&&<p className="fizlab-report-context">ФизЛаб предложил пример по записанным отсчётам. Его можно уточнить.</p>}
        <p className="fizlab-print-only fizlab-report-written"><strong>Ход расчёта:</strong><br/>{calculation.trim()||'________________________________________________________________\n________________________________________________________________'}</p>
        {snapshot.missing.length>0&&<ul className="fizlab-report-incomplete">{snapshot.missing.map((message,i)=><li key={i}>{message}</li>)}</ul>}
      </section>
      <section><h2>4. Вывод</h2>
        <label htmlFor={conclusionId} className="fizlab-report-conclusion-label">Ваш вывод<textarea id={conclusionId} rows={4} value={conclusion} onChange={e=>editDraft({conclusion:e.target.value})} maxLength={3000} placeholder={calculated?'Сформулируйте вывод по записанным расчётам.':'Сформулируйте вывод по своим измерениям.'}/></label>
        {isSuggestedConclusion&&<p className="fizlab-report-context">ФизЛаб предложил предварительный вывод по проверенному ответу. Его можно уточнить.</p>}
        <p className="fizlab-print-only fizlab-report-written"><strong>Вывод:</strong><br/>{conclusion.trim()||'________________________________________________________________\n________________________________________________________________'}</p>
      </section>
      <footer className="fizlab-report-footer">Сформировано в ФизЛаб · Виртуальный опыт</footer>
    </article>
    <div className="fizlab-report-note">
      <p role={saved===false?'alert':'status'}>{saved===true?'Черновик сохранён в этом браузере для этих записей.':saved===false?'Браузер не сохраняет черновик. Сохраните PDF до закрытия.':'Правки сохраняются в браузере для этих записей, если доступно локальное хранилище.'} Чтобы получить PDF, выберите «Сохранить как PDF» в окне печати.</p>
      <p>Этот отчёт фиксирует замеры и проверку на момент открытия. После изменения опыта закройте его и откройте снова.</p>
      {saved===false&&<button type="button" className="fizlab-report-clear" onClick={()=>editDraft({})}>Повторить сохранение текста</button>}
      {previous&&<details ref={archiveRef} className="fizlab-report-archive">
        <summary>Текст предыдущих черновиков ({archived.length})</summary>
        <p>Это текст предыдущих попыток или старого формата без идентификатора. Он не переносится автоматически. Сверьте замеры и условия, прежде чем использовать его снова.</p>
        <label>Выбрать черновик
          <select value={archiveIndex} onChange={e=>setArchiveIndex(Number(e.target.value))}>
            {archived.map((entry,i)=><option key={entry.key} value={i}>{i+1}. {entry.savedAt?new Date(entry.savedAt).toLocaleString('ru-RU'):'Без даты'}</option>)}
          </select>
        </label>
        <p>{previous.summary}</p>
        <label>Имя<textarea readOnly rows={1} value={previous.draft.name}/></label>
        <label>Расчёт<textarea readOnly rows={3} value={previous.draft.calculation}/></label>
        <label>Вывод<textarea readOnly rows={3} value={previous.draft.conclusion}/></label>
      </details>}
      <button type="button" className="fizlab-report-clear" onClick={()=>{if(window.confirm('Вернуть первоначальный текст отчёта?'))clearDraft();}}>Сбросить текст отчёта</button>
    </div>
  </dialog>,document.body);
}

export function LabReportButton({meta}:{meta:ReportMeta}){
  const [snapshot,setSnapshot]=useState<LabReportSnapshot|null>(null);
  const open=()=>{
    const root=document.querySelector<HTMLElement>(`[data-lab="${meta.id}"][data-active="true"]`);
    if(root&&root.dataset.lab===meta.id)setSnapshot(snapshotLabReport(root,meta));
  };
  return <>
    <button className="fizlab-report-launch" type="button" aria-label="Открыть отчёт по опыту" title="Отчёт по опыту" aria-haspopup="dialog" onClick={open}>
      <FileText size={17} aria-hidden="true"/><span>Отчёт</span>
    </button>
    {snapshot&&<ReportDialog snapshot={snapshot} onClose={()=>setSnapshot(null)}/>}
  </>;
}
