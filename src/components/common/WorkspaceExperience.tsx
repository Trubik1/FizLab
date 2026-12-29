import { useLayoutEffect, useRef, useState, type PropsWithChildren } from 'react';
import { ChevronDown, ChartNoAxesCombined, ClipboardList, Calculator } from 'lucide-react';
import type { LabMode } from '../../labs/types';
import { WorkspaceModeContext, WorkspaceTaskContext, WORKSPACE_REVEAL_EVENT } from './workspaceMode';
import { shouldConfirmMeasurementClear } from './protectMeasurements';

export type AdvancedKind = 'chart' | 'measurements' | 'formulas';
type Group = { kind: AdvancedKind; ids: string[] };
type OpenGroups = Record<AdvancedKind, boolean>;


type TaskSnapshot = {goal:string; next:string; measurement:{label:string;enabled:boolean}|null};
const blankTask:TaskSnapshot={goal:'',next:'',measurement:null};
const taskTarget=(root:HTMLElement) => root.querySelector<HTMLElement>('[data-workspace-task]') ??
  [...root.querySelectorAll<HTMLElement>('h3')].find(h=>/^Лабораторная работа(?:\s*№\s*\d+)?$/i.test((h.textContent??'').trim()))?.closest<HTMLElement>('.rounded-2xl, section, article');
const measurementTarget=(root:HTMLElement) => [...root.querySelectorAll<HTMLButtonElement>('button:not([data-workspace-record-proxy])')].find(b=>
  /^(В таблицу|Записать замер|Записать пару|Записать угол)$/i.test((b.textContent??'').trim())&&
  b.offsetWidth>0&&b.offsetHeight>0&&!b.closest('section:has(>.workspace-toolbar),.workspace-toolbar'));
const focusSection=(element:HTMLElement|null|undefined)=>{
  if(!element)return;
  const heading=element.matches('h3')?element:element.querySelector<HTMLElement>('h3')??element;
  if(!heading.hasAttribute('tabindex'))heading.tabIndex=-1;
  heading.focus({preventScroll:true});
  const header=document.querySelector<HTMLElement>('.workspace-header');
  window.scrollTo({top:Math.max(0,heading.getBoundingClientRect().top+window.scrollY-(header?.clientHeight??64)-10),behavior:'instant'});
};
const kinds: AdvancedKind[] = ['chart','measurements','formulas'];
const labels: Record<AdvancedKind,string> = {chart:'График',measurements:'Замеры',formulas:'Формулы и пояснения'};
const icons = {chart:ChartNoAxesCombined,measurements:ClipboardList,formulas:Calculator};

function classify(card: HTMLElement, heading: HTMLElement): AdvancedKind | null {
  const title=(heading.textContent ?? '').trim();
  if (card.querySelector('[data-fizlab-chart]') || /график|диаграмма|осциллограмма|зависимость|профиль интенсивности|проверка закона малюса|энергетический баланс|сравнение моментов|баланс кинетической|трение скольжения|вольт-амперная|кривая распада|нормальная дисперсия|точки замеров/i.test(title)) return 'chart';
  if (/^таблица\s|^журнал\s|^результаты измерений/i.test(title)) return 'measurements';
  if (card.hasAttribute('data-workspace-formulas') || /^расч[её]т по формулам|^состояния цикла|^почему образуется спектр/i.test(title)) return 'formulas';
  return null;
}

function sectionCandidates(root:HTMLElement): Map<HTMLElement,AdvancedKind> {
  const scene=root.querySelector('canvas');
  const sections=new Map<HTMLElement,AdvancedKind>();
  for (const heading of root.querySelectorAll<HTMLElement>('h3')) {
    const card=heading.closest<HTMLElement>('.rounded-2xl, section, article, .rounded-xl');
    // Do not collapse the installation, a primary input panel, or an active reticle.
    if (!card || card === root || !root.contains(card) || (scene && card.contains(scene)) ||
        card.querySelector('[data-lab-heading], input[type="range"]')) continue;
    const kind=classify(card,heading);
    if (kind) sections.set(card,kind);
  }
  return sections;
}

/**
 * The simulation tree is never moved/unmounted by disclosure. Mark only known
 * secondary cards, hide them with CSS, and preserve the existing React state.
 */
