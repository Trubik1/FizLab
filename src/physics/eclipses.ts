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
  /** Sun-centred observer view. The vector's length equals the angular separation. */
  diskOffset: { eastDeg: number; northDeg: number };
}

export function computeEclipse(params: EclipseParams): EclipseResult {
  const longitudeOffsetDeg = ((params.phaseDeg % 360 + 540) % 360) - 180;
  const longitudeRad = longitudeOffsetDeg * Math.PI / 180;
  const latitudeRad = params.offsetDeg * Math.PI / 180;
  // Unit lunar direction in a Sun-centred sky frame. atan2 gives the
  // great-circle angle at both conjunction and opposition without acos loss.
  const east = Math.cos(latitudeRad) * Math.sin(longitudeRad);
  const north = Math.sin(latitudeRad);
  const towardSun = Math.cos(latitudeRad) * Math.cos(longitudeRad);
  const transverse = Math.hypot(east, north);
  const centerSeparationDeg = Math.atan2(transverse, towardSun) * 180 / Math.PI;
  // Azimuthal equidistant projection: keep the position angle on the sky
  // while using the same angular ruler for the picture and the contact test.
  const scale = transverse > 0 ? centerSeparationDeg / transverse : 0;
  const diskOffset = { eastDeg: east * scale, northDeg: north * scale };
  const illuminatedFraction = (1 - towardSun) / 2;
  const contactThresholdDeg = params.moonRadiusDeg + params.sunRadiusDeg;

  // Overlap requires both longitude and latitude to be close to conjunction.
  let eclipseType: EclipseType = 'none';
  let eclipseLabel = 'Затмения нет';

  // At external tangency the overlap area is zero. Avoid flipping a tangent
  // disk to 'partial' merely because degree-to-radian conversion rounded down.
  const roundoffDeg = 1e-10;
  if (centerSeparationDeg < contactThresholdDeg - roundoffDeg) {
    const d = centerSeparationDeg;
    if (d <= Math.abs(params.moonRadiusDeg - params.sunRadiusDeg) + roundoffDeg) {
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
    longitudeOffsetDeg,
    centerSeparationDeg,
    diskOffset,
  };
}


export function measuredContact(inside:number|null,outside:number|null):number|null {
  if(inside===null||outside===null||!Number.isFinite(inside)||!Number.isFinite(outside)||inside<0||outside<=inside||outside-inside>.01200001)return null;
  return (inside+outside)/2;
}

/** Only a real bracket of the *current* model at conjunction can certify a
 * recorded contact. Independently saved inside/outside values may belong to
 * an old apparatus or be interrupted drafts; closeness alone isn't evidence. */
export function observedSolarContact(inside:number|null,outside:number|null,moonRadiusDeg:number,sunRadiusDeg:number):number|null {
  const midpoint=measuredContact(inside,outside);
  if(midpoint===null||inside===null||outside===null)return null;
  const params={phaseDeg:0,moonRadiusDeg,sunRadiusDeg};
  if(computeEclipse({...params,offsetDeg:inside}).eclipseType!=='partial'||
    computeEclipse({...params,offsetDeg:outside}).eclipseType!=='none')return null;
  return midpoint;
}
