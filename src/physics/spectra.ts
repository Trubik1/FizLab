export const HC_EV_NM = 1239.842;

export interface SpectrumTransition {
  nUpper: number;
  nLower: number;
  energyEv: number;
  wavelengthNm: number;
  rangeLabel: string;
  colorHex: string;
  seriesName: string;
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

  const seriesName =
    nLower === 1
      ? 'Серия Лаймана (УФ)'
      : nLower === 2
        ? 'Серия Бальмера'
        : 'Серия Пашена (ИК)';

  return {
    nUpper,
    nLower,
    energyEv,
    wavelengthNm,
    rangeLabel,
    colorHex: wavelengthToVisibleColor(wavelengthNm),
    seriesName,
  };
}
