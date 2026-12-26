import { Suspense, useEffect, useRef, useState } from 'react';
import { SelfCheck } from './components/SelfCheck';
import { BookOpen, Bookmark, Activity, Atom, ChevronRight, FlaskConical, Menu, Search, Thermometer, Waves, X, Zap } from 'lucide-react';
import { labTheory } from './labs/theory';
import { LAB_REGISTRY } from './labs/registry';
import type { LabCategory } from './labs/types';
import { labAudio } from './utils/sound';
import { HomeCatalog } from './components/HomeCatalog';
import './Workspace.css';

const labs = LAB_REGISTRY.filter((lab) => lab.component);
const categories = [...new Set(labs.map((lab) => lab.category))];

const categoryIcons = {
  'Механика и статика': Activity,
  'Электричество и магнетизм': Zap,
  'Термодинамика и МКТ': Thermometer,
  'Оптика и волны': Waves,
  'Кванты, ядро и астрономия': Atom,
};

const categoryNames: Record<LabCategory, string> = {
  'Механика и статика': 'Механика',
  'Электричество и магнетизм': 'Электричество',
  'Термодинамика и МКТ': 'Термодинамика',
  'Оптика и волны': 'Оптика и волны',
  'Кванты, ядро и астрономия': 'Кванты и астрономия',
};

function readActiveLab() {
  return labs.find((lab) => lab.id === window.location.hash.slice(1).split('?')[0]);
}

function normalizeSearch(value: string) {
  return value.toLocaleLowerCase('ru').replaceAll('ё', 'е');
}

