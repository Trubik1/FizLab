import { useRef, type ComponentPropsWithoutRef } from 'react';
import { Download } from 'lucide-react';
import { measurementCsv } from './measurementCsv';
import type { LabMode } from '../../labs/types';

interface Props extends ComponentPropsWithoutRef<'table'> {
  labId: string;
  mode: LabMode;
  recordCount: number;
  omitLastColumn?: boolean;
  contextLabel?: string;
  allowExport?: boolean;
  dataKind?: 'measured' | 'calculated' | 'legacy';
  includeInReport?: boolean;
}

/** Export only explicitly marked, actually recorded rows. The displayed table is
 * the source of truth: no secret reference answers, placeholder rows or action columns. */
export function MeasurementTable({ labId, mode, recordCount, omitLastColumn = true, contextLabel, allowExport = true, dataKind = 'measured', includeInReport = true, children, ...tableProps }: Props) {
  const ref = useRef<HTMLTableElement>(null);
  const download = () => {
    const table = ref.current;
    if (!table || !allowExport || !recordCount) return;
    const values = (row: HTMLTableRowElement) => {
      const cells = Array.from(row.cells);
      return (omitLastColumn ? cells.slice(0, -1) : cells).map(cell => cell.textContent ?? '');
    };
    const header = table.tHead?.rows[0];
    const rows = Array.from(table.querySelectorAll<HTMLTableRowElement>('tbody tr[data-measurement-row="true"]'));
    if (!header) return;
    const csv = measurementCsv(values(header), rows.map(values), contextLabel);
    if (!csv) return;
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `FizLab-${labId}-${mode === 'labwork' ? 'lab' : 'free'}-virtual.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return <>
    {contextLabel&&recordCount>0&&<p className="mb-2 text-[11px] leading-snug text-slate-600">Условия записанной серии: {contextLabel}</p>}
    <table ref={ref} {...tableProps} data-report-table={includeInReport?'recorded':undefined} data-report-omit-last-column={omitLastColumn} data-report-context={contextLabel}>{children}</table>
    {allowExport && recordCount > 0 && <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2">
      <span className="text-[11px] text-slate-600">Записано: {recordCount}. {dataKind==='calculated'?'Модельные расчёты.':dataKind==='legacy'?'Способ получения не установлен.':'Виртуальные измерения.'}</span>
      <button type="button" onClick={download} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-300 px-2.5 text-xs font-semibold text-slate-800 hover:bg-sky-50 hover:text-sky-800">
        <Download size={15} aria-hidden="true"/>Скачать CSV
      </button>
    </div>}
  </>;
}
