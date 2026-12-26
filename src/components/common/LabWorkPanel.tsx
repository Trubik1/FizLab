import React, { useId, useState } from 'react';
import { evaluateAnswer, type AnswerEvaluation } from '../../physics/answerValidation';
import { CheckCircle2, ClipboardCheck, HelpCircle, AlertCircle } from 'lucide-react';
import { labAudio } from '../../utils/sound';

interface LabWorkPanelProps {
  goal: string;
  steps: string[];
  targetLabel: string;
  targetUnit: string;
  /** Reference (true) value to compare student's answer against */
  referenceValue: number;
  /** Allowed relative error percentage (e.g. 5 means ±5%) */
  tolerancePercent?: number;
  absoluteTolerance?: number;
  zeroAbsoluteTolerance?: number;
  hintText: string;
}

export const LabWorkPanel: React.FC<LabWorkPanelProps> = ({
  goal,
  steps,
  targetLabel,
  targetUnit,
  referenceValue,
  tolerancePercent = 6,
  absoluteTolerance,
  zeroAbsoluteTolerance,
  hintText,
}) => {
  const [checkedSteps, setCheckedSteps] = useState<Record<number, boolean>>({});
  const [studentInput, setStudentInput] = useState<string>('');
  const [checkedAnswer, setCheckedAnswer] = useState<{ input: string; reference: number; result: AnswerEvaluation } | null>(null);
  const inputId = useId();
  const checkResult = checkedAnswer?.input === studentInput && checkedAnswer.reference === referenceValue
    ? checkedAnswer.result : null;
  const doneCount = steps.filter((_, idx) => checkedSteps[idx]).length;

  const toggleStep = (idx: number): void => {
    labAudio.playClick();
    setCheckedSteps((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const handleCheck = (e: React.FormEvent): void => {
    e.preventDefault();
    const result = evaluateAnswer(studentInput, referenceValue, {
      relativePercent: tolerancePercent,
      absolute: absoluteTolerance,
      zeroAbsolute: zeroAbsoluteTolerance,
    });
    setCheckedAnswer({ input: studentInput, reference: referenceValue, result });
    if (result.status === 'ok') labAudio.playSuccess();
    else labAudio.playClick();
  };

  const message = checkResult?.status === 'invalid'
    ? 'Введите конечное числовое значение. Можно использовать знак минус и десятичную запятую.'
    : checkResult?.status === 'ok'
      ? `Отлично! Результат в пределах допустимой погрешности (${checkResult.allowedAbsolute !== null ? `±${checkResult.allowedAbsolute} ${targetUnit}` : `±${tolerancePercent}%`}).`
      : checkResult?.status === 'close'
        ? 'Близко к истине, но погрешность великовата. Проверьте округление и единицы.'
        : hintText;

  return (
    <div className="rounded-2xl border border-sky-200 bg-white p-4 shadow-sm">
      <div className="mb-2.5 flex items-center gap-2">
        <ClipboardCheck className="h-4 w-4 text-sky-700" />
        <h3 className="text-sm font-bold text-slate-950">Лабораторная работа</h3>
      </div>

      <p className="mb-3 rounded-lg bg-sky-50/80 px-3 py-2 text-xs text-slate-800">
        <span className="font-bold text-sky-950">Цель работы:</span> {goal}
      </p>

      {/* Step-by-step checklist */}
      <div className="mb-4 space-y-1.5">
        <div className="flex items-center justify-between text-[11px] font-bold tracking-wide text-slate-700">
          <span>Порядок выполнения</span><span>{doneCount} из {steps.length}</span>
        </div>
        <progress aria-label="Выполнение работы" value={doneCount} max={steps.length} className="h-1.5 w-full accent-emerald-600" />
        {steps.map((step, idx) => {
          const done = Boolean(checkedSteps[idx]);
          return (
            <button
              key={step}
              type="button"
              onClick={() => toggleStep(idx)}
              aria-pressed={done}
              className={`flex w-full items-start gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs transition ${
                done
                  ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                  : 'border-slate-100 bg-slate-50/70 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span
                className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px] font-bold ${
                  done
                    ? 'border-emerald-600 bg-emerald-600 text-white'
                    : 'border-slate-300 bg-white text-slate-500'
                }`}
              >
                {done ? '✓' : idx + 1}
              </span>
              <span className={done ? 'line-through opacity-80' : ''}>{step}</span>
            </button>
          );
        })}
      </div>

      {/* Answer & Error Verification */}
      <form onSubmit={handleCheck} className="border-t border-slate-100 pt-3">
        <label htmlFor={inputId} className="mb-1.5 block text-xs font-semibold text-slate-800">
          Итоговый ответ: {targetLabel} {targetUnit ? `(${targetUnit})` : ''}
        </label>
        <div className="flex gap-2">
          <input
            id={inputId}
            type="text"
            inputMode="decimal"
            placeholder="Введите результат"
            value={studentInput}
            onChange={(e) => { setStudentInput(e.target.value); setCheckedAnswer(null); }}
            className="font-mono-tech min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-900 focus:border-sky-500 focus:outline-none"
          />
          <button
            type="submit"
            className="rounded-lg bg-sky-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-sky-700"
          >
            Проверить
          </button>
        </div>

        {checkResult && (
          <div
            role="status"
            className={`mt-3 rounded-xl border p-3 text-xs ${
              checkResult.status === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : checkResult.status === 'close'
                  ? 'border-amber-200 bg-amber-50 text-amber-900'
                  : 'border-red-200 bg-red-50 text-red-900'
            }`}
          >
            <div className="flex items-start gap-2">
              {checkResult.status === 'ok' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              ) : checkResult.status === 'close' ? (
                <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              )}
              <div>
                <p className="font-semibold">{message}</p>
                {checkResult.status !== 'invalid' ? (
                  <div className="font-mono-tech mt-1.5 flex flex-wrap gap-3 text-[11px] tabular-nums opacity-90">
                    <span>
                      Δабс = {checkResult.absoluteError.toPrecision(3)} {targetUnit}
                    </span>
                    <span>ε = {checkResult.relativeError === null ? 'не применяется' : `${checkResult.relativeError.toFixed(1)}%`}</span>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        )}
      </form>
    </div>
  );
};
