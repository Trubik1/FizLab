export interface EclipseParams {
  /** Lunar phase angle in degrees (0..360, 0 = New Moon, 180 = Full Moon) */
  phaseDeg: number;
  /** Angular radius of Moon in degrees (0.23..0.29) */
  moonRadiusDeg: number;
  /** Angular radius of Sun in degrees (0.25..0.28) */
  sunRadiusDeg: number;
  /** Angular center offset delta in degrees (0..0.6) */
  offsetDeg: number;
}

export type EclipseType = 'none' | 'partial' | 'total' | 'annular';

export interface EclipseResult {
  illuminatedFraction: number;
  eclipseType: EclipseType;
  eclipseLabel: string;
  contactThresholdDeg: number;
}

export function computeEclipse(params: EclipseParams): EclipseResult {
  const phaseRad = (params.phaseDeg * Math.PI) / 180;
  const illuminatedFraction = (1 - Math.cos(phaseRad)) / 2;
  const contactThresholdDeg = params.moonRadiusDeg + params.sunRadiusDeg;

  // Longitude separation and transverse offset in the tangent plane near conjunction.
  const separation = Math.min(params.phaseDeg,360-params.phaseDeg);
  const d = Math.hypot(separation, params.offsetDeg);
  let eclipseType: EclipseType = 'none';
  let eclipseLabel = 'Затмения нет';

  if (d < contactThresholdDeg) {
    if (d <= Math.abs(params.moonRadiusDeg - params.sunRadiusDeg)) {
      if (params.moonRadiusDeg >= params.sunRadiusDeg) {
        eclipseType = 'total';
        eclipseLabel = 'Полное солнечное затмение';
      } else {
        eclipseType = 'annular';
        eclipseLabel = 'Кольцеобразное затмение';
      }
    } else {
      eclipseType = 'partial';
      eclipseLabel = 'Частичное солнечное затмение';
    }
  }

  return {
    illuminatedFraction,
    eclipseType,
    eclipseLabel,
    contactThresholdDeg,
  };
}
