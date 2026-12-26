import React from 'react';
import { Clock, Eye, EyeOff, Pause, Play, RotateCcw } from 'lucide-react';
import type { LabMode, LabPreset } from '../../labs/types';

interface LabWorkspaceToolbarProps {
  mode: LabMode;
  onChangeMode: (mode: LabMode) => void;
  presets: LabPreset[];
  onApplyPreset: (presetId: string) => void;
  overlayLabel?: string;
  showVectors: boolean;
  onToggleVectors: () => void;
  isPaused?: boolean;
  onTogglePause?: () => void;
  timeScale?: number;
  onChangeTimeScale?: (scale: number) => void;
  onReset: () => void;
}

const TIME_SCALES = [0.25, 0.5, 1];
const focusStyle = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2';

export const LabWorkspaceToolbar: React.FC<LabWorkspaceToolbarProps> = ({
  overlayLabel = "Обозначения", mode, onChangeMode, presets, onApplyPreset, showVectors, onToggleVectors,
  isPaused, onTogglePause, timeScale, onChangeTimeScale, onReset,
}) => (
  <section aria-label="Управление опытом" className="min-w-0 border-b border-indigo-100 bg-white px-3 py-3 sm:px-5">
    <div className="flex min-w-0 flex-col gap-3 xl:flex-row xl:flex-wrap xl:items-center xl:justify-between">
      <div role="group" aria-label="Режим опыта" className="grid w-full grid-cols-2 rounded-xl border border-indigo-100 bg-indigo-50/70 p-1 sm:inline-grid sm:w-auto sm:shrink-0">
        {(['free', 'labwork'] as const).map((option) => {
          const active = mode === option;
          return <button key={option} type="button" aria-pressed={active} onClick={() => onChangeMode(option)}
            className={`min-h-9 rounded-lg px-2.5 sm:whitespace-nowrap py-2 text-xs font-bold leading-tight transition sm:px-4 ${focusStyle} ${active ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-700 hover:bg-white hover:text-indigo-800'}`}>
            {option === 'free' ? 'Свободный опыт' : 'Лабораторная работа'}
          </button>;
        })}
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {timeScale !== undefined && onChangeTimeScale && <div role="group" aria-label="Скорость опыта" className="inline-flex min-h-9 items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2">
          <Clock aria-hidden="true" className="h-3.5 w-3.5 text-indigo-600" />
          {TIME_SCALES.map((s) => <button key={s} type="button" aria-pressed={timeScale === s} onClick={() => onChangeTimeScale(s)} className={`rounded-md px-2 py-1 text-xs font-bold transition ${focusStyle} ${timeScale === s ? 'bg-indigo-600 text-white' : 'text-slate-700 hover:bg-indigo-50 hover:text-indigo-800'}`}>{s}×</button>)}
        </div>}
        <button type="button" aria-pressed={showVectors} onClick={onToggleVectors} className={`inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${focusStyle} ${showVectors ? 'border-indigo-300 bg-indigo-50 text-indigo-800' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}>
          {showVectors ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}{overlayLabel}
        </button>
        {onTogglePause && <button type="button" aria-pressed={isPaused} onClick={onTogglePause} className={`inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50 ${focusStyle}`}>
          {isPaused ? <Play className="h-3.5 w-3.5 text-indigo-600" /> : <Pause className="h-3.5 w-3.5 text-indigo-600" />}{isPaused ? 'Продолжить' : 'Пауза'}
        </button>}
        <button type="button" onClick={onReset} className={`inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-800 ${focusStyle}`}>
          <RotateCcw className="h-3.5 w-3.5" />Сбросить
        </button>
      </div>
    </div>
    {presets.length > 0 && <div className="mt-3 flex min-w-0 flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5">
      <span className="mr-1 text-xs font-bold text-slate-600">Примеры:</span>
      {presets.map((p) => <button key={p.id} type="button" title={p.description} onClick={() => onApplyPreset(p.id)} className={`min-h-8 max-w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-left text-xs font-semibold text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-800 ${focusStyle}`}>{p.label}</button>)}
    </div>}
  </section>
);
