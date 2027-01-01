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
import { releaseHiddenLabCanvases } from './components/common/workspaceCanvas';
import { LabReportButton } from './components/common/LabReport';
import { DraftStorageWarning } from './components/DraftStorageWarning';
import { labStartTips } from './components/common/labStartTips';
import { LAB_REGISTRY } from './labs/registry';
import { labAudio } from './utils/sound';

type NavigationKind = 'initial' | 'history' | 'experiment' | 'catalog' | 'topics';
type Position = { top: number; focus: HTMLElement | null };
let entryCounter = 0;
const newEntryKey = () => `${Date.now().toString(36)}-${(++entryCounter).toString(36)}`;
const ensureEntry = () => {
  const state = window.history.state;
  if (typeof state?.fizlabEntry === 'string') return state.fizlabEntry as string;
  const key = newEntryKey();
  window.history.replaceState({ ...state, fizlabEntry:key }, '');
  return key;
};

const readRoute = (): string | null => {
  const match = /^#(?:lab\/)?([a-z-]+)(?:\?.*)?$/.exec(window.location.hash);
  const id = match?.[1] === 'prism' ? 'dispersion' : match?.[1];
  return id && LAB_REGISTRY.some(lab => lab.id === id && lab.component) ? id : null;
};

export function App() {
  const [route, setRoute] = useState(() => {
    const active = readRoute();
    return {active, visited: active ? [active] : [], revision:0};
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
  const currentEntry = useRef<string|null>(null);
  const currentHash = useRef(window.location.hash);
  const positions = useRef(new Map<string,Position>());
  const pending = useRef<NavigationKind>('initial');

  function rememberPosition() {
    const key = currentEntry.current;
    if (!key) return;
    const element = document.activeElement;
    const focus = element instanceof HTMLElement && mainRef.current?.contains(element) ? element : null;
    positions.current.set(key,{top:window.scrollY,focus});
  }

  const applyRoute = (id: string | null, kind:NavigationKind) => {
    const hash=window.location.hash;
    const entry=ensureEntry();
    if (kind==='history' && currentEntry.current === entry && currentHash.current === hash && activeRef.current === id) return;
    if(kind==='history')rememberPosition();
    if (activeRef.current !== id) {
      menu.current?.close();
      if (activeRef.current === null && id !== null) {
        catalogScroll.current = positions.current.get(currentEntry.current??'')?.top ?? window.scrollY;
        lastCatalogCard.current = id;
      }
    }
    activeRef.current = id;
    currentEntry.current=entry;
    currentHash.current=hash;
    pending.current=kind;
    setRoute(prev => ({active:id, visited:id !== null && !prev.visited.includes(id) ? [...prev.visited,id] : prev.visited, revision:prev.revision+1}));
  };

  useLayoutEffect(() => {
    currentEntry.current=ensureEntry();
    const restore = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';
    const onHistory = () => applyRoute(readRoute(),'history');
    window.addEventListener('popstate',onHistory);
    window.addEventListener('hashchange',onHistory);
    return () => {
      window.history.scrollRestoration = restore;
      window.removeEventListener('popstate',onHistory);
      window.removeEventListener('hashchange',onHistory);
    };
  }, []);

  useLayoutEffect(() => {
    const kind=pending.current;
    const main=mainRef.current;
    const page=activeLabId===null
      ? main?.querySelector<HTMLElement>('[data-catalog]')
      : main?.querySelector<HTMLElement>(`[data-lab="${activeLabId}"][data-active="true"]`);
    if(!page)return;
    const heading=page.querySelector<HTMLElement>(activeLabId===null?'[data-catalog-heading]':'[data-workspace-heading]');
    const saved=kind==='history' ? positions.current.get(currentEntry.current??'') : undefined;
    if(saved){
      // A history entry is distinct even when revisiting the same experiment.
      // Keep the current measurement state; restore only navigation position.
      window.scrollTo({top:saved.top,behavior:'instant'});
      const top=document.querySelector<HTMLElement>('.workspace-header')?.getBoundingClientRect().bottom??0;
      const bottom=document.querySelector<HTMLElement>('[data-lab-nav]')?.getBoundingClientRect().top??window.innerHeight;
      const inView=(element:HTMLElement|null|undefined)=>{
        if(!element || !page.contains(element) || !element.isConnected || element.matches('[data-lab-heading]'))return false;
        const rect=element.getBoundingClientRect();
        return rect.width>0 && rect.height>0 && rect.bottom>top && rect.top<bottom;
      };
      const card=activeLabId===null && lastCatalogCard.current
        ? page.querySelector<HTMLElement>(`[data-catalog-card="${lastCatalogCard.current}"]`) : null;
      const visibleLabel=[...page.querySelectorAll<HTMLElement>('h1,h2,h3,h4')].find(inView);
      const visibleControl=[...page.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled),summary,[tabindex="0"]')].find(inView);
      const target=inView(saved.focus)?saved.focus:inView(card)?card:visibleLabel??visibleControl??heading;
      if(target){
        if(!target.matches('a,button,input,select,textarea,summary')&&!target.hasAttribute('tabindex'))target.tabIndex=-1;
        target.focus({preventScroll:true});
      }
    } else if(activeLabId!==null){
      window.scrollTo(0,0);
      if(kind!=='initial')heading?.focus({preventScroll:true});
    } else if(kind==='catalog' || (kind==='history' && lastCatalogCard.current)){
      window.scrollTo(0,catalogScroll.current);
      const card = lastCatalogCard.current ? page.querySelector<HTMLButtonElement>(`[data-catalog-card="${lastCatalogCard.current}"]`) : undefined;
      const target=card??heading;
      target?.focus({preventScroll:true});
      target?.scrollIntoView({block:card?'nearest':'start',behavior:'instant'});
    } else if(currentHash.current==='#topics'){
      heading?.focus({preventScroll:true});
      heading?.scrollIntoView({block:'start',behavior:'instant'});
    } else if(kind==='history'){
      window.scrollTo(0,0);
      page.querySelector<HTMLElement>('.home-copy a')?.focus({preventScroll:true});
    }
  }, [activeLabId,route.revision]);

  const openLab = (id:string): void => {
    if (!LAB_REGISTRY.some(lab => lab.id===id && lab.component)) return;
    if (activeRef.current===id) return;
    rememberPosition();
    window.history.pushState({fizlabEntry:newEntryKey(),fizlabFromCatalog:activeRef.current===null},'',`#lab/${id}`);
    applyRoute(id,'experiment');
  };

  const openTopics = ():void => {
    if(activeRef.current!==null)return;
    if(window.location.hash!=='#topics'){
      rememberPosition();
      window.history.pushState({fizlabEntry:newEntryKey()},'','#topics');
    }
    applyRoute(null,'topics');
  };

  const openCatalog = (): void => {
    if (activeRef.current===null) return;
    labAudio.playClick();
    if (window.history.state?.fizlabFromCatalog) {
      window.history.back();
    } else {
      rememberPosition();
      window.history.pushState({fizlabEntry:newEntryKey()},'','#topics');
      applyRoute(null,'catalog');
    }
  };

  useEffect(() => {
    // Activity has disconnected the previous stand's drawing effects.
    // Free its canvas backing stores without unmounting model state or drafts.
    if(mainRef.current)releaseHiddenLabCanvases(mainRef.current);
  },[activeLabId]);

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
          <div data-catalog><HomeCatalog onSelectLab={openLab} onShowTopics={openTopics}/></div>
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
