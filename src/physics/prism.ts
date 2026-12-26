export type PrismMaterial = 'crown' | 'flint' | 'acrylic';
export const MATERIALS: Record<PrismMaterial, {label:string; A:number; B:number}> = {
  crown: { label:'Крон', A:1.5046, B:0.00420 },
  flint: { label:'Флинт', A:1.6150, B:0.01000 },
  acrylic: { label:'Акрил', A:1.4800, B:0.00400 },
};
export function refractiveIndex(material: PrismMaterial, wavelengthNm: number): number {
  const l = Math.max(380, Math.min(780, wavelengthNm)) / 1000;
  const {A,B}=MATERIALS[material]; return A + B/(l*l);
}

const rad = Math.PI / 180;

// Angles are measured from the surface normals. Screen coordinates increase downwards.
// For 42–60° apex and 45–65° incidence all available materials transmit on face two.
export function prismGeometry(apexDeg: number) {
  const half = apexDeg * rad / 2;
  const slope = Math.tan(half);
  const entry = {x: 320 - 140 * slope, y: 195};
  return {half, slope, entry, left: 320 - 280 * slope, right: 320 + 280 * slope};
}

export function tracePrism(apexDeg: number, material: PrismMaterial, wavelengthNm: number, incidentDeg: number) {
  const {half, slope, entry} = prismGeometry(apexDeg);
  const n = refractiveIndex(material, wavelengthNm);
  const incident = incidentDeg * rad;
  const r1 = Math.asin(Math.sin(incident) / n);
  const r2 = 2 * half - r1;
  const exit = Math.asin(n * Math.sin(r2));
  const insideSlope = Math.tan(half - r1);
  const dx = 280 * slope / (1 - insideSlope * slope);
  const x = entry.x + dx;
  const y = entry.y + dx * insideSlope;
  const endY = y + (800 - x) * Math.tan(exit - half);
  return {
    n, wavelengthNm, color: wavelengthColor(wavelengthNm),
    deviationDeg: (incident + exit - 2 * half) / rad,
    path: `M ${entry.x} ${entry.y} L ${x} ${y} L 800 ${endY}`,
    x, y, endY,
  };
}

export function wavelengthColor(nm:number){const t=Math.max(380,Math.min(780,nm)); if(t<440)return`rgb(${Math.round((440-t)/60*160)},0,255)`;if(t<490)return`rgb(0,${Math.round((t-440)/50*210)},255)`;if(t<510)return`rgb(0,255,${Math.round((510-t)/20*255)})`;if(t<580)return`rgb(${Math.round((t-510)/70*255)},255,0)`;if(t<645)return`rgb(255,${Math.round((645-t)/65*255)},0)`;return'rgb(255,0,0)';}
