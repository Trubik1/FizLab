export interface DiffractionParams {
  /** Wavelength in nm (380..780) */
  wavelengthNm: number;
  /** Lines per mm (100..1000) */
  linesPerMm: number;
  /** Distance to screen L in m (0.2..2.0) */
  screenDistanceM: number;
}

export interface DiffractionOrder {
  order: number;
  thetaDeg: number;
  positionCm: number;
}

export interface DiffractionResult {
  periodUm: number;
  maxOrder: number;
  orders: DiffractionOrder[];
}

export function computeDiffraction(params: DiffractionParams): DiffractionResult {
  const dMeters = 1e-3 / Math.max(50, params.linesPerMm);
  const lambdaM = Math.max(100, params.wavelengthNm) * 1e-9;
  // Count the limiting (grazing) order despite floating-point roundoff.
  const ratio = dMeters / lambdaM;
  const maxOrder = Math.floor(ratio + Number.EPSILON * ratio * 8);
  const orders: DiffractionOrder[] = [];

  for (let m = -maxOrder; m <= maxOrder; m++) {
    const sinTheta = (m * lambdaM) / dMeters;
    // A grazing ray at 90° never reaches a finite planar screen.
    if (Math.abs(sinTheta) >= 1 - Number.EPSILON * 8) continue;
    const thetaRad = Math.asin(sinTheta);
    const positionCm = params.screenDistanceM * Math.tan(thetaRad) * 100;
    orders.push({
      order: m,
      thetaDeg: (thetaRad * 180) / Math.PI,
      positionCm,
    });
  }

  return {
    periodUm: dMeters * 1e6,
    maxOrder,
    orders,
  };
}

/** The school ruler gives apparent image displacement in a slit-plate plane,
 * not a spot projected onto that plate. Geometry is x=L·tan(theta).
 * Use centimetres for both x and L, and nanometres for wavelength/period. */
export const SCHOOL_VIOLET_NM = 400;
export const SCHOOL_RED_NM = 760;
export const SCHOOL_PLATE_HALF_CM = 12;
export type SchoolSpectralEdge = 'violet' | 'red';
export function schoolGratingPeriodNm(linesPerMm:number):number {
  return 1e6 / Math.max(1,linesPerMm);
}
export function apparentSpectralPositionCm(wavelengthNm:number, linesPerMm:number, distanceCm:number, order:number):number|null {
  if(!(wavelengthNm>0)||!(linesPerMm>0)||!Number.isInteger(order))return null;
  const s=order*wavelengthNm/schoolGratingPeriodNm(linesPerMm);
  if(!Number.isFinite(s)||Math.abs(s)>=1||!(distanceCm>0)) return null;
  return distanceCm*s/Math.sqrt(1-s*s);
}
export function wavelengthFromSchoolReadingNm(meanDisplacementCm:number, distanceCm:number, linesPerMm:number, order:number):number|null {
  const m=Math.abs(order),x=Math.abs(meanDisplacementCm);
  if(!Number.isFinite(x)||!Number.isFinite(distanceCm)||!(distanceCm>0)||!Number.isInteger(m)||m<1||!Number.isFinite(linesPerMm)||linesPerMm<=0)return null;
  return schoolGratingPeriodNm(linesPerMm)*x/(m*Math.hypot(distanceCm,x));
}
export interface SchoolSpectralMeasurement {
  /** Local measurement identity; old drafts may predate IDs. */
  id?:string;
  edge:SchoolSpectralEdge;
  distanceCm:number;
  linesPerMm:number;
  order:number;
  /** Signed displacement on the left and right of the central slit. */
  leftCm:number;
  rightCm:number;
}
export function meanBilateralDisplacementCm(leftCm:number,rightCm:number):number {
  return (Math.abs(leftCm)+Math.abs(rightCm))/2;
}
export function measuredSchoolWavelengthNm(record:SchoolSpectralMeasurement):number|null {
  if(!(record.leftCm<0)||!(record.rightCm>0))return null;
  return wavelengthFromSchoolReadingNm(meanBilateralDisplacementCm(record.leftCm,record.rightCm),record.distanceCm,record.linesPerMm,record.order);
}
/** Two distinct ruler settings with both boundaries measured bilaterally. */
export function completedSchoolDistances(records:readonly SchoolSpectralMeasurement[]):number[] {
  const valid=records.filter(r=>r.order===1&&measuredSchoolWavelengthNm(r)!==null);
  return [...new Set(valid.filter(v=>v.edge==='violet'&&valid.some(r=>r.edge==='red'&&r.distanceCm===v.distanceCm&&r.linesPerMm===v.linesPerMm)).map(r=>r.distanceCm))];
}

/** Once the two paired distances are complete, every first-order reading
 * in the series contributes to its colour's mean, just like the report. */
export function meanSchoolEdgeWavelength(records:readonly SchoolSpectralMeasurement[],edge:SchoolSpectralEdge):number|null {
  const rows=records.filter(r=>r.order===1&&r.edge===edge);
  if(!rows.length)return null;
  let sum=0;
  for(const r of rows){const value=measuredSchoolWavelengthNm(r);if(value===null)return null;sum+=value;}
  return sum/rows.length;
}

export const MODEL_GRATING_MIN_LINES_MM=50;
export const MODEL_GRATING_MAX_LINES_MM=150;
export type GratingMarkUnit='lines/mm'|'period-mm';

/** Convert an actual marking, e.g. d = 0.01 mm. Never clamp an unsupported
 * grating into the modeled geometry or guess an unreadable marking. */
export function gratingMarkToDensity(value:number,unit:GratingMarkUnit):number|null {
  if(!Number.isFinite(value)||value<=0)return null;
  const lines=unit==='period-mm'?1/value:value;
  return Number.isFinite(lines)?Number(lines.toPrecision(12)):null;
}
export function isModeledGratingDensity(linesPerMm:number):boolean{
  return Number.isFinite(linesPerMm)&&linesPerMm>=MODEL_GRATING_MIN_LINES_MM&&linesPerMm<=MODEL_GRATING_MAX_LINES_MM;
}
