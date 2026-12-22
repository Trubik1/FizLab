# ФизЛаб — Руководство по проекту (Handoff для ChatGPT)

## 1. Общая информация и стек
- **Назначение:** Оффлайн-веб-приложение интерактивных виртуальных лабораторных работ по физике и астрономии (9–11 классы).
- **Стек:** React 19 + TypeScript + Vite 8 + Tailwind CSS v4 (`@tailwindcss/vite`) + HTML5 Canvas (60 FPS) + `lucide-react` + Web Audio API (`src/utils/sound.ts`).
- **Ограничения:**
  - 100% на клиенте, без бэкенда, аккаунтов и внешних API/CDN-шрифтов.
  - Строгая типизация TypeScript (`verbatimModuleSyntax: true`, без `any`).
  - После любых правок обязательно проверять:
    - `npm.cmd run build` (`tsc -b && vite build`)
    - `npm.cmd run lint` (`oxlint`, должно быть 0 ошибок и 0 предупреждений)
  - В Windows PowerShell 5.1 при блокировке `npm.ps1` использовать `npm.cmd`.

## 2. Что уже сделано и структура проекта
```text
src/
├── App.tsx                       # Шапка (логотип, кнопка «К списку опытов») и переключение Главная / Лабораторная
├── index.css                     # Tailwind CSS v4 + базовые стили
├── utils/
│   └── sound.ts                  # Синтез звуков через Web Audio API (без аудиофайлов)
├── components/
│   ├── HomeCatalog.tsx           # Главная страница: поиск, фильтр по классам, 5 тематических разделов
│   ├── HeroBackgroundCanvas.tsx  # Анимация волн и орбиты на фоне главного баннера
│   └── common/
│       ├── LabWorkspaceToolbar.tsx # Панель опытов: «Свободный опыт» / «Лабораторная работа», пресеты, скорость, пауза, сброс
│       ├── LiveFormulaCard.tsx     # Карточка формул с живой подстановкой текущих значений
│       ├── LabWorkPanel.tsx        # Пошаговый чеклист, ввод ответа, расчёт Δабс и ε (%)
│       └── LiveChartCanvas.tsx     # Универсальный адаптивный Canvas-график (waveform, scatter-line, energy-bars)
├── physics/                      # Чистые физические модели (без React и Canvas)
│   ├── archimedes.ts, hooke.ts, pendulum.ts, collisions.ts, incline.ts, lever.ts
│   ├── circuits.ts, gasLaws.ts, humidity.ts, heatEngine.ts, capacitor.ts
│   └── optics.ts, refraction.ts, diffraction.ts, generator.ts, photoelectric.ts, spectra.ts, radioactiveDecay.ts, astronomy.ts, eclipses.ts
└── labs/
    ├── types.ts                  # Типы LabModuleMeta, LabCategory, LabMode, LabPreset
    ├── registry.ts               # Единый реестр всех 20 модулей (LAB_REGISTRY)
    └── <labId>/                  # 20 папок лабораторных работ (Canvas + Lab UI)
```

## 3. Принятые решения по дизайну и UX (важно не сломать)
- **Палитра Clean EdTech:** светлый фон `#F1F5F9`, белые карточки `#FFFFFF` с чёткими границами, высокий контраст текста (`text-slate-950`, `text-slate-800`, `text-slate-700` — не использовать бледный серый текст на белом), акценты — `sky-700` / `sky-600`, `emerald-600`, `red-600`. Без фиолетового и тёмных «неоновых» тем.
- **Чистота интерфейса:**
  - На главной странице и в шапке **нет** лишних бейджей («Школьная программа РБ», «ТехноИнтеллект», «60 FPS», сквозная нумерация `№1..20` на карточках, кнопка отключения звука).
  - В заголовках графиков с формулами не использовать CSS `uppercase`, чтобы не искажать символы (`N(t)`, `|Uст|`, `ν`, `T²(a³)`).
  - На Canvas подписи векторов и приборов должны быть разнесены и не перекрывать объекты, линейки и значения.

## 4. Как добавить или изменить лабораторную работу
1. Вынести расчётную модель в чистый TypeScript в `src/physics/<id>.ts`.
2. Создать UI и Canvas-стенд в `src/labs/<id>/`, используя общие компоненты `LabWorkspaceToolbar`, `LiveFormulaCard`, `LabWorkPanel`, `LiveChartCanvas`.
3. Зарегистрировать модуль в `src/labs/registry.ts` (`LAB_REGISTRY`).
4. Проверить `npm.cmd run build` и `npm.cmd run lint`, а также визуально в браузере на `http://localhost:5173/`.

## 5. Известная мелочь для проверки
- В `src/labs/hooke/HookeCanvas.tsx` при текущей геометрии стоит перепроверить видимость текстовых подписей `Fтяж` / `Fупр` на плашках рядом со стрелками (сами стрелки и скобка `Δx` отображаются).
