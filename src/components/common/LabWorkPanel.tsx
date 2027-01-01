import React, { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { evaluateAnswer } from '../../physics/answerValidation';
import { CheckCircle2, ClipboardCheck, HelpCircle, AlertCircle } from 'lucide-react';
import { labAudio } from '../../utils/sound';
import { useSavedLabState } from '../../utils/useSavedLabState';
import { hasStandaloneEvidence, readWorkEvidence, sameWorkEvidence, workEvidenceChanged } from './workEvidence';
import type { DraftSchema } from '../../utils/savedLabStorage';

interface LabWorkPanelProps {
  goal: string;
  steps: string[];
  /** Optional live progress derived from the experiment, instead of manual ticks. */
  automaticSteps?: readonly boolean[];
  /** Keep the final calculation step incomplete until a checked answer is correct. */
  automaticAnswerStep?: boolean;
  targetLabel: string;
  targetUnit: string;
  /** Reference (true) value to compare student's answer against */
  referenceValue: number;
  /** Allowed relative error percentage (e.g. 5 means ±5%) */
  tolerancePercent?: number;
  absoluteTolerance?: number;
  zeroAbsoluteTolerance?: number;
  hintText: string;
  /** Reason that the measurement is not ready to check yet. */
  disabledReason?: string;
  canCheck?: boolean;
  blockedReason?: string;
}

interface WorkDraft {
  steps: Record<number, boolean>;
  input: string;
  answer: { input: string; reference: number; evidence?: string[] } | null;
}
const createDraft = (): WorkDraft => ({ steps: {}, input: '', answer: null });
const DraftContext = createContext<readonly [WorkDraft, React.Dispatch<React.SetStateAction<WorkDraft>>] | null>(null);

/** State belongs to the visited lab, not to the conditionally mounted work panel. */
const workSchema: DraftSchema = {object:{steps:{dictionary:'boolean'},input:'string',answer:{anyOf:['null',{object:{input:'string',reference:'number',evidence:{array:'string'}},optional:['evidence']}]}}};
export const WorkDraftProvider: React.FC<React.PropsWithChildren<{labId:string}>> = ({ children,labId }) => {
  const draft = useSavedLabState<WorkDraft>(labId,'workDraft',createDraft,workSchema);
  return <DraftContext.Provider value={draft}>{children}</DraftContext.Provider>;
};

export const LabWorkPanel: React.FC<LabWorkPanelProps> = ({
  goal,
  steps,
  automaticSteps,
  automaticAnswerStep = false,
  targetLabel,
  targetUnit,
  referenceValue,
  tolerancePercent = 6,
  absoluteTolerance,
  zeroAbsoluteTolerance,
  hintText, disabledReason, canCheck, blockedReason,
}) => {
  const context = useContext(DraftContext);
  const localDraft = useState(createDraft);
  const [draft, setDraft] = context ?? localDraft;
  const { steps: checkedSteps, input: studentInput, answer: checkedAnswer } = draft;
  const reason = disabledReason || blockedReason || (canCheck === false ? 'Сначала выполните необходимые измерения.' : undefined);
  const inputId = useId();
  const isAutomatic = automaticSteps !== undefined;
  const panelRef=useRef<HTMLDivElement>(null);
  const [evidence,setEvidence]=useState<string[]|null>(null);
  useLayoutEffect(()=>{
    if(!isAutomatic)return;
    const root=panelRef.current?.closest<HTMLElement>('.workspace-experience');
    if(!root)return;
    const scan=()=>{
      const next=readWorkEvidence(root);
      setEvidence(prev=>sameWorkEvidence(next,prev)?prev:next);
    };
    const standalone=hasStandaloneEvidence(root.closest<HTMLElement>('[data-lab]')?.dataset.lab??'');
    const observer=new MutationObserver(records=>{if(workEvidenceChanged(records,standalone))scan();});
    observer.observe(root,{childList:true,subtree:true,characterData:true,characterDataOldValue:standalone,attributes:true,attributeFilter:['data-measurement-id','data-measurement-row','data-report-context','data-report-table']});
    scan();
    return()=>observer.disconnect();
  },[isAutomatic]);
  const matchingAnswer=checkedAnswer?.input === studentInput && checkedAnswer.reference === referenceValue;
  const evidenceMatches=!isAutomatic||sameWorkEvidence(checkedAnswer?.evidence,evidence);
  const checkResult = !reason && matchingAnswer && evidenceMatches
    ? evaluateAnswer(studentInput, referenceValue, { relativePercent: tolerancePercent, absolute: absoluteTolerance, zeroAbsolute: zeroAbsoluteTolerance }) : null;
  const stepDone = (idx: number) => {
    if (!isAutomatic) return Boolean(checkedSteps[idx]);
    if (automaticAnswerStep && idx === steps.length - 1) {
      return checkResult?.status === 'ok' && steps.slice(0, -1).every((_, i) => automaticSteps[i]);
    }
    return Boolean(automaticSteps[idx]);
  };
  const doneCount = steps.filter((_, idx) => stepDone(idx)).length;
  const nextStep=steps.findIndex((_,idx)=>!stepDone(idx));
  const nextInstruction=nextStep>=0?steps[nextStep]:isAutomatic&&checkResult?.status==='ok'?'Работа выполнена.':'Введите итоговый ответ.';
  // If observations are cleared or the apparatus leaves the required state,
  // a previous correct answer no longer certifies this attempt.
  useEffect(()=>{
    if (isAutomatic && reason && checkedAnswer) setDraft(prev=>({...prev,answer:null}));
  },[isAutomatic,reason,checkedAnswer,setDraft]);

  const toggleStep = (idx: number): void => {
    labAudio.playClick();
    setDraft((prev) => ({ ...prev, steps: { ...prev.steps, [idx]: !prev.steps[idx] } }));
  };

  const handleCheck = (e: React.FormEvent): void => {
    e.preventDefault();
    if (reason) return;
    const result = evaluateAnswer(studentInput, referenceValue, {
      relativePercent: tolerancePercent,
      absolute: absoluteTolerance,
      zeroAbsolute: zeroAbsoluteTolerance,
    });
    const root=panelRef.current?.closest<HTMLElement>('.workspace-experience');
    const current=isAutomatic&&root?readWorkEvidence(root):undefined;
    if(current)setEvidence(current);
    setDraft((prev) => ({ ...prev, answer: { input: studentInput, reference: referenceValue, ...(current?{evidence:current}:{}) } }));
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
    <div ref={panelRef} data-workspace-task data-workspace-goal={goal} data-workspace-next={nextInstruction} className="rounded-2xl border border-sky-200 bg-white p-4 shadow-sm">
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
        {isAutomatic && <p className="text-[11px] text-slate-600">Этапы отмечаются автоматически по действиям на стенде.</p>}
        {steps.map((step, idx) => {
          const done = stepDone(idx);
          const className=`flex w-full items-start gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs transition ${
                done
                  ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                  : `border-slate-100 bg-slate-50/70 text-slate-700${isAutomatic?'':' hover:bg-slate-100'}`
              }`;
          const content=<>
            <span aria-hidden="true" className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px] font-bold ${
                done ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-slate-300 bg-white text-slate-500'
              }`}>{done ? '✓' : idx + 1}</span>
            <span className={done ? 'line-through opacity-80' : ''}>{step}</span>
          </>;
          return isAutomatic ? (
            <div key={step} data-automatic-step={idx+1} data-completed={done} className={className}>
              <span className="sr-only">{done?'Выполнено: ':'Не выполнено: '}</span>{content}
            </div>
          ) : (
            <button key={step} type="button" onClick={() => toggleStep(idx)} aria-pressed={done} className={className}>{content}</button>
          );
        })}
      </div>

      {/* Answer & Error Verification */}
      <form onSubmit={handleCheck} data-report-answer-form data-report-verification={checkResult?.status ?? 'unchecked'} className="border-t border-slate-100 pt-3">
        <label htmlFor={inputId} data-report-answer-label className="mb-1.5 block text-xs font-semibold text-slate-800">
          Итоговый ответ: {targetLabel} {targetUnit ? `(${targetUnit})` : ''}
        </label>
        <div className="flex gap-2">
          <input
            id={inputId}
            data-report-student-answer
            type="text"
            maxLength={2048}
            inputMode="decimal"
            placeholder="Введите результат"
            value={studentInput}
            onChange={(e) => { const input=e.target.value; setDraft((prev) => ({ ...prev, input, answer: null })); }}
            className="font-mono-tech min-w-0 flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-sm font-semibold text-slate-900 focus:border-sky-500 focus:outline-none"
          />
          <button
            type="submit" disabled={Boolean(reason)}
            aria-describedby={reason ? `${inputId}-reason` : undefined}
            className="min-h-10 shrink-0 rounded-lg bg-sky-700 px-3.5 py-1.5 text-sm font-semibold text-white transition hover:bg-sky-800 disabled:bg-slate-200 disabled:text-slate-600 disabled:cursor-not-allowed"
          >
            Проверить
          </button>
        </div>

        {reason && <p id={`${inputId}-reason`} data-report-missing className="mt-2 text-xs leading-relaxed text-slate-700">{reason}</p>}

        {!reason&&matchingAnswer&&isAutomatic&&evidence!==null&&!evidenceMatches&&<p role="status" className="mt-2 text-xs text-slate-700">Данные опыта изменились или проверка сохранена в прежней версии. Проверьте ответ ещё раз.</p>}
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
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
        <span className="text-[11px] text-slate-600">Данные опыта не изменятся.</span>
        <button type="button" disabled={!(isAutomatic?studentInput||checkedAnswer:doneCount||studentInput||checkedAnswer)} onClick={() => setDraft(createDraft())} className="min-h-9 rounded-lg px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed">
          {isAutomatic?'Очистить ответ':'Очистить отметки и ответ'}
        </button>
      </div>
    </div>
  );
};
