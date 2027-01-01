import { useEffect, useState } from 'react';
import { ChartNoAxesCombined, ClipboardList, FlaskConical, SlidersHorizontal, NotebookPen } from 'lucide-react';
import { WORKSPACE_REVEAL_EVENT } from './workspaceMode';

import { resolveAnchors, isVisible, type Anchor, type AnchorId } from './workspaceAnchors';

type Shortcut = Pick<Anchor, 'id' | 'label'>;

const icons = { bench: FlaskConical, parameters: SlidersHorizontal, chart: ChartNoAxesCombined, work: ClipboardList, task: NotebookPen };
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
