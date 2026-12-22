import { useState } from 'react';
import { ArrowLeft, FlaskConical } from 'lucide-react';
import { HomeCatalog } from './components/HomeCatalog';
import { LAB_REGISTRY } from './labs/registry';
import { labAudio } from './utils/sound';

export function App() {
  const [activeLabId, setActiveLabId] = useState<string | null>(null);

  const activeLab = activeLabId
    ? LAB_REGISTRY.find((lab) => lab.id === activeLabId) ?? null
    : null;
  const ActiveComponent = activeLab?.component;

  return (
    <div className="min-h-svh w-full overflow-x-hidden bg-[#F1F5F9] text-slate-950">
      {/* Clean High-Contrast Header */}
      <header className="sticky top-0 z-40 border-b border-slate-300/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={() => {
              labAudio.playClick();
              setActiveLabId(null);
            }}
            className="flex items-center gap-3 text-left transition hover:opacity-85"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-700 text-white shadow-xs">
              <FlaskConical className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-extrabold tracking-tight text-slate-950">
                ФизЛаб
              </h1>
              <p className="text-xs font-medium text-slate-700">
                {activeLab
                  ? `${activeLab.category} • ${activeLab.grade}`
                  : 'Виртуальная лаборатория по физике'}
              </p>
            </div>
          </button>

          {activeLab && (
            <button
              type="button"
              onClick={() => {
                labAudio.playClick();
                setActiveLabId(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-900 transition hover:border-sky-600 hover:bg-sky-50 hover:text-sky-800"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              К списку опытов
            </button>
          )}
        </div>
      </header>

      {/* Main Content: Home Catalog OR Active Lab */}
      <main className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6">
        {ActiveComponent ? (
          <ActiveComponent />
        ) : (
          <HomeCatalog onSelectLab={(id) => setActiveLabId(id)} />
        )}
      </main>
    </div>
  );
}

export default App;
