import { specificReportReadings } from './labReport.ts';
import type { LabMode } from '../../labs/types';

// These labs discard recorded observations on a real mode change or on
// entering the guided task again. Others have independent saved journals.
const SHARED_SERIES=new Set(['archimedes','hooke','collisions','incline','lever','photoelectric','radioactive-decay','spectra','eclipses']);
const RESETTING_PRESETS=new Set(['gas-laws','photoelectric','radioactive-decay','dispersion','young']);
export function presetMayDiscard(labId:string):boolean{return RESETTING_PRESETS.has(labId);}
export function modeChangeMayDiscard(labId:string):boolean{return SHARED_SERIES.has(labId);}
export function hasRecordedWork(root:HTMLElement, mode:LabMode|'mini'):boolean {
  const id=root.closest<HTMLElement>('[data-lab]')?.dataset.lab??'';
  if(root.querySelector('[data-retained-measurements="true"],table[data-report-table="recorded"] [data-measurement-row="true"],[data-wave-finding][data-completed="true"]'))return true;
  if(specificReportReadings(root,id,mode).length)return true;
  // Protect an unfinished typed answer as well, even before a check.
  return [...root.querySelectorAll<HTMLInputElement>('[data-workspace-task] form input[type="text"],[data-report-student-answer]')].some(input=>input.value.trim()!=='');
}

/** Explicit full-table reset controls are often icon-only and adjacent to
 * Add measurement. On a touch screen an accidental tap must not erase a
 * complete journal. Single-row Delete still acts immediately. */
export function isClearMeasurementsAction(label:string):boolean{
  return /^Очистить\s+(?:таблицу(?:\s+(?:замеров|измерений))?|журнал(?:\s+(?:замеров|измерений))?|замеры|измерения(?:\s+текущей\s+серии)?|текущие\s+измерения|текущую\s+серию|показания)$/i.test(label.trim());
}
export function shouldConfirmMeasurementClear(root:HTMLElement,label:string):boolean{
  return isClearMeasurementsAction(label)&&Boolean(root.querySelector('table[data-report-table="recorded"] [data-measurement-row="true"]'));
}
