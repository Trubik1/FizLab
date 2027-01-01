import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  X,
  ArrowRight,
  Atom,
  Eye,
  Flame,
  Scale,
  Search,
  Zap,
} from 'lucide-react';
import { LAB_REGISTRY } from '../labs/registry';
import type { LabCategory, LabModuleMeta } from '../labs/types';
import { labAudio } from '../utils/sound';
import { PrismScene } from './PrismScene';
import './Home.css';
import './Catalog.css';
import { LabPreview } from './LabPreview';
import { matchesCatalogSearch } from './catalogSearch';

interface HomeCatalogProps {
  onSelectLab: (labId: string) => void;
  onShowTopics: () => void;
}

const CATEGORIES: {
  name: LabCategory;
  icon: React.ComponentType<{ className?: string }>;
  accentBg: string;
  accentText: string;
  description: string;
}[] = [
  {
    name: 'Механика и статика',
    icon: Scale,
    accentBg: 'bg-sky-50 border-sky-200',
    accentText: 'text-sky-700',
    description: 'Силы, колебания, законы сохранения, трение и равновесие',
  },
  {
    name: 'Электричество и магнетизм',
    icon: Zap,
    accentBg: 'bg-emerald-50 border-emerald-200',
    accentText: 'text-emerald-700',
    description: 'Цепи постоянного тока, конденсаторы и электромагнитная индукция',
  },
  {
    name: 'Термодинамика и МКТ',
    icon: Flame,
    accentBg: 'bg-amber-50 border-amber-200',
    accentText: 'text-amber-800',
    description: 'Газовые законы, точка росы и циклы тепловых машин',
  },
  {
    name: 'Оптика и волны',
    icon: Eye,
    accentBg: 'bg-cyan-50 border-cyan-200',
    accentText: 'text-cyan-800',
    description: 'Линзы, преломление и дисперсия света, дифракция и интерференция волн',
  },
  {
    name: 'Кванты, ядро и астрономия',
    icon: Atom,
    accentBg: 'bg-slate-100 border-slate-300',
    accentText: 'text-slate-800',
    description: 'Фотоэффект, спектры, ядерный распад, орбиты и затмения',
  },
];

type GradeFilter = 'Все' | '9 класс' | '10 класс' | '11 класс';

