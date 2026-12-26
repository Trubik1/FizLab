import React, { useState } from 'react';
import {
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
import { HeroBackgroundCanvas } from './HeroBackgroundCanvas';
import { matchesCatalogSearch } from './catalogSearch';

interface HomeCatalogProps {
  onSelectLab: (labId: string) => void;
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
    description: 'Линзы, преломление, дифракция, поляризация, интерференция и дисперсия',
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

export const HomeCatalog: React.FC<HomeCatalogProps> = ({ onSelectLab }) => {
  const [gradeFilter, setGradeFilter] = useState<GradeFilter>('Все');
  const [search, setSearch] = useState<string>('');
  const [categoryFilter,setCategoryFilter]=useState<LabCategory | ''>('');

  const readyCount = LAB_REGISTRY.filter(lab => lab.status === 'ready').length;
  const countForm = new Intl.PluralRules('ru').select(readyCount);
  const label = countForm === 'one' ? 'опыт' : countForm === 'few' ? 'опыта' : 'опытов';
  const filteredLabs = LAB_REGISTRY.filter(lab =>
    lab.status === 'ready' &&
    (gradeFilter === 'Все' || lab.grade === gradeFilter) &&
    (!categoryFilter || lab.category === categoryFilter) &&
    matchesCatalogSearch(search,[lab.title,lab.shortTitle,lab.subtitle,lab.category,lab.grade,lab.id])
  );
  const filtered=gradeFilter !== 'Все' || search !== '' || categoryFilter !== '';
  const resetFilters=()=>{setGradeFilter('Все');setSearch('');setCategoryFilter('');};

  const handleOpen = (lab: LabModuleMeta): void => {
    labAudio.playClick();
    onSelectLab(lab.id);
  };

  return (
    <div className="space-y-5 pb-10 sm:space-y-8">
      {/* Clean Hero with Subtle Live Physics Background */}
      <section className="relative overflow-hidden rounded-2xl border border-slate-300/80 bg-white p-4 shadow-xs sm:p-8">
        <HeroBackgroundCanvas />

        <div className="relative z-10 max-w-2xl">
          <h2 tabIndex={-1} data-catalog-heading className="text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">
            Виртуальные лабораторные работы по физике
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-700">
            {readyCount} {label} для 9–11 классов: управляйте приборами, снимайте показания и проверяйте расчёты.
          </p>
        </div>

        {/* Filter & Search Bar */}
        <div className="relative z-10 mt-3 flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-200 pt-3 sm:mt-6 sm:gap-3 sm:pt-4">
          <div role="group" aria-label="Фильтр по классу" className="grid w-full grid-cols-4 gap-1.5 sm:flex sm:w-auto sm:flex-wrap sm:gap-2">
            {(['Все', '9 класс', '10 класс', '11 класс'] as GradeFilter[]).map((g) => (
              <button
                key={g}
                type="button"
                aria-pressed={gradeFilter === g}
                onClick={() => {
                  labAudio.playClick();
                  setGradeFilter(g);
                }}
                className={`min-h-10 min-w-0 rounded-lg px-1 py-1.5 text-xs font-bold transition sm:px-3 ${
                  gradeFilter === g
                    ? 'bg-sky-700 text-white shadow-xs'
                    : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                }`}
              >
                {g}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:flex-1 sm:min-w-56">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-600" />
            <input
              type="text"
              aria-label="Поиск эксперимента"
              placeholder="Найти эксперимент..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white min-h-11 py-2 pr-3 pl-9 text-sm font-medium text-slate-900 placeholder:text-slate-500 focus:border-sky-600 focus:outline-none"
            />
          </div>
          <label className="flex w-full items-center gap-2 sm:w-auto">
            <span className="sr-only">Раздел физики</span>
            <select aria-label="Раздел физики" value={categoryFilter} onChange={event=>setCategoryFilter(event.target.value as LabCategory | '')} className="min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 sm:max-w-64">
              <option value="">Все разделы</option>
              {CATEGORIES.map(category=><option key={category.name} value={category.name}>{category.name}</option>)}
            </select>
          </label>
          {filtered && (
            <div className="flex w-full items-center justify-between gap-2 sm:mt-1">
              <p role="status" aria-live="polite" className="text-xs font-medium text-slate-700">Найдено: {filteredLabs.length} из {readyCount}</p>
              <button type="button" onClick={resetFilters} className="min-h-9 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100">
                Сбросить фильтры
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Grouped Sections by Physics Topic */}
      {CATEGORIES.map((cat) => {
        const items = filteredLabs.filter((lab) => lab.category === cat.name);
        if (items.length === 0) return null;
        const Icon = cat.icon;

        return (
          <section key={cat.name} className="space-y-3 sm:space-y-4">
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

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
              {items.map((lab) => (
                <button
                  key={lab.id}
                  data-catalog-card={lab.id}
                  type="button"
                  onClick={() => handleOpen(lab)}
                  className="group flex flex-col justify-between rounded-xl sm:rounded-2xl border border-slate-300/90 bg-white p-3.5 sm:p-5 text-left shadow-xs transition hover:-translate-y-0.5 hover:border-sky-600 hover:shadow-md"
                >
                  <div>
                    <div className="mb-1.5 flex items-center justify-between sm:mb-3">
                      <span className="rounded-md bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold text-sky-800">
                        {lab.grade}
                      </span>
                      <span aria-hidden="true" className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-700 sm:hidden">Открыть <ArrowRight className="size-3.5"/></span>
                    </div>
                    <h4 className="text-sm font-bold text-slate-950 group-hover:text-sky-700">
                      {lab.title}
                    </h4>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
                      {lab.subtitle}
                    </p>
                  </div>

                  <div className="mt-4 hidden items-center justify-between border-t border-slate-200 pt-3 text-xs font-bold text-sky-700 sm:flex">
                    <span>Открыть стенд</span>
                    <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-1" />
                  </div>
                </button>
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
  );
};
