export interface EclipseParams {
  /** Lunar phase angle in degrees (0..360, 0 = New Moon, 180 = Full Moon) */
  phaseDeg: number;
  /** Angular radius of Moon in degrees (0.23..0.29) */
  moonRadiusDeg: number;
  /** Angular radius of Sun in degrees (0.25..0.28) */
  sunRadiusDeg: number;
  /** Transverse angular offset (degrees): lunar latitude relative to the Sun. */
  offsetDeg: number;
}

export type EclipseType = 'none' | 'partial' | 'total' | 'annular';

export interface EclipseResult {
  illuminatedFraction: number;
  eclipseType: EclipseType;
  eclipseLabel: string;
  contactThresholdDeg: number;
  /** Signed longitudinal offset from conjunction in degrees. */
  longitudeOffsetDeg: number;
  /** Angular separation of the apparent disk centers in degrees. */
  centerSeparationDeg: number;
}

export function computeEclipse(params: EclipseParams): EclipseResult {
  const longitudeOffsetDeg = ((params.phaseDeg % 360 + 540) % 360) - 180;
  const longitudeRad = longitudeOffsetDeg * Math.PI / 180;
  const latitudeRad = params.offsetDeg * Math.PI / 180;
  // For small offsets close to conjunction, a tangent-plane approximation
  // yields the same separation as the observer-view geometry below.
  const centerSeparationDeg = Math.hypot(longitudeOffsetDeg, params.offsetDeg);
  const phaseRad = Math.acos(Math.min(1, Math.max(-1, Math.cos(longitudeRad) * Math.cos(latitudeRad))));
  const illuminatedFraction = (1 - Math.cos(phaseRad)) / 2;
  const contactThresholdDeg = params.moonRadiusDeg + params.sunRadiusDeg;

  // Overlap requires both longitude and latitude to be close to conjunction.
  let eclipseType: EclipseType = 'none';
  let eclipseLabel = 'Затмения нет';

  if (centerSeparationDeg < contactThresholdDeg) {
    const d = centerSeparationDeg;
    if (d <= Math.abs(params.moonRadiusDeg - params.sunRadiusDeg)) {
      if (params.moonRadiusDeg >= params.sunRadiusDeg) {
        eclipseType = 'total';
        eclipseLabel = 'Полное солнечное затмение';
      } else {
        eclipseType = 'annular';
        eclipseLabel = 'Кольцеобразное затмение';
      }
    } else if (d < contactThresholdDeg) {
      eclipseType = 'partial';
      eclipseLabel = 'Частичное солнечное затмение';
    }
  }

  return {
    illuminatedFraction,
    eclipseType,
    eclipseLabel,
    contactThresholdDeg,
    longitudeOffsetDeg,
    centerSeparationDeg,
  };
}


export function measuredContact(inside:number|null,outside:number|null):number|null {
  if(inside===null||outside===null||outside<=inside||outside-inside>.01200001)return null;
  return (inside+outside)/2;
}