export const HomeCatalog: React.FC<HomeCatalogProps> = ({ onSelectLab, onShowTopics }) => {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [gradeFilter, setGradeFilter] = useState<GradeFilter>('Все');
  const [search, setSearch] = useState<string>('');

  const [category, setCategory] = useState<LabCategory | 'Все'>('Все');
  const clearFilters = () => { setGradeFilter('Все'); setSearch(''); setCategory('Все'); };
  const hasFilters = Boolean(search || gradeFilter !== 'Все' || category !== 'Все');
  const resetFromResults = () => {
    clearFilters();
    // The reset button unmounts. Leave keyboard users at the newly restored filters.
    headingRef.current?.focus();
  };
  const filteredLabs = LAB_REGISTRY.filter(lab =>
    lab.component && (gradeFilter === 'Все' || lab.grade === gradeFilter) &&
    (category === 'Все' || lab.category === category) &&
    matchesCatalogSearch(search, [lab.title, lab.shortTitle, lab.subtitle, lab.category, lab.grade])
  );

  const handleOpen = (lab: LabModuleMeta): void => {
    labAudio.playClick();
    onSelectLab(lab.id);
  };

  return (
    <div className="home-catalog">
      <section className="home-intro">
        <header className="home-head"><div className="home-brand">ФизЛаб</div></header>
        <div className="home-split">
          <div className="home-copy">
            <h1>Виртуальная<br/>лаборатория<br/><em>по физике</em></h1>
            <p>Меняйте условия опыта и сразу смотрите, как меняются движение, силы и свет. Сверяйте расчёты с показаниями приборов.</p>
            <a href="#topics" onClick={event=>{
              if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
              event.preventDefault();
              clearFilters();
              onShowTopics();
            }}>Выбрать опыт <ArrowDown size={19}/></a>
          </div>
          <PrismScene/>
        </div>
      </section>
      <div className="catalog-content mx-auto max-w-[1440px] space-y-8 px-[6%] pt-12 pb-16">
        <section>
          <h2 id="topics" data-catalog-heading ref={headingRef} tabIndex={-1} className="text-3xl font-extrabold tracking-tight">Опыты по темам</h2>
          {/* Filter & Search Bar */}
          <div className="catalog-filters relative z-10 mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
            <div className="flex flex-wrap gap-2">
              {(['Все', '9 класс', '10 класс', '11 класс'] as GradeFilter[]).map((g) => (
                <button
                  key={g}
                  aria-pressed={gradeFilter === g}
                  type="button"
                  onClick={() => {
                    labAudio.playClick();
                    setGradeFilter(g);
                  }}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                    gradeFilter === g
                      ? 'bg-sky-700 text-white shadow-xs'
                      : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>

            <label className="flex items-center gap-2 text-sm"><span>Раздел</span><select aria-label="Раздел физики" value={category} onChange={e=>setCategory(e.target.value as LabCategory | "Все")} className="rounded-lg border border-slate-300 p-2"><option value="Все">Все разделы</option>{CATEGORIES.map(c=><option key={c.name}>{c.name}</option>)}</select></label>
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-600" />
              <input
                type="search"
                aria-label="Найти эксперимент"
                placeholder="Найти эксперимент…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white py-2 pr-3 pl-9 text-xs font-medium text-slate-900 placeholder:text-slate-500 focus:border-sky-600 focus:outline-none"
              />
            </div>
          </div>
        </section>

        <div className={hasFilters ? 'flex items-center justify-between gap-2 text-sm' : 'sr-only'}>
          <span role="status">Найдено опытов — {filteredLabs.length}</span>
          {hasFilters && <button type="button" className="flex min-h-11 items-center gap-2 cursor-pointer text-indigo-700" onClick={resetFromResults}><X size={15} aria-hidden="true"/>Сбросить фильтры</button>}
        </div>
        {/* Grouped Sections by Physics Topic */}
        {CATEGORIES.map((cat) => {
          const items = filteredLabs.filter((lab) => lab.category === cat.name);
          if (items.length === 0) return null;
          const Icon = cat.icon;

          return (
            <section key={cat.name} className="catalog-topic space-y-4" data-topic={cat.name}>
              <div className="flex items-center gap-3 px-1">
                <div
                  className={`flex h-9 w-9 items-center justify-center rounded-xl border ${cat.accentBg} ${cat.accentText}`}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-950">{cat.name}</h3>
                  <p className="text-xs font-medium text-slate-700">{cat.description}</p>
                </div>
              </div>

              <div className="catalog-grid">
                {items.map((lab) => (
                  <article className="catalog-item" key={lab.id}>
                  <button
                    type="button"
                    onClick={() => handleOpen(lab)}
                    data-catalog-card={lab.id} className="catalog-card group"
                  >
                    <LabPreview id={lab.id} />
                    <div className="catalog-card-copy">
                      <div className="mb-3 flex items-center justify-between">
                        <span className="rounded-md bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold text-sky-800">
                          {lab.grade}
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-slate-950 group-hover:text-sky-700">
                        {lab.title}
                      </h4>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
                        {lab.subtitle}
                      </p>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-slate-200 pt-3 text-xs font-bold text-sky-700">
                      <span>Открыть стенд</span>
                      <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-1" />
                    </div>
                  </button>
                  </article>
                ))}
              </div>
            </section>
          );
        })}

        {filteredLabs.length === 0 && (
          <div className="rounded-2xl border border-slate-300 bg-white p-8 text-center text-sm font-medium text-slate-700">
            По вашему запросу ничего не найдено.
          </div>
        )}
      </div>
    </div>
  );
};
