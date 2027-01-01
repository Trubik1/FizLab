export type AnchorId = 'bench' | 'parameters' | 'chart' | 'work' | 'task';
export interface Anchor { id: AnchorId; label: string; target: HTMLElement }
export const isVisible = (element: HTMLElement) => element.offsetWidth > 0 && element.offsetHeight > 0;
const canReveal = (element:HTMLElement) => Boolean(element.closest('[data-workspace-advanced]'));
const isAddressable = (element:HTMLElement) => isVisible(element) || canReveal(element);

export function resolveAnchors(root: HTMLElement): Anchor[] {
  const anchors: Anchor[] = [];
  const visible = <T extends HTMLElement>(selector: string) => [...root.querySelectorAll<T>(selector)].filter(isVisible);
  const headings = [...root.querySelectorAll<HTMLElement>('h3')].filter(isAddressable);
  const findHeading = (pattern: RegExp) => headings.find(heading => pattern.test(heading.textContent ?? ''));
  const canvas = visible<HTMLCanvasElement>('canvas')[0];
  const title = visible<HTMLElement>('[data-workspace-heading], [data-lab-heading]')[0];
  // The guided spectrum is an interactive HTML stand, not a canvas. Land on
  // its explanation/controls rather than jumping back to the page title.
  const bench = visible<HTMLElement>('[data-workspace-bench-start]')[0] ?? canvas ??
    visible<HTMLElement>('.guided-spectrum h3')[0] ?? title;
  if (bench) anchors.push({id:'bench',label:'Стенд',target:bench});

  const asideHeadings = visible<HTMLElement>('aside h3');
  const parameterHeading = visible<HTMLElement>('[data-workspace-parameters]')[0] ?? asideHeadings.find(heading => /параметр|грузы и плечи|набор гирь|выбор изопроцесса|границы p[–-]V|геометрия|выбор уровней/i.test(heading.textContent ?? '')) ?? asideHeadings[0];
  if (parameterHeading) anchors.push({id:'parameters',label:'Параметры',target:parameterHeading});

  // The actual graph stays in the normal document. This button only jumps to it.
  const chartCard=root.querySelector<HTMLElement>('[data-workspace-advanced="chart"]');
  const chartCanvas = visible<HTMLElement>('[data-fizlab-chart], canvas[aria-label^="График"], canvas[aria-label^="Диаграмма"]')[0];
  const chartHeading = chartCard?.querySelector<HTMLElement>('h3') ?? chartCanvas?.closest('section')?.querySelector<HTMLElement>('h3') ??
    findHeading(/график|диаграмма|осциллограмма|зависимость|профиль интенсивности|проверка закона малюса|энергетический баланс|сравнение моментов|баланс кинетической|трение скольжения|вольт-амперная/i);
  if (chartHeading && isAddressable(chartHeading) && !anchors.some(a => a.target === chartHeading)) {
    anchors.push({id:'chart',label:'График',target:chartHeading});
  }

  // Optical experiments that use a real reticle place it before their table.
  const measurement = findHeading(/измерение границ спектра|экран\s*[·:]\s*визир|виртуальный угломер|^измеритель линии(?:\s|$)/i) ??
    findHeading(/^(?:таблица\s|снятые показания$)/i);
  if (measurement && !anchors.some(a=>a.target===measurement)) anchors.push({id:'work',label:'Замеры',target:measurement});
  const task=root.querySelector<HTMLElement>('[data-workspace-task]') ??
    findHeading(/^лабораторная работа(?:\s*№\s*\d+)?$/i);
  const modeButton = visible<HTMLElement>('button[aria-label="Лабораторная работа"]')[0];
  const theory = visible<HTMLElement>('[data-workspace-theory]')[0];
  const actionable = task && isVisible(task) ? task : modeButton ?? theory;
  if(actionable) anchors.push({id:'task',label:'Задание',target:actionable});
  return anchors;
}
