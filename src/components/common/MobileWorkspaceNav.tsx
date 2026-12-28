import { useEffect, useState } from 'react';
import { ChartNoAxesCombined, ClipboardList, FlaskConical, SlidersHorizontal, NotebookPen } from 'lucide-react';
import { WORKSPACE_REVEAL_EVENT } from './workspaceMode';

type AnchorId = 'bench' | 'parameters' | 'chart' | 'work' | 'task';
interface Anchor { id: AnchorId; label: string; target: HTMLElement }
type Shortcut = Pick<Anchor, 'id' | 'label'>;

const icons = { bench: FlaskConical, parameters: SlidersHorizontal, chart: ChartNoAxesCombined, work: ClipboardList, task: NotebookPen };
const isVisible = (element: HTMLElement) => element.offsetWidth > 0 && element.offsetHeight > 0;
const canReveal = (element:HTMLElement) => Boolean(element.closest('[data-workspace-advanced]'));
const isAddressable = (element:HTMLElement) => isVisible(element) || canReveal(element);

function resolveAnchors(root: HTMLElement): Anchor[] {
  const anchors: Anchor[] = [];
  const visible = <T extends HTMLElement>(selector: string) => [...root.querySelectorAll<T>(selector)].filter(isVisible);
  const headings = [...root.querySelectorAll<HTMLElement>('h3')].filter(isAddressable);
  const findHeading = (pattern: RegExp) => headings.find(heading => pattern.test(heading.textContent ?? ''));
  const canvas = visible<HTMLCanvasElement>('canvas')[0];
  const title = visible<HTMLElement>('[data-workspace-heading], [data-lab-heading]')[0];
  const bench = visible<HTMLElement>('[data-workspace-bench-start]')[0] ?? canvas ?? title;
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
  const measurement = findHeading(/измерение границ спектра|экран\s*[·:]\s*визир|виртуальный угломер/i) ??
    findHeading(/^таблица\s/i);
  if (measurement && !anchors.some(a=>a.target===measurement)) anchors.push({id:'work',label:'Замеры',target:measurement});
  const task=root.querySelector<HTMLElement>('[data-workspace-task]') ??
    findHeading(/^лабораторная работа(?:\s*№\s*\d+)?$/i);
  const modeButton = visible<HTMLElement>('button[aria-label="Лабораторная работа"]')[0];
  const theory = visible<HTMLElement>('[data-workspace-theory]')[0];
  const actionable = task && isVisible(task) ? task : modeButton ?? theory;
  if(actionable) anchors.push({id:'task',label:'Задание',target:actionable});
  return anchors;
}

function getLabRoot(labId:string) {
  return document.querySelector<HTMLElement>(`[data-active="true"][data-lab="${labId}"]`);
}

export function MobileWorkspaceNav({ labId }: { labId: string }) {
  const [shortcuts, setShortcuts] = useState<Shortcut[]>([]);

  useEffect(() => {
    const root = getLabRoot(labId);
    if (!root) return;
    const narrow = window.matchMedia('(max-width: 1023px)');
    let frame = 0;
    const refresh = () => {
      frame = 0;
      const next = narrow.matches
        ? resolveAnchors(root).map(({id,label}) => ({id,label}))
        : [];
      setShortcuts(previous => previous.length === next.length && previous.every((item,i) => item.id === next[i].id && item.label === next[i].label) ? previous : next);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(refresh);
    };
    const observer = new MutationObserver(records => {
      if (records.some(record => [...record.addedNodes, ...record.removedNodes].some(node => node.nodeType === Node.ELEMENT_NODE))) schedule();
    });
    // Observe component mounts/unmounts (e.g. the spectrum's guided/3D views),
    // not rapidly changing measurement text/values.
    observer.observe(root, {childList:true,subtree:true});
    narrow.addEventListener('change',schedule);
    refresh();
    return () => { observer.disconnect(); narrow.removeEventListener('change',schedule); if(frame) cancelAnimationFrame(frame); };
  },[labId]);

  function jump(id: AnchorId) {
    const root = getLabRoot(labId);
    const anchor = root && resolveAnchors(root).find(item => item.id === id);
    if (!anchor) return;
    const el = anchor.target;
    const go=(target:HTMLElement)=>{
      if(!target.isConnected||!isVisible(target))return;
      const focus=target.matches('h1,h2,h3,h4,button,summary,canvas')?target:target.querySelector<HTMLElement>('h3,h2')??target;
      if(!focus.matches('button,summary,a,input')&&!focus.hasAttribute('tabindex'))focus.setAttribute('tabindex','-1');
      focus.focus({preventScroll:true});
      const header=document.querySelector<HTMLElement>('.workspace-header');
      const headerHeight=header?.getBoundingClientRect().height??0;
      window.scrollTo({top:Math.max(0,focus.getBoundingClientRect().top+window.scrollY-headerHeight-12),behavior:'instant'});
    };
    if(id==='task'){
      if(el.matches('button[aria-label="Лабораторная работа"]')){
        if(el.getAttribute('aria-pressed')!=='true')el.click();
        requestAnimationFrame(()=>requestAnimationFrame(()=>{
          const updated=getLabRoot(labId);
          const target=updated&&resolveAnchors(updated).find(item=>item.id==='task')?.target;
          if(target)go(target);
        }));
        return;
      }
      if(el.matches('summary[data-workspace-theory]')){
        const details=el.closest('details'); if(details)details.open=true;
      }
      go(el); return;
    }
    // The stand shortcut targets the shared action strip, not a canvas
    // underneath it. Collapse optional help only on an explicit stand jump.
    if(id==='bench'){
      const expanded=el.querySelector<HTMLButtonElement>('[data-workspace-guidance-toggle][aria-expanded="true"]');
      if(expanded){expanded.click();requestAnimationFrame(()=>requestAnimationFrame(()=>go(el)));return;}
      go(el);return;
    }
    const card=el.closest<HTMLElement>('[data-workspace-advanced]');
    const reveal=card&&!isVisible(el);
    if(reveal)card.dispatchEvent(new CustomEvent(WORKSPACE_REVEAL_EVENT,{bubbles:true,detail:card.dataset.workspaceAdvanced}));
    if(reveal)requestAnimationFrame(()=>requestAnimationFrame(()=>go(el)));else go(el);
  }

  if (shortcuts.length < 2) return null;
  return (
    <nav data-lab-nav aria-label="Быстрые переходы по опыту" className="fizlab-mobile-nav fixed inset-x-0 bottom-0 z-30 border-t border-slate-300 bg-white/95 backdrop-blur-md lg:hidden">
      <div className="mx-auto grid max-w-lg auto-cols-fr grid-flow-col gap-1 px-2 py-1.5">
        {shortcuts.map(({id,label})=>{
          const Icon=icons[id];
          return <button key={id} type="button" onClick={()=>jump(id)} aria-label={`Перейти: ${label}`} className="flex min-h-11 min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg px-1 text-[11px] font-semibold leading-tight text-slate-800 hover:bg-sky-50 hover:text-sky-800">
            <Icon aria-hidden="true" className="h-[17px] w-[17px] shrink-0 text-sky-700"/>
            <span>{label}</span>
          </button>;
        })}
      </div>
    </nav>
  );
}