export function App() {
  const [activeLab, setActiveLab] = useState(readActiveLab);
  const [route, setRoute] = useState(window.location.hash);
  const [query, setQuery] = useState('');
  const menu = useRef<HTMLDialogElement>(null);
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem('physlab.favorites') ?? '[]');
      return labs.filter(lab => Array.isArray(saved) && saved.includes(lab.id)).map(lab => lab.id);
    } catch { return []; }
  });
  function toggleFavorite(id:string) {
    const next = favorites.includes(id) ? favorites.filter(item=>item!==id) : [...favorites,id];
    setFavorites(next);
    try { localStorage.setItem('physlab.favorites', JSON.stringify(next)); } catch { /* Private browsing */ }
  }
  const details = useRef<HTMLDetailsElement>(null);
  const workspace = useRef<HTMLElement>(null);


  useEffect(() => {
    function syncLocation() {
      setActiveLab(readActiveLab());
      setRoute(window.location.hash);
      menu.current?.close();
    }

    window.addEventListener('hashchange', syncLocation);
    return () => window.removeEventListener('hashchange', syncLocation);
  }, []);

  useEffect(() => {
    document.title = activeLab ? `${activeLab.title} · ФизЛаб` : 'ФизЛаб · Виртуальная лаборатория по физике';
    if (!activeLab && window.location.hash === '#topics') {
      document.getElementById('topics')?.scrollIntoView();
      return;
    }
    window.scrollTo({top:0,behavior:'instant'});

  }, [activeLab, route]);

  if (!activeLab) {
    return <HomeCatalog favorites={favorites} toggleFavorite={toggleFavorite} onSelectLab={(id) => { window.location.hash = id; }} />;
  }

  const terms = normalizeSearch(query).trim().split(/\s+/);
  const visibleLabs = labs.filter((lab) => {
    const keywords = normalizeSearch(`${lab.title} ${lab.subtitle} ${lab.category} ${lab.grade}`);
    return terms.every((term) => keywords.includes(term));
  });
  const ActiveComponent = activeLab.component!;
  const theory = labTheory[activeLab.id];


  return (
    <div className="workspace">
      <header className="workspace-header">
        <a className="workspace-brand" href="./" aria-label="ФизЛаб — на главную">
          <span className="workspace-logo"><FlaskConical size={21} aria-hidden="true" /></span>
          <div>
            <strong>ФизЛаб</strong>
            <span>Виртуальная лаборатория</span>
          </div>
        </a>
        <a href="#topics" className="workspace-catalog-link">Каталог</a>
        <button
          className="workspace-menu-button"
          type="button"
          aria-haspopup="dialog"
          aria-controls="experiment-sidebar"
          onClick={() => menu.current?.showModal()}
        >
          <Menu size={18} aria-hidden="true" />
          Опыты
        </button>
      </header>

      <dialog
        ref={menu}
        id="experiment-sidebar"
        className="workspace-sidebar"
        aria-labelledby="experiment-list-title"
        onClick={event => { if (event.target === event.currentTarget) menu.current?.close(); }}
        onClose={() => setQuery('')}
      >
        <div className="workspace-sidebar-top">
          <div className="workspace-menu-title">
            <h2 id="experiment-list-title">Опыты</h2>
            <button aria-label="Закрыть меню" onClick={() => menu.current?.close()}><X size={20}/></button>
          </div>
          <label className="workspace-search">
            <Search size={17} aria-hidden="true" />
            <input
              type="search"
              aria-label="Поиск опытов"
              placeholder="Найти опыт"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
        </div>
        <nav className="workspace-nav" aria-labelledby="experiment-list-title">
          {categories.map((category) => {
            const group = visibleLabs.filter((lab) => lab.category === category);
            if (group.length === 0) return null;
            const CategoryIcon = categoryIcons[category];

            return (
              <details key={category} className="workspace-nav-group" open={Boolean(query.trim()) || category===activeLab.category}>
                <summary><CategoryIcon size={15} aria-hidden="true" />{categoryNames[category]}<ChevronRight size={13}/></summary>
                <ul>
                  {group.map((lab) => (
                    <li key={lab.id}>
                      <a
                        href={`#${lab.id}`}
                        aria-current={lab.id === activeLab.id ? 'page' : undefined}
                        onClick={(event) => {
                          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                          labAudio.playClick();
                          menu.current?.close();
                          workspace.current?.focus({ preventScroll: true });
                        }}
                      >
                        {lab.title}
                        {lab.id === activeLab.id && <ChevronRight size={16} aria-hidden="true" />}
                      </a>
                    </li>
                  ))}
                </ul>
              </details>
            );
          })}
          {visibleLabs.length === 0 && <p className="workspace-empty" role="status">Ничего не найдено</p>}
        </nav>
      </dialog>

      <main className="workspace-main" ref={workspace} tabIndex={-1}>
        <header className="workspace-title">
          <div>
            <p className="workspace-context">{activeLab.category}<span aria-hidden="true">/</span>{activeLab.grade}</p>
            <h1>{activeLab.title}</h1>

          </div>
          <div className="workspace-actions">
            <button className="workspace-theory-link" onClick={()=>{
              if (!details.current) return;
              details.current.open = true;
              details.current.querySelector('summary')?.focus({preventScroll:true});
              details.current.scrollIntoView({block:'start'});
            }}><BookOpen size={16}/>Теория и задание</button>
            <button aria-label={favorites.includes(activeLab.id)?'Убрать из избранного':'В избранное'} aria-pressed={favorites.includes(activeLab.id)} onClick={()=>toggleFavorite(activeLab.id)}>
              <Bookmark size={17} fill={favorites.includes(activeLab.id)?'currentColor':'none'}/>
            </button>
          </div>
        </header>
        <Suspense key={route} fallback={<p role="status" className="min-h-80">Загружаем стенд…</p>}>
          <ActiveComponent />
        </Suspense>
        {theory && (
          <details ref={details} key={`theory-${route}`} className="workspace-theory">
            <summary>Теория и задание</summary>
            <div className="workspace-theory-content">
              <div>
                <h2>Как это работает</h2>
                <p>{theory.concept}</p>
              </div>
              <div>
                <h2>Проверьте на стенде</h2>
                <p>{theory.tryIt}</p>
              </div>
            </div>
            <SelfCheck labId={activeLab.id}/>
          </details>
        )}
      </main>
    </div>
  );
}

export default App;
