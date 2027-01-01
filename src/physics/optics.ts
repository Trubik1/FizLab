export type LensType = 'converging' | 'diverging';

export interface OpticsParams {
  lensType: LensType;
  /** Absolute focal length in cm (10..50) */
  focalLengthAbsCm: number;
  /** Object distance d in cm (5..150) */
  objectDistanceCm: number;
  /** Object height h in cm (1..10) */
  objectHeightCm: number;
  /** Screen position from lens in cm (10..150) */
  screenDistanceCm: number;
}

export interface OpticsResult {
  /** Signed focal length in cm (+F converging, -F diverging) */
  focalLengthCm: number;
  /** Optical power D in diopters (1 / F_meters) */
  opticalPowerD: number;
  /** True when converging lens has object right at focus (d = F) */
  isAtFocus: boolean;
  /** Image distance b in cm (positive = real, negative = virtual, null = infinity) */
  imageDistanceCm: number | null;
  /** Linear magnification M = -b / d */
  magnification: number | null;
  /** Signed image height h' in cm (negative = inverted) */
  imageHeightCm: number | null;
  isReal: boolean;
  isInverted: boolean;
  /** True only when image is real and screen is close to b */
  isFocusedOnScreen: boolean;
}

/**
 * Computes thin lens image properties analytically: 1/F = 1/d + 1/b.
 * Never produces NaN at d = F.
 */
export function computeOptics(params: OpticsParams): OpticsResult {
  const fAbs = Math.max(1, params.focalLengthAbsCm);
  const fCm = params.lensType === 'converging' ? fAbs : -fAbs;
  const dCm = Math.max(0.5, params.objectDistanceCm);
  const opticalPowerD = 1 / (fCm / 100);

  if (params.lensType === 'converging' && Math.abs(dCm - fCm) <= Number.EPSILON * Math.max(dCm, fCm) * 8) {
    return {
      focalLengthCm: fCm,
      opticalPowerD,
      isAtFocus: true,
      imageDistanceCm: null,
      magnification: null,
      imageHeightCm: null,
      isReal: false,
      isInverted: false,
      isFocusedOnScreen: false,
    };
  }

  const bCm = (fCm * dCm) / (dCm - fCm);
  const magnification = -bCm / dCm;
  const imageHeightCm = magnification * params.objectHeightCm;
  const isReal = bCm > 0;
  const isInverted = magnification < 0;
  const isFocusedOnScreen =
    isReal && Math.abs(params.screenDistanceCm - bCm) <= screenFocusToleranceCm(bCm);

  return {
    focalLengthCm: fCm,
    opticalPowerD,
    isAtFocus: false,
    imageDistanceCm: bCm,
    magnification,
    imageHeightCm,
    isReal,
    isInverted,
    isFocusedOnScreen,
  };
}


export function focusFromDistances(dCm:number,bCm:number):number {
  return dCm*bCm/(dCm+bCm);
}

/** Use the same displayed, finite-resolution readings as the student's table. */
export function meanMeasuredFocus(readings:readonly {dCm:number;bCm:number}[]):number|null {
  if(new Set(readings.map(r=>r.dCm)).size<3)return null;
  return readings.reduce((sum,r)=>sum+focusFromDistances(r.dCm,r.bCm),0)/readings.length;
}

/** The simplified sharpness band used by the virtual screen, not the
 * uncertainty of a real lens. Both endpoints are included. */
export function screenFocusToleranceCm(bCm:number):number {
  return Math.max(2.5, bCm*.04);
}

export type BenchFocus = 'infinity'|'virtual'|'past-end'|'before-start'|'sharp'|'adjust';
export function benchFocus(result:OpticsResult):BenchFocus {
  const b=result.imageDistanceCm;
  if (b===null) return 'infinity';
  if (!result.isReal) return 'virtual';
  if (result.isFocusedOnScreen) return 'sharp';
  const tolerance=screenFocusToleranceCm(b);
  if (b-tolerance>150) return 'past-end';
  if (b+tolerance<10) return 'before-start';
  return 'adjust';
}

/** Range of the measured focal lengths in one series. This is dispersion
 * of independent settings, not an estimate of the full measurement error. */
export function focalSpreadCm(readings:readonly {dCm:number;bCm:number}[]):number|null {
  if(new Set(readings.map(r=>r.dCm)).size<3) return null;
  const values=readings.map(r=>focusFromDistances(r.dCm,r.bCm));
  return Math.max(...values)-Math.min(...values);
}

/** Shared idealized instrument dimensions, in true centimetres. Screen size
 * is a visualization choice, not a claim about any particular school kit. */
export const OPTICS_LENS_RADIUS_CM = 12.5;
export const OPTICS_SCREEN_HALF_HEIGHT_CM = 16;

/** The two principal rays at the screen give a visual indication of blur.
 * This is an illustrative projection, not a calibrated circle of confusion. */
export function screenProjection(params:OpticsParams,result:OpticsResult) {
  if(!result.isReal || result.imageHeightCm===null) return null;
  const h=params.objectHeightCm,b=params.screenDistanceCm;
  const rayParallel=h-h*b/result.focalLengthCm;
  const rayCentre=-h*b/params.objectDistanceCm;
  const tipCm=result.isFocusedOnScreen?result.imageHeightCm:(rayParallel+rayCentre)/2;
  return {
    tipCm,
    raySeparationCm:Math.abs(rayParallel-rayCentre),
    visibleTipCm:Math.max(-OPTICS_SCREEN_HALF_HEIGHT_CM,Math.min(OPTICS_SCREEN_HALF_HEIGHT_CM,tipCm)),
    clipped:Math.abs(tipCm)>OPTICS_SCREEN_HALF_HEIGHT_CM,
  };
}

/** Stable vertical scale: moving an object/screen never changes the actual
 * object height or silently reveals the hidden theoretical image size. */
export function diagramVerticalPixelsPerCm(height:number):number {
  return Math.min(9,height*.27/OPTICS_SCREEN_HALF_HEIGHT_CM);
}
