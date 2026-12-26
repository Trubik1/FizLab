import React from 'react';
import { Calculator } from 'lucide-react';

export interface FormulaItem {
  label: string;
  symbolic: string;
  substituted: string;
  result: string;
  accentClass?: string;
}

interface LiveFormulaCardProps {
  title?: string;
  items: FormulaItem[];
}

export const LiveFormulaCard: React.FC<LiveFormulaCardProps> = ({
  title = 'Расчёт по формулам (онлайн)',
  items,
}) => {
  return (
    <div data-workspace-formulas className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-2.5 flex items-center gap-2">
        <Calculator className="h-4 w-4 text-sky-600" />
        <h3 className="text-sm font-bold text-slate-900">{title}</h3>
      </div>
      <div className="space-y-2 text-[11.5px] tabular-nums">
        {items.map((item) => (
          <div
            key={item.label}
            className="rounded-lg border border-slate-100 bg-slate-50/90 px-3 py-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-1">
              <span className="font-semibold text-slate-600">{item.label}</span>
              <span className="font-mono-tech text-[11px] text-slate-500">{item.symbolic}</span>
            </div>
            <div className="font-mono-tech mt-1 text-slate-800">
              {item.substituted} ={' '}
              <span className={`font-bold ${item.accentClass ?? 'text-sky-700'}`}>
                {item.result}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
