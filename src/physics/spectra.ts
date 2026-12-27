export const HC_EV_NM = 1239.842;

export interface SpectrumTransition {
  nUpper: number;
  nLower: number;
  energyEv: number;
  wavelengthNm: number;
  rangeLabel: string;
  colorHex: string;
  seriesName: string;
  process: 'emission' | 'absorption' | 'none';
}

export function energyLevelEv(n: number): number {
  return -13.6 / (n * n);
}

export function wavelengthToVisibleColor(nm: number): string {
  if (nm < 380) return '#94A3B8'; // UV (invisible)
  if (nm < 450) return '#4F46E5';
  if (nm < 495) return '#0284C7';
  if (nm < 570) return '#059669';
  if (nm < 620) return '#D97706';
  if (nm <= 750) return '#DC2626';
  return '#94A3B8'; // IR (invisible)
}

export function computeHydrogenTransition(nFrom: number, nTo: number): SpectrumTransition {
  const nUpper = Math.max(nFrom, nTo);
  const nLower = Math.min(nFrom, nTo);
  const energyEv = Math.abs(energyLevelEv(nUpper) - energyLevelEv(nLower));
  const wavelengthNm = energyEv > 0 ? HC_EV_NM / energyEv : 0;

  let rangeLabel = 'Видимый свет';
  if (wavelengthNm < 380) rangeLabel = 'Ультрафиолет (невидимый)';
  else if (wavelengthNm > 750) rangeLabel = 'Инфракрасный (невидимый)';

  const seriesNames = ['Серия Лаймана (УФ)', 'Серия Бальмера', 'Серия Пашена (ИК)', 'Серия Брэккета (ИК)', 'Серия Пфунда (ИК)', 'Серия Хамфриса (ИК)'];
  const seriesName = nFrom === nTo ? 'Нет перехода' : seriesNames[nLower - 1] ?? 'Инфракрасная серия';
  const process = nFrom > nTo ? 'emission' : nFrom < nTo ? 'absorption' : 'none';

  return {
    nUpper,
    nLower,
    energyEv,
    wavelengthNm,
    rangeLabel,
    colorHex: wavelengthToVisibleColor(wavelengthNm),
    seriesName,
    process,
  };
}

/** Four prominent Balmer lines in a school hydrogen discharge lamp. The
 * rendered positions are calculated, not readings from a real instrument. */
export function prominentBalmerLines(): SpectrumTransition[] {
  return [6, 5, 4, 3].map(n => computeHydrogenTransition(n, 2));
}
