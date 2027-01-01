import { evaluateAnswer } from '../../physics/answerValidation.ts';
import { apparentSpectralPositionCm, completedSchoolDistances, meanSchoolEdgeWavelength,
  SCHOOL_RED_NM, SCHOOL_VIOLET_NM, type SchoolSpectralMeasurement } from '../../physics/diffraction.ts';

/** Check both reticles individually; averaging must not hide opposite placement errors. */
export function alignedRow(row:SchoolSpectralMeasurement):boolean {
  const edgeNm=row.edge==='violet'?SCHOOL_VIOLET_NM:SCHOOL_RED_NM;
  const correct=apparentSpectralPositionCm(edgeNm,row.linesPerMm,row.distanceCm,row.order);
  if(correct===null || !(row.leftCm<0 && row.rightCm>0))return false;
  const tolerance=Math.max(.12,correct*.065);
  return Math.abs(Math.abs(row.leftCm)-correct)<=tolerance&&Math.abs(row.rightCm-correct)<=tolerance;
}

/** Grade arithmetic from the recorded, quantized scale, not a second time
 * against the inaccessible unrounded positions of the nominal spectral edges. */
export function assessSchoolAnswers(records:readonly SchoolSpectralMeasurement[],violetInput:string,redInput:string){
  const first=records.filter(r=>r.order===1);
  const meanV=meanSchoolEdgeWavelength(first,'violet'),meanR=meanSchoolEdgeWavelength(first,'red');
  return {
    violet:evaluateAnswer(violetInput,meanV??NaN,{relativePercent:7}),
    red:evaluateAnswer(redInput,meanR??NaN,{relativePercent:7}),
    measurementsGood:completedSchoolDistances(first).length>=2&&first.every(alignedRow),
  };
}
