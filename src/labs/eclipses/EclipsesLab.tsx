import React, { useEffect, useState } from 'react';
import { LunarScene } from './LunarScene';
import { Moon } from 'lucide-react';
import { LabWorkPanel } from '../../components/common/LabWorkPanel';
import { LabWorkspaceToolbar } from '../../components/common/LabWorkspaceToolbar';
import { LiveFormulaCard } from '../../components/common/LiveFormulaCard';
import { computeEclipse } from '../../physics/eclipses';
import { labAudio } from '../../utils/sound';
import type { LabMode, LabPreset } from '../types';

const ECLIPSE_PRESETS: LabPreset[] = [
  {
    id: 'total',
    label: 'Полное затмение',
    description: 'Новолуние, θL=0.28° > θS=0.266°, смещение δ=0°',
  },
  {
    id: 'annular',
    label: 'Кольцеобразное',
    description: 'Луна дальше от Земли (θL=0.24° < θS=0.266°): видно огненное кольцо',
  },
  {
    id: 'partial', label: 'Частичное', description: 'Луна закрывает часть солнечного диска',
  },
  {
    id: 'full-moon',
    label: 'Полнолуние (180°)',
    description: 'Освещённость диска Луны 100%',
  },
];

export const EclipsesLab: React.FC = () => {
  const [mode, setMode] = useState<LabMode>('free');
  const [phaseDeg, setPhaseDeg] = useState<number>(60);
  const [eclipse,setEclipse] = useState(false);
  const [playing,setPlaying] = useState(false);
  const [moonRadiusDeg, setMoonRadiusDeg] = useState<number>(0.28);
  const [sunRadiusDeg] = useState<number>(0.266);
  const [offsetDeg, setOffsetDeg] = useState<number>(0);
  const [showLabels, setShowLabels] = useState<boolean>(true);

  const res = computeEclipse({ phaseDeg, moonRadiusDeg, sunRadiusDeg, offsetDeg });

  useEffect(()=>{
    if(!playing || eclipse) return;
    const id=window.setInterval(()=>setPhaseDeg(d=>(d+1)%360),55);
    return ()=>window.clearInterval(id);
  },[playing,eclipse]);

  function setPosition(deg:number) {
    setPlaying(false);
    setPhaseDeg(deg);
  }

  function switchView(solar:boolean) {
    setPlaying(false);
    setEclipse(solar);
    setPhaseDeg(solar?0:60);
    if(!solar) setMode('free');
  }

  const handleApplyPreset = (presetId: string): void => {
    labAudio.playClick();
    switchView(presetId!=='full-moon');
    if (presetId === 'partial') {
      setMoonRadiusDeg(0.28);
      setOffsetDeg(0.22);
    } else if (presetId === 'total') {
      setPhaseDeg(0);
      setMoonRadiusDeg(0.28);
      setOffsetDeg(0);
    } else if (presetId === 'annular') {
      setPhaseDeg(0);
      setMoonRadiusDeg(0.24);
      setOffsetDeg(0);
    } else if (presetId === 'full-moon') {
      setPhaseDeg(180);
      setOffsetDeg(0.4);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <div className="flex flex-col gap-4 lg:col-span-7 xl:col-span-8">
        <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <LabWorkspaceToolbar
            overlayLabel="Подписи"
            mode={mode}
            onChangeMode={(m) => {
              labAudio.playClick();
              if(m==='labwork') switchView(true);
              setMode(m);
            }}
            presets={eclipse ? ECLIPSE_PRESETS.slice(0,3) : []}
            onApplyPreset={handleApplyPreset}
            showVectors={showLabels}
            onToggleVectors={() => setShowLabels((v) => !v)}
            onReset={() => {switchView(eclipse);setMoonRadiusDeg(0.28);setOffsetDeg(0);setShowLabels(true)}}
          />

          <div className="flex gap-2 bg-[#080f21] px-4 pt-4 text-sm">
            {['Фазы Луны','Солнечное затмение'].map((name,i)=><button key={name} aria-pressed={eclipse===Boolean(i)}
              onClick={()=>switchView(Boolean(i))} className="cursor-pointer rounded-xl px-3 py-2 font-semibold text-slate-300 aria-pressed:bg-[#35486b] aria-pressed:text-white">{name}</button>)}
          </div>
          <LunarScene deg={phaseDeg} setDeg={setPosition} labels={showLabels} eclipse={eclipse}
            moon={moonRadiusDeg} sun={sunRadiusDeg} offset={offsetDeg} setOffset={setOffsetDeg} caption={res.eclipseLabel}/>
          <div className="bg-indigo-50 p-4 text-sm leading-relaxed text-indigo-950">
            {eclipse ? <>
              <strong>Сдвиньте Луну вправо.</strong> {res.eclipseType==='total'?'Луна закрыла весь солнечный диск. Уменьшите её видимый размер, чтобы увидеть кольцо.':
                res.eclipseType==='annular'?'Луна выглядит меньше Солнца. По краям остаётся яркое кольцо.':
                res.eclipseType==='partial'?'Диски перекрываются лишь частично. Ещё немного сдвиньте Луну, чтобы открыть Солнце.':
                'Диски разошлись. Из-за наклона лунной орбиты в большинство новолуний Луна проходит выше или ниже Солнца.'}
            </> : <>
              <strong>Проведите Луной по орбите.</strong> Солнце справа освещает половину Луны. С Земли мы видим разную часть этой половины. Серп возникает из-за угла обзора. Земная тень появляется на Луне только при лунном затмении.
              <p className="mt-1 text-xs text-slate-600">Размеры условные. Вид Луны показан для Северного полушария.</p>
            </>}
          </div>
          {!eclipse && <div className="flex flex-wrap gap-2 p-4">
            {['Новолуние','Первая четверть','Полнолуние','Последняя четверть'].map((label,i)=>
              <button key={label} className="cursor-pointer rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold aria-pressed:bg-indigo-100 aria-pressed:text-indigo-800" aria-pressed={phaseDeg%360===90*i} onClick={()=>setPosition(90*i)}>{label}</button>)}
          </div>}
        </section>
      </div>

      <aside className="flex flex-col gap-4 lg:col-span-5 xl:col-span-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-900">
            <Moon className="h-4 w-4 text-sky-600" />
            {eclipse?'Видимые размеры и смещение':'Положение на орбите'}
          </h3>
          <div className="space-y-3 text-xs">
            {!eclipse ? <div>
              <div className="mb-1 flex justify-between font-semibold">
                <span>Путь от новолуния</span>
                <span className="font-mono-tech text-sky-700">{phaseDeg}°</span>
              </div>
              <input
                type="range"
                min={0}
                max={360}
                aria-label="Путь от новолуния" step={1}
                value={phaseDeg}
                onChange={(e) => setPosition(Number(e.target.value))}
                className="w-full accent-sky-600"
              />
              <button className="mt-4 w-full cursor-pointer rounded-xl bg-indigo-600 py-3 text-sm font-semibold text-white" onClick={()=>setPlaying(!playing)}>{playing?'Пауза':'Запустить смену фаз'}</button>
              <p className="mt-3 text-sm text-slate-600">Примерно {(phaseDeg/360*29.53).toFixed(1)} суток после новолуния. Полный цикл занимает около 29,5 суток.</p>
            </div> : <>
            <div>
              <div className="mb-1 flex justify-between font-semibold">
                <span>Угловой радиус Луны θL (°)</span>
                <span className="font-mono-tech text-slate-800">{moonRadiusDeg.toFixed(3)}°</span>
              </div>
              <input
                type="range"
                aria-label="Угловой радиус Луны" min={0.23}
                max={0.29}
                step={0.005}
                value={moonRadiusDeg}
                onChange={(e) => setMoonRadiusDeg(Number(e.target.value))}
                className="w-full accent-sky-600"
              />
            </div>
            <div>
              <div className="mb-1 flex justify-between font-semibold">
                <span>Смещение центров δ (°)</span>
                <span className="font-mono-tech text-emerald-700">{offsetDeg.toFixed(3)}°</span>
              </div>
              <input
                type="range"
                min={0}
                max={0.6}
                aria-label="Смещение центров" step={0.001}
                value={offsetDeg}
                onChange={(e) => setOffsetDeg(Number(e.target.value))}
                className="w-full accent-emerald-600"
              />
            </div>
            <p className="leading-relaxed text-slate-600">Угловой радиус Солнца — 0,266°. Чем ближе Луна к Земле, тем больше её видимый радиус.</p>
            </>}
          </div>
        </div>

        {mode === 'free' ? (
          <LiveFormulaCard
            items={eclipse ? [
              {
                label: 'Порог касания дисков',
                symbolic: 'δконт = θL + θS',
                substituted: `${moonRadiusDeg.toFixed(3)} + ${sunRadiusDeg.toFixed(3)}`,
                result: `${res.contactThresholdDeg.toFixed(3)}°`,
                accentClass: 'text-emerald-600',
              },
            ] : [
              {
                label: 'Освещённая доля диска',
                symbolic: 'F = (1 − cos φ) / 2',
                substituted: `(1 − cos(${phaseDeg}°)) / 2`,
                result: `${(res.illuminatedFraction * 100).toFixed(1)}%`,
                accentClass: 'text-sky-700',
              },
            ]}
          />
        ) : (
          <LabWorkPanel
            goal="Определить порог углового смещения δконт, при котором начинается частичное солнечное затмение."
            steps={[
              'Установите радиус Луны 0,280° и смещение 0°.',
              'Увеличивайте смещение δ до момента исчезновения контакта дисков.',
              'Вычислите сумму угловых радиусов θL + θS и проверьте ответ.',
            ]}
            targetLabel="Порог контакта δконт"
            targetUnit="°"
            referenceValue={res.contactThresholdDeg}
            tolerancePercent={4}
            hintText="Сложите видимые угловые радиусы Луны и Солнца."
          />
        )}
      </aside>
    </div>
  );
};
