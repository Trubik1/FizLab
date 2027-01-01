import React, { useContext, useId, useLayoutEffect, useRef, useState } from 'react';
import { Clock, Eye, EyeOff, Pause, Play, RotateCcw, ChevronDown, ClipboardList } from 'lucide-react';
import type { LabMode, LabPreset } from '../../labs/types';
import { WorkspaceModeContext, WorkspaceTaskContext } from './workspaceMode';
import { hasRecordedWork, modeChangeMayDiscard, presetMayDiscard } from './protectMeasurements';

interface LabWorkspaceToolbarProps {
  gradeLabel: string;
  title: string;
  mode: LabMode;
  onChangeMode: (mode: LabMode) => void;
  presets: LabPreset[];
  onApplyPreset: (presetId: string) => void;
  showVectors?: boolean;
  onToggleVectors?: () => void;
  vectorLabel?: string;
  isPaused?: boolean;
  onTogglePause?: () => void;
  timeScale?: number;
  onChangeTimeScale?: (scale: number) => void;
  onReset: () => void;
  /** This stand has dedicated measurement and task controls beside the scene. */
  compactTask?: boolean;
}

const TIME_SCALES = [0.25, 0.5, 1];

export const LabWorkspaceToolbar: React.FC<LabWorkspaceToolbarProps> = ({
  gradeLabel,
  title,
  mode,
  onChangeMode,
  presets,
  onApplyPreset,
  showVectors,
  onToggleVectors,
  vectorLabel = 'Силы и подписи',
  isPaused,
  onTogglePause,
  timeScale,
  onChangeTimeScale,
  onReset,
  compactTask = false,
}) => {
  const reportMode=useContext(WorkspaceModeContext);
  const task=useContext(WorkspaceTaskContext);
  const toolbarRef=useRef<HTMLDivElement>(null);
  const guidanceId=useId();
  const [guidanceOpen,setGuidanceOpen]=useState(false);
  const protect=(action:'reset'|'mode'|'preset')=>{
    const root=toolbarRef.current?.closest<HTMLElement>('.workspace-experience');
    const labId=root?.closest<HTMLElement>('[data-lab]')?.dataset.lab??'';
    if(!root || (action==='mode'&&!modeChangeMayDiscard(labId)) || (action==='preset'&&!presetMayDiscard(labId)) || !hasRecordedWork(root,mode))return true;
    return window.confirm(action==='reset'?'Сбросить опыт? Записанные замеры и ход работы могут быть потеряны.':action==='mode'?'Сменить режим? Записанные замеры или ход работы могут быть потеряны.':'Открыть новый пример? Текущие замеры могут быть потеряны.');
  };
  const changeMode=(next:LabMode)=>{if(next!==mode&&protect('mode')){setGuidanceOpen(false);onChangeMode(next);}};

  useLayoutEffect(()=>{reportMode?.(mode);},[mode,reportMode]);
  const cleanTitle = title.replace(/^\d+\.\s*/, '');
  const subtitleAt = cleanTitle.lastIndexOf(' (');
  const compactTitle = subtitleAt>0 ? cleanTitle.slice(0,subtitleAt) : cleanTitle;
  const inlinePresets = /затмени/i.test(cleanTitle);
  const hasSettings = Boolean(onToggleVectors || (timeScale !== undefined && onChangeTimeScale));
  const hasExtras = hasSettings || (!inlinePresets && presets.length > 0);
  const examples = presets.length > 0 && <div role="group" aria-label="Примеры" className="workspace-examples">
    {presets.map(p => <button key={p.id} type="button" title={p.description} onClick={() => {if(protect('preset'))onApplyPreset(p.id);}}
      className="workspace-preset rounded-lg border border-slate-300 bg-slate-50 text-xs font-semibold text-slate-800 hover:border-sky-600 hover:bg-sky-50 hover:text-sky-900">
      {p.label}
    </button>)}
  </div>;
  return (
    <div ref={toolbarRef} className="workspace-toolbar border-b border-slate-200 bg-white">
      <h2 tabIndex={-1} data-lab-heading>{compactTitle}<span>{compactTitle.length < cleanTitle.length ? cleanTitle.slice(compactTitle.length) : ''}</span></h2>
      <span className="workspace-toolbar-grade">{gradeLabel}</span>
      <div role="group" aria-label="Режим работы" className="workspace-mode-switch">
        <button type="button" onClick={()=>changeMode('free')} aria-pressed={mode==='free'} aria-label="Свободный опыт">
          <span className="workspace-long-label">Свободный опыт</span><span className="workspace-short-label" aria-hidden="true">Опыт</span>
        </button>
        <button type="button" onClick={()=>changeMode('labwork')} aria-pressed={mode==='labwork'} aria-label="Лабораторная работа">
          <span className="workspace-long-label">Лабораторная работа</span><span className="workspace-short-label" aria-hidden="true">Лаб. работа</span>
        </button>
      </div>
      <div className="workspace-action-switch">
        {onTogglePause&&<button type="button" aria-label={isPaused?'Продолжить':'Пауза'} title={isPaused?'Продолжить':'Пауза'} onClick={onTogglePause} className="workspace-action-control">
          {isPaused?<Play size={16} aria-hidden="true"/>:<Pause size={16} aria-hidden="true"/>}<span>{isPaused?'Продолжить':'Пауза'}</span>
        </button>}
        <button type="button" aria-label="Сбросить" title="Сбросить" onClick={()=>{if(protect('reset'))onReset();}} className="workspace-action-control">
          <RotateCcw size={16} aria-hidden="true"/><span>Сбросить</span>
        </button>
      </div>
      {hasExtras&&<details className="workspace-toolbar-extras">
        <summary aria-label="Настройки и примеры" title="Настройки и примеры">Ещё<ChevronDown size={14} aria-hidden="true"/></summary>
        <div className="workspace-extras-content">
          {hasSettings&&<div className="workspace-extra-settings">
          <div className="flex flex-wrap items-center gap-2 pt-2">
          {timeScale !== undefined && onChangeTimeScale && (
            <div role="group" aria-label="Скорость времени" className="flex min-w-0 items-center justify-center gap-0.5 rounded-lg border border-slate-300 bg-slate-50 px-1 py-0.5 sm:gap-1">
              <Clock className="h-3.5 w-3.5 text-slate-700" />
              {TIME_SCALES.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => onChangeTimeScale(s)}
                  aria-pressed={timeScale === s}
                  className={`min-h-9 min-w-8 rounded px-1 py-0.5 text-xs font-bold transition ${
                    timeScale === s
                      ? 'bg-sky-700 text-white'
                      : 'text-slate-700 hover:text-slate-950'
                  }`}
                >
                  {s}×
                </button>
              ))}
            </div>
          )}

          {onToggleVectors && <button
            type="button"
            aria-pressed={Boolean(showVectors)}
            onClick={onToggleVectors}
            className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-xs font-bold transition ${
              showVectors
                ? 'border-sky-600 bg-sky-50 text-sky-800'
                : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
            }`}
          >
            {showVectors ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            {vectorLabel}
          </button>}

          </div>
          </div>}
          {!inlinePresets&&examples}
        </div>
      </details>}
      {inlinePresets&&examples}
      {mode==='labwork'&&!compactTask&&(task?.goal||task?.measurement)&&<div className="workspace-bench-actions" data-workspace-bench-start role="group" aria-label="Задание и запись замера">
        {task.goal&&<button type="button" className="workspace-guidance-toggle" data-workspace-guidance-toggle aria-expanded={guidanceOpen} aria-controls={guidanceId} onClick={()=>setGuidanceOpen(v=>!v)}>
          <ClipboardList size={15} aria-hidden="true"/>Шаги<ChevronDown size={14} aria-hidden="true"/>
        </button>}
        {task.measurement&&<>
          <button type="button" className="workspace-record-action" data-workspace-record-proxy aria-label="Записать замер со стенда" disabled={!task.measurement.enabled} onClick={task.recordMeasurement}>
            <span>{task.measurement.label}</span>
            {task.measurementMessage&&<small aria-hidden="true">{task.measurementMessage==='Замер добавлен в таблицу.'?'✓ Записано':'Проверьте таблицу'}</small>}
          </button>
          <button type="button" className="workspace-task-link" onClick={task.goToMeasurement}>К таблице</button>
        </>}
        {task.goal&&<div id={guidanceId} className="workspace-guidance-content" hidden={!guidanceOpen}>
          <div><p><strong>Цель:</strong> {task.goal}</p>{task.next&&<p><strong>Следующий шаг:</strong> {task.next}</p>}</div>
          <button type="button" className="workspace-task-link" onClick={task.goToTask}>Все шаги</button>
        </div>}
        {task.measurement&&<p className="workspace-measure-notice" role="status">{task.measurementMessage}</p>}
      </div>}
    </div>
  );
};
