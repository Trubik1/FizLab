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

/** The journal may contain 62 pairs (31 integer distances × two edges).
 * A single JSON string would exceed the draft's per-string limit of 2048. */
export function schoolAttemptEvidence(records:readonly SchoolSpectralMeasurement[],violetInput:string,redInput:string):string[]{
  const serialized=JSON.stringify([records,violetInput,redInput]);
  const chunks:string[]=[];
  for(let i=0;i<serialized.length;i+=1000)chunks.push(serialized.slice(i,i+1000));
  return chunks;
}
export function schoolAttemptMatches(saved:string|string[]|null,evidence:readonly string[]):boolean{
  // Accept older saved short attempts without silently validating a changed
  // row or answer. New attempts use bounded chunks with exact comparison.
  if(typeof saved==='string')return saved===evidence.join('');
  return saved!==null&&saved.length===evidence.length&&saved.every((chunk,i)=>chunk===evidence[i]);
}