export function WorkspaceExperience({children,labId}:PropsWithChildren<{labId:string}>) {
  const root=useRef<HTMLDivElement>(null);
  const known=useRef(new Set<HTMLElement>());
  const nextId=useRef(0);
  const [mode,setMode]=useState<LabMode>('free');
  const [open,setOpen]=useState<OpenGroups>({chart:false,measurements:false,formulas:false});
  const [groups,setGroups]=useState<Group[]>([]);

  useLayoutEffect(()=>{
    const host=root.current;
    if(!host) return;
    let frame=0;
    const scan=()=>{
      frame=0;
      const candidates=sectionCandidates(host);
      const next=new Set(candidates.keys());
      for(const node of known.current) if(!next.has(node)) node.removeAttribute('data-workspace-advanced');
      for(const [card,kind] of candidates) {
        card.dataset.workspaceAdvanced=kind;
        if(!card.id) card.id=`workspace-${labId}-advanced-${nextId.current++}`;
      }
      known.current=next;
      const found=kinds.map(kind=>({kind,ids:[...candidates].filter(([,candidate])=>candidate===kind).map(([card])=>card.id)})).filter(group=>group.ids.length>0);
      setGroups(previous=>JSON.stringify(previous)===JSON.stringify(found)?previous:found);
    };
    const observer=new MutationObserver(records=>{
      if(records.some(record=>[...record.addedNodes,...record.removedNodes].some(node=>node.nodeType===Node.ELEMENT_NODE))&&!frame)frame=requestAnimationFrame(scan);
    });
    observer.observe(host,{childList:true,subtree:true});
    const reveal=(event:Event)=>{
      const kind=(event as CustomEvent<AdvancedKind>).detail;
      if(kinds.includes(kind))setOpen(prev=>prev[kind]?prev:{...prev,[kind]:true});
    };
    host.addEventListener(WORKSPACE_REVEAL_EVENT,reveal);
    scan();
    return ()=>{
      observer.disconnect();
      host.removeEventListener(WORKSPACE_REVEAL_EVENT,reveal);
      if(frame) cancelAnimationFrame(frame);
      for(const node of known.current)node.removeAttribute('data-workspace-advanced');
      known.current.clear();
    };
  },[labId]);

  const [task,setTask]=useState<TaskSnapshot>(blankTask);
  const [measurementMessage,setMeasurementMessage]=useState('');
  useLayoutEffect(()=>{
    const host=root.current;
    if(!host||mode!=='labwork'){setTask(blankTask);setMeasurementMessage('');return;}
    let frame=0;
    const scan=()=>{
      frame=0;
      const panel=taskTarget(host);
      const paragraph=panel?.querySelector('p')?.textContent?.trim()??'';
      const goal=panel?.dataset.workspaceGoal??paragraph.replace(/^Цель(?: работы)?\s*:\s*/i,'');
      const next=panel?.dataset.workspaceNext??panel?.querySelector('ol li')?.textContent?.trim()??'';
      const button=measurementTarget(host);
      const measurement=button?{label:(button.textContent??'').trim()==='В таблицу'?'Записать замер':(button.textContent??'').trim(), enabled:!button.disabled}:null;
      const snapshot={goal,next,measurement};
      setTask(prev=>JSON.stringify(prev)===JSON.stringify(snapshot)?prev:snapshot);
    };
    const observer=new MutationObserver(records=>{
      if(!frame&&records.some(record=>record.type==='attributes' || [...record.addedNodes,...record.removedNodes].some(n=>n.nodeType===Node.ELEMENT_NODE)))frame=requestAnimationFrame(scan);
    });
    observer.observe(host,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled','data-workspace-next','data-workspace-goal']});
    scan();
    return()=>{observer.disconnect();if(frame)cancelAnimationFrame(frame);};
  },[labId,mode]);
  const taskInfo={
    ...task,
    measurementMessage,
    goToTask:()=>root.current&&focusSection(taskTarget(root.current)),
    goToMeasurement:()=>{
      const b=root.current&&measurementTarget(root.current);
      focusSection(b?.closest<HTMLElement>('.rounded-2xl, section, article')??b);
    },
    recordMeasurement:()=>{
      const b=root.current&&measurementTarget(root.current);
      if(!b||b.disabled)return;
      // The record control can live beside a reticle, with its table in a
      // separate section (e.g. Young). Compare rows across the active lab.
      const readings=()=>[...root.current?.querySelectorAll('tr[data-measurement-row]')??[]].map(row=>row.textContent).join('\n');
      const before=readings();
      b.click();
      requestAnimationFrame(()=>requestAnimationFrame(()=>{
        const after=readings();
        setMeasurementMessage(after&&after!==before?'Замер добавлен в таблицу.':'Проверьте запись в таблице.');
      }));
    },
  };
  function toggle(kind:AdvancedKind) {
    const willOpen=!open[kind];
    setOpen(previous=>({...previous,[kind]:!previous[kind]}));
    if(willOpen) requestAnimationFrame(()=>requestAnimationFrame(()=>{
      const card=root.current?.querySelector<HTMLElement>(`[data-workspace-advanced="${kind}"]`);
      const heading=card?.querySelector<HTMLElement>('h3') ?? card;
      if(!heading) return;
      heading.tabIndex=-1;
      heading.focus({preventScroll:true});
      const header=document.querySelector<HTMLElement>('.workspace-header');
      window.scrollTo({top:Math.max(0,heading.getBoundingClientRect().top+window.scrollY-(header?.clientHeight??64)-12),behavior:'instant'});
    }));
  }

  return (
    <WorkspaceModeContext.Provider value={setMode}>
      <WorkspaceTaskContext.Provider value={taskInfo}>
      <div ref={root} className="workspace-experience" onClickCapture={event=>{
        const target=event.target;
        if(!(target instanceof Element))return;
        const button=target.closest<HTMLButtonElement>('button');
        if(!button||button.disabled)return;
        const label=button.getAttribute('aria-label')??button.textContent??'';
        if(shouldConfirmMeasurementClear(event.currentTarget,label)&&!window.confirm('Очистить записанные замеры? Это действие нельзя отменить.')){event.preventDefault();event.stopPropagation();}
      }} data-experiment-mode={mode} data-show-chart={open.chart} data-show-measurements={open.measurements} data-show-formulas={open.formulas}>
        {children}
      </div>
      {mode==='free' && groups.length>0 && <section className="workspace-advanced-summary" aria-label="Дополнительные возможности">
        <p>Дополнительно <span>Для расчётов и измерений</span></p>
        <div className="workspace-advanced-buttons">
          {groups.map(({kind,ids})=>{
            const Icon=icons[kind];
            return <button key={kind} type="button" aria-expanded={open[kind]} aria-controls={ids.join(' ')} onClick={()=>toggle(kind)}>
              <Icon size={16} aria-hidden="true"/>{labels[kind]}<ChevronDown size={16} aria-hidden="true" className={open[kind]?'rotate-180':''}/>
            </button>;
          })}
        </div>
        <p className="workspace-advanced-note">В режиме «Лабораторная работа» все необходимые разделы открыты.</p>
      </section>}
    </WorkspaceTaskContext.Provider>
    </WorkspaceModeContext.Provider>
  );
}
