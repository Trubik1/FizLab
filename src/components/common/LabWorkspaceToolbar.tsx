import React from 'react';
import { Clock, Eye, EyeOff, Pause, Play, RotateCcw } from 'lucide-react';
import type { LabMode, LabPreset } from '../../labs/types';

interface LabWorkspaceToolbarProps {
  gradeLabel: string;
  title: string;
  mode: LabMode;
  onChangeMode: (mode: LabMode) => void;
  presets: LabPreset[];
  onApplyPreset: (presetId: string) => void;
  showVectors: boolean;
  onToggleVectors: () => void;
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
  isPaused,
  onTogglePause,
  timeScale,
  onChangeTimeScale,
  onReset,
}) => {
  return (
    <div className="border-b border-slate-200 bg-white px-5 py-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="rounded-md bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold text-sky-800">
              {gradeLabel}
            </span>
            <div className="inline-flex rounded-lg border border-slate-300 bg-slate-100 p-0.5">
              <button
                type="button"
                onClick={() => onChangeMode('free')}
                className={`rounded-md px-2.5 py-1 text-xs font-bold transition ${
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
                className={`rounded-md px-2.5 py-1 text-xs font-bold transition ${
                  mode === 'labwork'
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                Лабораторная работа
              </button>
            </div>
          </div>
          <h2 className="mt-1.5 text-base font-extrabold text-slate-950">{title}</h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {timeScale !== undefined && onChangeTimeScale && (
            <div className="flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2 py-1">
              <Clock className="h-3.5 w-3.5 text-slate-700" />
              {TIME_SCALES.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => onChangeTimeScale(s)}
                  className={`rounded px-1.5 py-0.5 text-xs font-bold transition ${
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

          <button
            type="button"
            onClick={onToggleVectors}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
              showVectors
                ? 'border-sky-600 bg-sky-50 text-sky-800'
                : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
            }`}
          >
            {showVectors ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            Силы и подписи
          </button>

          {onTogglePause && (
            <button
              type="button"
              onClick={onTogglePause}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 transition hover:bg-slate-50"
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
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 transition hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Сбросить
          </button>
        </div>
      </div>

      {/* Presets */}
      {presets.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-2.5">
          <span className="text-xs font-bold text-slate-700">Примеры:</span>
          {presets.map((p) => (
            <button
              key={p.id}
              type="button"
              title={p.description}
              onClick={() => onApplyPreset(p.id)}
              className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-800 transition hover:border-sky-600 hover:bg-sky-50 hover:text-sky-900"
            >
              {p.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
