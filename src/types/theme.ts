export type DesignThemeId = 'clean-edtech' | 'dark-lab' | 'tactile-lab';

export interface DesignThemeMeta {
  id: DesignThemeId;
  code: 'A' | 'B' | 'C';
  name: string;
  subtitle: string;
  description: string;
}

export interface CanvasPalette {
  background: string;
  gridLine: string;
  gridMajorLine: string;
  standColor: string;
  standHighlight: string;
  rulerBg: string;
  rulerText: string;
  rulerTick: string;
  springStroke: string;
  springHighlight: string;
  massFill: string;
  massStroke: string;
  massText: string;
  gravityVector: string;
  elasticVector: string;
  velocityVector: string;
  equilibriumLine: string;
  labelBg: string;
  labelText: string;
}

export const DESIGN_THEMES: DesignThemeMeta[] = [
  {
    id: 'clean-edtech',
    code: 'B',
    name: 'Clean EdTech / Светлый практикум',
    subtitle: 'Высокий контраст • Кобальт • Графики',
    description:
      'Светлый научный интерфейс с чёткой геометрией приборов, живыми формулами и графиком амплитуды.',
  },
  {
    id: 'dark-lab',
    code: 'A',
    name: 'Dark Lab / Кибер-физика',
    subtitle: 'Графит • Неон • Glassmorphism',
    description:
      'Тёмный графитовый фон, неоновые акценты для векторов сил и стеклянные панели приборов.',
  },
  {
    id: 'tactile-lab',
    code: 'C',
    name: 'Тактильная лаборатория',
    subtitle: 'Тетрадь • Скандинавский класс',
    description:
      'Тёплый бумажный фон, чёткие векторные приборы и цветовое кодирование формул.',
  },
];

export const CANVAS_PALETTES: Record<DesignThemeId, CanvasPalette> = {
  'clean-edtech': {
    background: '#FFFFFF',
    gridLine: 'rgba(148, 163, 184, 0.14)',
    gridMajorLine: 'rgba(148, 163, 184, 0.3)',
    standColor: '#334155',
    standHighlight: '#64748B',
    rulerBg: '#F8FAFC',
    rulerText: '#334155',
    rulerTick: '#94A3B8',
    springStroke: '#0284C7',
    springHighlight: '#7DD3FC',
    massFill: '#E2E8F0',
    massStroke: '#0369A1',
    massText: '#0F172A',
    gravityVector: '#DC2626',
    elasticVector: '#059669',
    velocityVector: '#D97706',
    equilibriumLine: 'rgba(5, 150, 105, 0.55)',
    labelBg: 'rgba(255, 255, 255, 0.96)',
    labelText: '#0F172A',
  },
  'dark-lab': {
    background: '#0D131F',
    gridLine: 'rgba(56, 189, 248, 0.08)',
    gridMajorLine: 'rgba(56, 189, 248, 0.16)',
    standColor: '#334155',
    standHighlight: '#64748B',
    rulerBg: 'rgba(15, 23, 42, 0.85)',
    rulerText: '#94A3B8',
    rulerTick: '#475569',
    springStroke: '#38BDF8',
    springHighlight: '#BAE6FD',
    massFill: '#1E293B',
    massStroke: '#22D3EE',
    massText: '#F8FAFC',
    gravityVector: '#FB7185',
    elasticVector: '#34D399',
    velocityVector: '#FBBF24',
    equilibriumLine: 'rgba(52, 211, 153, 0.45)',
    labelBg: 'rgba(15, 23, 42, 0.9)',
    labelText: '#E2E8F0',
  },
  'tactile-lab': {
    background: '#FDF9F0',
    gridLine: 'rgba(180, 162, 134, 0.18)',
    gridMajorLine: 'rgba(160, 140, 110, 0.34)',
    standColor: '#5C5346',
    standHighlight: '#8B7E6A',
    rulerBg: '#F5EFE2',
    rulerText: '#5C5346',
    rulerTick: '#9C8E78',
    springStroke: '#2A6F68',
    springHighlight: '#4E9A91',
    massFill: '#E9DFCC',
    massStroke: '#3D372E',
    massText: '#2C261F',
    gravityVector: '#C84B31',
    elasticVector: '#2A6F68',
    velocityVector: '#B7791F',
    equilibriumLine: 'rgba(42, 111, 104, 0.45)',
    labelBg: 'rgba(253, 249, 240, 0.95)',
    labelText: '#2C261F',
  },
};

export interface LabNavItem {
  id: string;
  grade: '9 класс' | '11 класс';
  title: string;
  shortTitle: string;
  status: 'demo' | 'stage2' | 'planned';
  statusLabel: string;
}

export const LAB_NAV_ITEMS: LabNavItem[] = [
  {
    id: 'archimedes',
    grade: '9 класс',
    title: 'Закон Архимеда',
    shortTitle: '1. Закон Архимеда',
    status: 'stage2',
    statusLabel: 'Этап 2',
  },
  {
    id: 'hooke',
    grade: '9 класс',
    title: 'Закон Гука (Демо)',
    shortTitle: '2. Закон Гука',
    status: 'demo',
    statusLabel: 'Демо-стенд',
  },
  {
    id: 'pendulum',
    grade: '9 класс',
    title: 'Нитяной маятник',
    shortTitle: '3. Маятник',
    status: 'stage2',
    statusLabel: 'Этап 2',
  },
  {
    id: 'optics',
    grade: '11 класс',
    title: 'Тонкие линзы',
    shortTitle: '4. Оптика',
    status: 'planned',
    statusLabel: 'В разработке',
  },
  {
    id: 'astronomy',
    grade: '11 класс',
    title: 'Законы Кеплера',
    shortTitle: '5. Астрономия',
    status: 'planned',
    statusLabel: 'В разработке',
  },
];
