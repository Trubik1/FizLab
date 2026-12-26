import React, { useContext, useLayoutEffect } from 'react';
import { Clock, Eye, EyeOff, Pause, Play, RotateCcw, ChevronDown } from 'lucide-react';
import type { LabMode, LabPreset } from '../../labs/types';
import { WorkspaceModeContext } from './workspaceMode';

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
}) => {
  const reportMode=useContext(WorkspaceModeContext);
  useLayoutEffect(()=>{reportMode?.(mode);},[mode,reportMode]);
  const cleanTitle = title.replace(/^\d+\.\s*/, '');
  const subtitleAt = cleanTitle.lastIndexOf(' (');
  const compactTitle = subtitleAt>0 ? cleanTitle.slice(0,subtitleAt) : cleanTitle;
  return (
    <div className="workspace-toolbar border-b border-slate-200 bg-white px-3 py-3 sm:px-5 sm:py-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="w-full min-w-0 flex-1 sm:w-auto">
          <h2 tabIndex={-1} data-lab-heading className="mb-2 text-base font-extrabold text-slate-950">{compactTitle}<span className="max-sm:sr-only">{compactTitle.length < cleanTitle.length ? cleanTitle.slice(compactTitle.length) : ''}</span></h2>
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2.5">
            <span className="workspace-toolbar-grade rounded-md bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold text-sky-800">
              {gradeLabel}
            </span>
            <div role="group" aria-label="Режим работы" className="grid w-full min-w-0 grid-cols-2 rounded-lg border border-slate-300 bg-slate-100 p-0.5 sm:inline-flex sm:w-auto">
              <button
                type="button"
                onClick={() => onChangeMode('free')}
                aria-pressed={mode === 'free'}
                className={`min-h-9 min-w-0 rounded-md px-1.5 py-1 text-xs sm:px-2.5 sm:py-1.5 font-bold transition ${
                  mode === 'free'
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                Свободный опыт
              </button>
              <button
                type="button"
                onClick={() => onChangeMode('labwork')}
                aria-pressed={mode === 'labwork'}
                className={`min-h-9 min-w-0 rounded-md px-1.5 py-1 text-xs sm:px-2.5 sm:py-1.5 font-bold transition ${
                  mode === 'labwork'
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                Лабораторная работа
              </button>
            </div>
          </div>
        </div>

        <div className="flex w-full items-center gap-1.5 sm:w-auto sm:flex-wrap sm:gap-2">
          {onTogglePause && (
            <button
              type="button"
              onClick={onTogglePause}
              className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-bold text-slate-800 transition hover:bg-slate-50"
            >
              {isPaused ? (
                <Play className="h-3.5 w-3.5 text-emerald-700" />
              ) : (
                <Pause className="h-3.5 w-3.5 text-amber-700" />
              )}
              {isPaused ? 'Продолжить' : 'Пауза'}
            </button>
          )}

          <button
            type="button"
            onClick={onReset}
            className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-bold text-slate-800 transition hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Сбросить
          </button>
        </div>
      </div>

      {(onToggleVectors || (timeScale !== undefined && onChangeTimeScale)) && (
        <details className="workspace-display-settings" open={mode==='labwork' ? true : undefined}>
          <summary aria-label="Настройки показа"><span className="workspace-display-full">Настройки показа</span><span className="workspace-display-short" aria-hidden="true">Показ</span><ChevronDown size={15} aria-hidden="true"/></summary>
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
        </details>
      )}

      {/* Presets */}
      {presets.length > 0 && (
        <div role="group" aria-label="Примеры" className="mt-2 flex max-w-full items-center gap-2 overflow-x-auto border-t border-slate-200 pb-1 pt-2.5 sm:flex-wrap">
          <span className="shrink-0 text-xs font-bold text-slate-700">Примеры:</span>
          {presets.map((p) => (
            <button
              key={p.id}
              type="button"
              title={p.description}
              onClick={() => onApplyPreset(p.id)}
              className="inline-flex min-h-9 shrink-0 max-w-full items-center rounded-lg border border-slate-300 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-800 transition hover:border-sky-600 hover:bg-sky-50 hover:text-sky-900"
            >
              {p.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
