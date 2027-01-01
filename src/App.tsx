import { Activity, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, Volume2, VolumeX, Menu, X, Search, ChevronRight } from 'lucide-react';
import { SelfCheck } from './components/SelfCheck';
import { labTheory } from './labs/theory';
import { matchesCatalogSearch } from './components/catalogSearch';
import './Workspace.css';
import { HomeCatalog } from './components/HomeCatalog';
import { WorkDraftProvider } from './components/common/LabWorkPanel';
import { MobileWorkspaceNav } from './components/common/MobileWorkspaceNav';
import { WorkspaceExperience } from './components/common/WorkspaceExperience';
import { LabReportButton } from './components/common/LabReport';
import { DraftStorageWarning } from './components/DraftStorageWarning';
import { labStartTips } from './components/common/labStartTips';
import { LAB_REGISTRY } from './labs/registry';
import { labAudio } from './utils/sound';

const readRoute = (): string | null => {
  const match = /^#(?:lab\/)?([a-z-]+)(?:\?.*)?$/.exec(window.location.hash);
  const id = match?.[1] === 'prism' ? 'dispersion' : match?.[1];
  return id && LAB_REGISTRY.some(lab => lab.id === id && lab.component) ? id : null;
};

export function App() {
  const [route, setRoute] = useState(() => {
    const active = readRoute();
    return {active, visited: active ? [active] : []};
  });
  const [soundEnabled, setSoundEnabled] = useState(() => {
    try { return window.localStorage.getItem('fizlab-sound') !== 'off'; }
    catch { return labAudio.isEnabled(); }
  });
  useEffect(() => { labAudio.setEnabled(soundEnabled); }, [soundEnabled]);
  const toggleSound = (): void => {
    const enabled = !soundEnabled;
    labAudio.setEnabled(enabled);
    setSoundEnabled(enabled);
    try { window.localStorage.setItem('fizlab-sound', enabled ? 'on' : 'off'); } catch { /* optional preference */ }
  };
  const menu = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState('');
  const activeLabId = route.active;
  const activeLab = LAB_REGISTRY.find(lab => lab.id === activeLabId);
  const activeRef = useRef(activeLabId);
  const catalogScroll = useRef(0);
  const lastCatalogCard = useRef<string | null>(null);
  const mainRef = useRef<HTMLElement>(null);
  const routeChanged = useRef(false);

  const applyRoute = (id: string | null): void => {
    if (activeRef.current === id) return;
    menu.current?.close();
    if (activeRef.current === null && id !== null) {
      catalogScroll.current = window.scrollY;
      lastCatalogCard.current = id;
    }
    activeRef.current = id;
    routeChanged.current = true;
    setRoute(prev => ({active:id, visited:id !== null && !prev.visited.includes(id) ? [...prev.visited,id] : prev.visited}));
  };

  useEffect(() => {
    const restore = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';
    const onHistory = () => applyRoute(readRoute());
    window.addEventListener('popstate',onHistory);
    window.addEventListener('hashchange',onHistory);
    return () => {
      window.history.scrollRestoration = restore;
      window.removeEventListener('popstate',onHistory);
      window.removeEventListener('hashchange',onHistory);
    };
  }, []);

  useLayoutEffect(() => {
    if (!routeChanged.current && activeLabId === null) return;
    if (activeLabId !== null) {
      window.scrollTo(0,0);
      // A direct URL load does not need programmatic focus (which draws a
      // keyboard outline over the heading on phones). Route changes still
      // focus the new title for keyboard and assistive-technology navigation.
      if(routeChanged.current)mainRef.current?.querySelector<HTMLElement>(`[data-lab="${activeLabId}"][data-active="true"] [data-workspace-heading]`)?.focus({preventScroll:true});
    } else {
      window.scrollTo(0,catalogScroll.current);
      // Restore the card that actually opened the catalog visit, not the
      // last experiment visited from the sidebar. Direct URLs have no prior
      // catalog position: focus and show the experiment list instead.
      const card = lastCatalogCard.current ? mainRef.current?.querySelector<HTMLButtonElement>(`[data-catalog-card="${lastCatalogCard.current}"]`) : undefined;
      const target=card??mainRef.current?.querySelector<HTMLElement>('[data-catalog-heading]');
      target?.focus({preventScroll:true});
      target?.scrollIntoView({block:card?'nearest':'start',behavior:'instant'});
    }
    routeChanged.current = false;
  }, [activeLabId]);

  const openLab = (id:string): void => {
    if (!LAB_REGISTRY.some(lab => lab.id===id && lab.component)) return;
    if (activeRef.current===id) return;
    window.history.pushState({fizlabFromCatalog:activeRef.current===null},'',`#lab/${id}`);
    applyRoute(id);
  };

  const openCatalog = (): void => {
    if (activeRef.current===null) return;
    labAudio.playClick();
    if (window.history.state?.fizlabFromCatalog) {
      window.history.back();
    } else {
      const url=new URL(window.location.href);
      url.hash='';
      window.history.pushState({fizlabFromCatalog:false},'',url);
      applyRoute(null);
    }
  };

  useEffect(() => {
    document.title = activeLab ? `${activeLab.title} · ФизЛаб` : 'ФизЛаб · Виртуальная лаборатория по физике';
  }, [activeLab]);
  const categories = [...new Set(LAB_REGISTRY.map(l=>l.category))];
  const visibleLabs = LAB_REGISTRY.filter(l=>l.component && matchesCatalogSearch(query,[l.title,l.shortTitle,l.subtitle,l.category,l.grade]));

  return (
    <div className={activeLab ? "workspace overflow-x-clip" : "min-h-svh w-full overflow-x-clip"}>
      {activeLab && <header className="workspace-header">
        <button type="button" className="workspace-brand" aria-label="ФизЛаб — к каталогу опытов" onClick={openCatalog}>
          <strong>ФизЛаб</strong>
        </button>
        <button type="button" className="workspace-catalog-link" aria-label="К списку опытов" onClick={openCatalog}><ArrowLeft size={17} aria-hidden="true"/> <span>Каталог</span></button>
        <button type="button" className="workspace-sound" aria-label={soundEnabled ? 'Выключить звук' : 'Включить звук'} onClick={toggleSound}>{soundEnabled ? <Volume2 size={20}/> : <VolumeX size={20}/>}</button>
        <LabReportButton key={activeLab.id} meta={{id:activeLab.id,title:activeLab.title,grade:activeLab.grade,category:activeLab.category,subtitle:activeLab.subtitle}}/>
        <button type="button" className="workspace-menu-button" aria-haspopup="dialog" aria-controls="experiment-sidebar" onClick={()=>menu.current?.showModal()}><Menu size={18}/>Опыты</button>
      </header>}
      {activeLab && <dialog ref={menu} id="experiment-sidebar" className="workspace-sidebar" aria-labelledby="experiment-list-title" onClick={e=>{if(e.target===e.currentTarget) menu.current?.close()}} onClose={()=>setQuery('')}>
        <div className="workspace-sidebar-top">
          <div className="workspace-menu-title"><h2 id="experiment-list-title">Опыты</h2><button aria-label="Закрыть меню" onClick={()=>menu.current?.close()}><X size={20}/></button></div>
          <label className="workspace-search"><Search size={17} aria-hidden="true"/><input type="search" aria-label="Поиск опытов" placeholder="Найти опыт" value={query} onChange={e=>setQuery(e.target.value)}/></label>
        </div>
        <nav className="workspace-nav" aria-labelledby="experiment-list-title">
          {categories.map(category => {
            const group=visibleLabs.filter(l=>l.category===category); if(!group.length)return null;
            return <details key={category} className="workspace-nav-group" open={Boolean(query.trim()) || category===activeLab.category}><summary>{category}<ChevronRight size={14}/></summary><ul>
              {group.map(l=><li key={l.id}><a href={`#lab/${l.id}`} aria-current={l.id===activeLab.id?'page':undefined} onClick={e=>{if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();menu.current?.close();openLab(l.id)}}>{l.title}{l.id===activeLab.id&&<ChevronRight size={16}/>}</a></li>)}
            </ul></details>;
          })}
          {!visibleLabs.length && <p className="workspace-empty" role="status">Ничего не найдено</p>}
        </nav>
      </dialog>}
      <DraftStorageWarning/>
      <main ref={mainRef} className={activeLab ? "workspace-main" : ""}>
        <Activity mode={activeLabId===null?'visible':'hidden'}>
          <div data-catalog><HomeCatalog onSelectLab={openLab}/></div>
        </Activity>
        {route.visited.map(id=>{
          const lab=LAB_REGISTRY.find(l=>l.id===id);
          const Component=lab?.component;
          const theory=labTheory[id];
          return Component && lab && (
            <div key={id} data-lab={id} data-active={activeLabId===id} hidden={activeLabId!==id}>
              <Activity mode={activeLabId===id?'visible':'hidden'}>
                <header className="workspace-title">
                  <div><p className="workspace-context">{lab.category}<span aria-hidden="true">/</span>{lab.grade}</p><h1 tabIndex={-1} data-workspace-heading>{lab.title}</h1><p className="workspace-start-tip"><strong>Попробуйте:</strong> {labStartTips[id] ?? "Измените параметр и проследите за показаниями прибора."}</p></div>
                </header>
                <WorkDraftProvider labId={id}><WorkspaceExperience labId={id}><Component /></WorkspaceExperience></WorkDraftProvider>
                {theory && <details className="workspace-theory">
                  <summary data-workspace-theory>Теория и задание</summary><div className="workspace-theory-content"><div><h2>Как это работает</h2><p>{theory.concept}</p></div><div><h2>Проверьте на стенде</h2><p>{theory.tryIt}</p></div></div><SelfCheck labId={id}/>
                </details>}
              </Activity>
            </div>
          );
        })}
      </main>
      {activeLabId && <MobileWorkspaceNav key={activeLabId} labId={activeLabId}/>}
    </div>
  );
}
export default App;
