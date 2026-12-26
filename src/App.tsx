import { Activity, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, FlaskConical, Volume2, VolumeX } from 'lucide-react';
import { HomeCatalog } from './components/HomeCatalog';
import { WorkDraftProvider } from './components/common/LabWorkPanel';
import { MobileWorkspaceNav } from './components/common/MobileWorkspaceNav';
import { LAB_REGISTRY } from './labs/registry';
import { labAudio } from './utils/sound';

const readRoute = (): string | null => {
  const match = /^#lab\/([a-z-]+)$/.exec(window.location.hash);
  return match && LAB_REGISTRY.some(lab => lab.id === match[1] && lab.component) ? match[1] : null;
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
  const activeLabId = route.active;
  const activeLab = LAB_REGISTRY.find(lab => lab.id === activeLabId);
  const activeRef = useRef(activeLabId);
  const catalogScroll = useRef(0);
  const lastOpened = useRef<string | null>(activeLabId);
  const mainRef = useRef<HTMLElement>(null);
  const routeChanged = useRef(false);

  const applyRoute = (id: string | null): void => {
    if (activeRef.current === id) return;
    if (activeRef.current === null && id !== null) catalogScroll.current = window.scrollY;
    if (id !== null) lastOpened.current = id;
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
      mainRef.current?.querySelector<HTMLElement>('[data-lab][data-active="true"] [data-lab-heading]')?.focus({preventScroll:true});
    } else {
      window.scrollTo(0,catalogScroll.current);
      const card = mainRef.current?.querySelector<HTMLButtonElement>(`[data-catalog-card="${lastOpened.current ?? ''}"]`);
      (card ?? mainRef.current?.querySelector<HTMLElement>('[data-catalog-heading]'))?.focus({preventScroll:true});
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

  return (
    <div className="min-h-svh w-full overflow-x-clip bg-[#F1F5F9] text-slate-950">
      <header className="sticky top-0 z-40 border-b border-slate-300/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-2 sm:px-6 sm:py-3">
          <button type="button" aria-label="ФизЛаб — к каталогу опытов" onClick={openCatalog} className="flex min-h-11 min-w-0 items-center gap-2 text-left transition hover:opacity-85 sm:gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-700 text-white shadow-xs">
              <FlaskConical aria-hidden="true" className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-extrabold tracking-tight text-slate-950">ФизЛаб</h1>
              <p className="text-xs font-medium text-slate-700 max-sm:hidden">Виртуальная лаборатория по физике</p>
            </div>
          </button>
          <div className="flex shrink-0 items-center gap-1.5">
            <button type="button" aria-label={soundEnabled ? 'Выключить звук' : 'Включить звук'} title={soundEnabled ? 'Выключить звук' : 'Включить звук'} onClick={toggleSound} className="inline-flex size-10 items-center justify-center rounded-lg text-slate-700 transition hover:bg-slate-100">
              {soundEnabled ? <Volume2 aria-hidden="true" className="size-5" /> : <VolumeX aria-hidden="true" className="size-5" />}
            </button>
            {activeLab && (
              <button type="button" aria-label="К списку опытов" onClick={openCatalog} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-bold text-slate-900 transition hover:border-sky-600 hover:bg-sky-50 hover:text-sky-800 sm:px-3.5">
                <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
                <span className="sm:hidden">К списку</span><span className="hidden sm:inline">К списку опытов</span>
              </button>
            )}
          </div>
        </div>
      </header>
      <main ref={mainRef} className="mx-auto max-w-[1440px] px-3.5 py-3 sm:px-6 sm:py-5">
        {/* Activity unmounts effects on hide while retaining visited labs' state/DOM. */}
        <Activity mode={activeLabId===null?'visible':'hidden'}>
          <div data-catalog><HomeCatalog onSelectLab={openLab} /></div>
        </Activity>
        {route.visited.map(id=>{
          const Component=LAB_REGISTRY.find(lab=>lab.id===id)?.component;
          return Component && (
            <Activity key={id} mode={activeLabId===id?'visible':'hidden'}>
              <div data-lab={id} data-active={activeLabId===id}>
                <WorkDraftProvider><Component /></WorkDraftProvider>
              </div>
            </Activity>
          );
        })}
      </main>
      {activeLabId && <MobileWorkspaceNav key={activeLabId} labId={activeLabId}/>}
    </div>
  );
}
export default App;
