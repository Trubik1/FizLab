import React, { useEffect, useRef, useState } from 'react';
import { Activity, BatteryCharging, Plus, Trash2, X } from 'lucide-react';
import { LabWorkPanel } from '../../components/common/LabWorkPanel';
import { LabWorkspaceToolbar } from '../../components/common/LabWorkspaceToolbar';
import { LiveChartCanvas } from '../../components/common/LiveChartCanvas';
import { LiveFormulaCard } from '../../components/common/LiveFormulaCard';
import { computeCapacitor } from '../../physics/capacitor';
import { labAudio } from '../../utils/sound';
import type { LabMode, LabPreset } from '../types';

interface CapRecord {
  id: number;
  key: string;
  voltage: number;
  charge: number;
  gapMm: number;
  invGap: number;
  capPf: number;
}

let sampleCounter = 0;

const CAP_PRESETS: LabPreset[] = [
  {
    id: 'air',
    label: 'Воздушный (12 В, d=1 мм)',
    description: 'S=200 см², d=1 мм, εᵣ=1 → C ≈ 177 пФ, q ≈ 2.13 нКл',
  },
  {
    id: 'dielectric-isolated',
    label: 'Диэлектрик εᵣ=4 (изолирован)',
    description: 'Заряд q неизменен, напряжение U и энергия W падают в 4 раза',
  },
];

export const CapacitorLab: React.FC = () => {
  const [mode, setMode] = useState<LabMode>('free');
  const [freeArea, setAreaCm2] = useState<number>(200);
  const [freeGap, setGapMm] = useState<number>(1.0);
  const [freeEpsilon, setEpsilonR] = useState<number>(1.0);
  const [freeConnected, setIsConnected] = useState<boolean>(true);
  const [freeVoltage, setSourceVoltageV] = useState<number>(12);
  const [isolatedChargeNc, setIsolatedChargeNc] = useState<number>(2.125);
  const [showField, setShowField] = useState<boolean>(true);
  const [allRecords, setRecords] = useState<CapRecord[]>([]);
  const [labGap, setLabGap] = useState(1);
  const areaCm2=mode==='labwork'?200:freeArea;
  const gapMm=mode==='labwork'?labGap:freeGap;
  const epsilonR=mode==='labwork'?1:freeEpsilon;
  const isConnected=mode==='labwork'?true:freeConnected;
  const sourceVoltageV=mode==='labwork'?12:freeVoltage;
  const seriesKey=mode+':'+areaCm2+':'+epsilonR;
  const records=allRecords.filter(r=>r.key===seriesKey);
  const clearSeries=()=>setRecords(prev=>prev.filter(r=>r.key!==seriesKey));
  const labComplete=[.5,1,2].every(g=>records.some(r=>r.gapMm===g && r.voltage===12));
  const labReference=computeCapacitor({areaCm2:200,gapMm:2,epsilonR:1,isConnected:true,sourceVoltageV:12,isolatedChargeNc:0}).capacitancePf;

  const metrics = computeCapacitor({
    areaCm2,
    gapMm,
    epsilonR,
    isConnected,
    sourceVoltageV,
    isolatedChargeNc,
  });

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const draw = (): void => {
      const rect = container.getBoundingClientRect();
      const width = Math.max(1, Math.floor(rect.width));
      const height = Math.max(350, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Background + grid
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
      const gridStep = 24;
      ctx.lineWidth = 1;
      for (let x = 0; x < width; x += gridStep) {
        ctx.strokeStyle = 'rgba(148,163,184,0.14)';
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = 0; y < height; y += gridStep) {
        ctx.strokeStyle = 'rgba(148,163,184,0.14)';
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      const cx = Math.round(width * 0.5);
      const cy = Math.round(height * 0.5);
      const plateW = Math.max(60, Math.round(Math.min(width - 164, 320) * (.58 + .42 * areaCm2 / 400)));
      const gapPx = Math.round((34 + (gapMm / 3.0) * 86) * Math.min(1.35, Math.max(1, width / 580)));
      const topY = cy - gapPx / 2 - 14;
      const botY = cy + gapPx / 2;

      // Left Circuit: Battery + Switch
      const batX = Math.max(28, cx - plateW / 2 - 90);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2.4;
      // Top wire (with switch)
      ctx.beginPath();
      ctx.moveTo(batX, cy - 10);
      ctx.lineTo(batX, topY + 7);
      ctx.lineTo(cx - plateW / 2 - 24, topY + 7);
      ctx.stroke();
      // Switch blade
      ctx.strokeStyle = isConnected ? '#059669' : '#DC2626';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(cx - plateW / 2 - 24, topY + 7);
      if (isConnected) {
        ctx.lineTo(cx - plateW / 2, topY + 7);
      } else {
        ctx.lineTo(cx - plateW / 2 - 3, topY - 12);
      }
      ctx.stroke();

      // Bottom wire
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(batX, cy + 10);
      ctx.lineTo(batX, botY + 7);
      ctx.lineTo(cx - plateW / 2 - 24, botY + 7);
      ctx.stroke();
      ctx.strokeStyle=isConnected?'#059669':'#dc2626';
      ctx.beginPath();ctx.moveTo(cx - plateW / 2 - 24, botY+7);
      ctx.lineTo(isConnected?cx-plateW/2:cx-plateW/2-3,isConnected?botY+7:botY+26);
      ctx.stroke();

      // Battery symbol
      ctx.strokeStyle = '#DC2626';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(batX - 14, cy - 10);
      ctx.lineTo(batX + 14, cy - 10);
      ctx.stroke();
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(batX - 8, cy + 10);
      ctx.lineTo(batX + 8, cy + 10);
      ctx.stroke();
      ctx.fillStyle = '#0F172A';
      ctx.font = '700 10.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${sourceVoltageV} В`, batX-1, cy + 27);

      // Right Circuit: Voltmeter
      const voltX = Math.min(width - 27, cx + plateW / 2 + 78);
      ctx.strokeStyle = '#64748B';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(cx + plateW / 2, topY + 7);
      ctx.lineTo(voltX, topY + 7);
      ctx.lineTo(voltX, botY + 7);
      ctx.lineTo(cx + plateW / 2, botY + 7);
      ctx.stroke();

      ctx.fillStyle = '#F8FAFC';
      ctx.strokeStyle = '#059669';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(voltX, cy, 21, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#059669';
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('V', voltX, cy - 6);
      ctx.fillStyle = '#0F172A';
      ctx.font = '700 10.5px ui-monospace, Consolas, monospace';
      ctx.fillText(`${metrics.voltageV.toFixed(1)}В`, voltX, cy + 10);

      // Dielectric slab
      if (epsilonR > 1.05) {
        ctx.fillStyle = 'rgba(14, 165, 233, 0.2)';
        ctx.strokeStyle = 'rgba(2, 132, 199, 0.65)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(cx - plateW / 2 + 6, topY + 16, plateW - 12, gapPx - 4, 4);
        ctx.fill();
        ctx.stroke();
      }

      // Electric field arrows E (+ -> -)
      if (showField) {
        const lines = Math.max(1, Math.min(Math.floor(plateW/12), Math.round(1 + 2*Math.log1p(metrics.fieldStrengthVm/2500))));
        ctx.strokeStyle = '#059669';
        ctx.fillStyle = '#059669';
        ctx.lineWidth = 1.5;
        for (let i = 1; i <= lines; i++) {
          const lx = cx - plateW / 2 + (i / (lines + 1)) * plateW;
          ctx.beginPath();
          ctx.moveTo(lx, topY + 16);
          ctx.lineTo(lx, botY - 4);
          ctx.stroke();
          // Arrowhead pointing down
          ctx.beginPath();
          ctx.moveTo(lx, botY - 2);
          ctx.lineTo(lx - 3.5, botY - 9);
          ctx.lineTo(lx + 3.5, botY - 9);
          ctx.closePath();
          ctx.fill();
        }
      }

      // Dielectric label pill drawn AFTER field arrows so arrows don't cut through text
      if (epsilonR > 1.05) {
        const dLabel = width<420 ? `εᵣ = ${epsilonR.toFixed(1)}` : `Диэлектрик εᵣ = ${epsilonR.toFixed(1)}`;
        ctx.font = '700 11px system-ui, sans-serif';
        const dw = ctx.measureText(dLabel).width + 14;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
        ctx.strokeStyle = '#0284C7';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(cx - dw / 2, cy - 10, dw, 20, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#0369A1';
        ctx.textAlign = 'center';
        ctx.fillText(dLabel, cx, cy + 4);
      }

      // Metallic plates with bevel & +/- charges
      const drawPlate = (y: number, fill: string, sign: string): void => {
        ctx.fillStyle = fill;
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(cx - plateW / 2, y, plateW, 14, 3);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 11px ui-monospace, Consolas, monospace';
        ctx.textAlign = 'center';
        const qCount = Math.max(3, Math.min(9, Math.round(metrics.chargeNc * 1.6)));
        for (let i = 1; i <= qCount; i++) {
          const qx = cx - plateW / 2 + (i / (qCount + 1)) * plateW;
          ctx.fillText(sign, qx, y + 10.5);
        }
      };

      drawPlate(topY, '#DC2626', '+');
      drawPlate(botY, '#0284C7', '−');

      // Charge & Gap labels
      ctx.font = '700 11px ui-monospace, Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#DC2626';
      ctx.fillText(`+q = +${metrics.chargeNc.toFixed(2)} нКл`, cx, topY - 10);
      ctx.fillStyle = '#0284C7';
      ctx.fillText(`−q = −${metrics.chargeNc.toFixed(2)} нКл`, cx, botY + 28);

      ctx.fillStyle = isConnected ? '#059669' : '#D97706';
      ctx.font = '700 11.5px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(
        isConnected ? 'Подключён (U = const)' : 'Изолирован (q = const)',
        16,
        24
      );
    };

    draw();
    const obs = new ResizeObserver(draw);
    obs.observe(container);
    return () => obs.disconnect();
  }, [areaCm2, gapMm, epsilonR, isConnected, sourceVoltageV, showField, metrics]);

  const handleToggleConnection = (): void => {
    labAudio.playClick();
    if (mode==='labwork') return;
    if (isConnected) {
      setIsolatedChargeNc(metrics.chargeNc);
      setIsConnected(false);
    } else {
      setIsConnected(true);
    }
  };

  const handleApplyPreset = (presetId: string): void => {
    labAudio.playClick();
    if (mode==='labwork') return;
    if (presetId === 'air') {
      setAreaCm2(200);
      setGapMm(1.0);
      setEpsilonR(1.0);
      setSourceVoltageV(12);
      setIsConnected(true);
    } else if (presetId === 'dielectric-isolated') {
      setAreaCm2(200);
      setGapMm(1.0);
      setSourceVoltageV(12);
      setIsolatedChargeNc(2.125);
      setIsConnected(false);
      setEpsilonR(4.0);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <div className="flex flex-col gap-4 lg:col-span-7 xl:col-span-8">
        <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <LabWorkspaceToolbar
            gradeLabel="10 класс • Электростатика"
            title="8. Плоский конденсатор (ёмкость, поле и энергия)"
            mode={mode}
            onChangeMode={(m) => {
              labAudio.playClick();
              setMode(m);
            }}
            presets={mode==='free'?CAP_PRESETS:[]}
            vectorLabel="Линии поля"
            onApplyPreset={handleApplyPreset}
            showVectors={showField}
            onToggleVectors={() => {
              labAudio.playClick();
              setShowField((v) => !v);
            }}
            onReset={() => {clearSeries(); if (mode==='labwork') setLabGap(1); else handleApplyPreset('air');setShowField(true);}}
          />

          <div ref={containerRef} className="h-[350px] lg:h-[420px]">
            <canvas ref={canvasRef} aria-label="Две обкладки конденсатора, поле и вольтметр" className="block h-full w-full" />
          </div>

          <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50/90 px-4 py-2.5 text-center tabular-nums sm:grid-cols-4">
            <div>
              <div className="text-[11px] font-medium text-slate-500">{mode==='labwork'?'Ёмкость (рассчитать)':'Ёмкость C'}</div>
              <div className="font-mono-tech text-sm font-bold text-sky-700">
                {mode==='labwork'?'?':metrics.capacitancePf.toFixed(1)+' пФ'}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Напряжение U</div>
              <div className="font-mono-tech text-sm font-bold text-emerald-600">
                {metrics.voltageV.toFixed(2)} В
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Заряд q</div>
              <div className="font-mono-tech text-sm font-bold text-red-600">
                {metrics.chargeNc.toFixed(2)} нКл
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">{mode==='labwork'?'Поле E':'Энергия W'}</div>
              <div className="font-mono-tech text-sm font-bold text-slate-800">
                {mode==='labwork'?(metrics.fieldStrengthVm/1000).toFixed(2)+' кВ/м':metrics.energyNj.toFixed(2)+' нДж'}
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2 flex items-center gap-2">
            <Activity className="h-4 w-4 text-sky-600" />
            <h3 className="text-xs font-bold tracking-wide text-slate-800 uppercase">
              {mode==='labwork'?'Измеренный заряд q от 1/d (U = const)':'Зависимость ёмкости C от 1/d'}
            </h3>
          </div>
          <p className="mb-2 text-xs text-slate-600">{mode==='labwork'?'По значениям U и q вычислите C самостоятельно.':'Точки относятся к текущим S и εᵣ. При смене этих параметров открывается другая серия измерений.'}</p>
          <LiveChartCanvas mode="scatter-line"
            points={records.map(r=>({x:r.invGap,y:mode==='labwork'?r.charge:r.capPf}))}
            slope={metrics.capacitancePf * gapMm} showTheory={mode==='free'}
            maxX={3.5}
            maxY={mode==='labwork'?Math.max(1,...records.map(r=>r.charge))*1.08:Math.max(metrics.capacitancePf*gapMm*3.5,...records.map(r=>r.capPf))*1.05}
            xLabel="1/d, мм⁻¹" yLabel={mode==='labwork'?'q, нКл':'C, пФ'}
          />
        </section>
      </div>

      <aside className="flex flex-col gap-4 lg:col-span-5 xl:col-span-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <BatteryCharging className="h-4 w-4 text-sky-600" />
              Параметры конденсатора
            </h3>
            <button
              type="button"
              onClick={handleToggleConnection}
              disabled={mode==='labwork'}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                isConnected
                  ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                  : 'bg-amber-50 text-amber-800 ring-1 ring-amber-200'
              }`}
            >
              {isConnected ? 'Подключён' : 'Изолирован'}
            </button>
          </div>

          <div className="space-y-2.5 text-xs">
            {mode==='labwork' && <p className="rounded-lg bg-slate-50 p-2 text-xs">Для этой работы S=200 см², εᵣ=1, U=12 В закреплены; меняйте только зазор.</p>}
            <div>
              <div className="mb-1 flex justify-between font-semibold">
                <span>Площадь пластин S (см²)</span>
                <span className="font-mono-tech text-sky-700">{areaCm2} см²</span>
              </div>
              <input
                type="range" aria-label="Площадь пластин S, см²" disabled={mode==='labwork'}
                min={100}
                max={400}
                step={25}
                value={areaCm2}
                onChange={(e) => setAreaCm2(Number(e.target.value))}
                className="w-full accent-sky-600"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between font-semibold">
                <span>Зазор d (мм)</span>
                <span className="font-mono-tech text-emerald-700">{gapMm.toFixed(1)} мм</span>
              </div>
              <input
                type="range" aria-label="Зазор d, мм"
                min={0.3}
                max={3.0}
                step={0.1}
                value={gapMm}
                onChange={(e) => (mode==='labwork'?setLabGap:setGapMm)(Number(e.target.value))}
                className="w-full accent-emerald-600"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between font-semibold">
                <span>Диэлектрик εᵣ</span>
                <span className="font-mono-tech text-sky-700">{epsilonR.toFixed(1)}</span>
              </div>
              <input
                type="range" aria-label="Диэлектрическая проницаемость εᵣ" disabled={mode==='labwork'}
                min={1.0}
                max={8.0}
                step={0.5}
                value={epsilonR}
                onChange={(e) => setEpsilonR(Number(e.target.value))}
                className="w-full accent-sky-600"
              />
            </div>

            {isConnected && (
              <div>
                <div className="mb-1 flex justify-between font-semibold">
                  <span>Напряжение U (В)</span>
                  <span className="font-mono-tech text-red-600">{sourceVoltageV} В</span>
                </div>
                <input
                  type="range" aria-label="Напряжение источника U, В" disabled={mode==='labwork'}
                  min={1}
                  max={12}
                  step={1}
                  value={sourceVoltageV}
                  onChange={(e) => setSourceVoltageV(Number(e.target.value))}
                  className="w-full accent-red-600"
                />
              </div>
            )}
          </div>
        </div>

        {mode === 'free' ? (
          <LiveFormulaCard
            items={[
              {
                label: '1. Электроёмкость',
                symbolic: 'C = ε₀ · εᵣ · S / d',
                substituted: `8.85·10⁻¹² · ${epsilonR} · ${(areaCm2 * 1e-4).toFixed(5)} / ${(gapMm * 1e-3).toFixed(4)}`,
                result: `${metrics.capacitancePf.toFixed(1)} пФ`,
                accentClass: 'text-sky-700',
              },
              {
                label: '2. Напряжённость поля',
                symbolic: 'E = U/d (кВ/м при d в мм)',
                substituted: `${metrics.voltageV.toFixed(3)} / ${gapMm.toFixed(3)}`,
                result: `${(metrics.fieldStrengthVm/1000).toFixed(3)} кВ/м`,
                accentClass: 'text-emerald-700',
              },
              {
                label: '3. Энергия поля' ,
                symbolic: 'W = q · U / 2 (q в нКл)',
                substituted: `${metrics.chargeNc.toFixed(4)} · ${metrics.voltageV.toFixed(4)} / 2`,
                result: `${metrics.energyNj.toFixed(2)} нДж`,
                accentClass: 'text-emerald-600',
              },
            ]}
          />
        ) : (
          <LabWorkPanel
            goal="Измерить электроёмкость плоского конденсатора C = q / U при разных зазорах d."
            steps={[
              'В работе заранее установлены U=12 В, S=200 см², εᵣ=1.',
              'Снимите q и U для зазоров d = 0.5, 1.0, 2.0 мм и добавьте в таблицу.',
              'Рассчитайте C = q / U (в пФ) для зазора d = 2,0 мм и проверьте ответ.',
            ]}
            disabledReason={labComplete?undefined:'Добавьте три измерения при d = 0,5; 1,0 и 2,0 мм.'}
            targetLabel="Ёмкость C при d = 2 мм"
            targetUnit="пФ"
            referenceValue={labReference}
            tolerancePercent={5}
            hintText="Разделите заряд q (в нКл) на U (в В) и умножьте на 1000 для перевода в пФ."
          />
        )}

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Таблица замеров</h3>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => {
                  labAudio.playRecord();
                  setRecords((prev) => [
                    {
                      id: ++sampleCounter,
                      key: seriesKey,
                      voltage: metrics.voltageV,
                      charge: metrics.chargeNc,
                      gapMm,
                      invGap: 1 / gapMm,
                      capPf: metrics.capacitancePf,
                    },
                    ...prev.filter(r=>r.key!==seriesKey),
                    ...prev.filter(r=>r.key===seriesKey).filter(r=>r.gapMm!==gapMm || r.voltage!==metrics.voltageV).slice(0,29),
                  ]);
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
              >
                <Plus className="h-3.5 w-3.5" />
                В таблицу
              </button>
              {records.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    labAudio.playClick();
                    clearSeries();
                  }}
                  aria-label="Очистить измерения текущей серии" className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:text-red-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
          <div className="overflow-x-auto"><table className="w-full text-left text-xs tabular-nums">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] text-slate-500">
                <th className="py-1">d, мм</th>
                <th className="py-1">1/d</th>
                <th className="py-1">U, В</th>
                <th className="py-1">q, нКл</th>
                {mode==='free' && <th className="py-1">C, пФ</th>}
                <th className="py-1 text-right">×</th>
              </tr>
            </thead>
            <tbody className="font-mono-tech divide-y divide-slate-100">
              {records.map((r) => (
                <tr key={r.id}>
                  <td className="py-1">{r.gapMm.toFixed(1)}</td>
                  <td className="py-1 text-emerald-600">{r.invGap.toFixed(2)}</td>
                  <td className="py-1">{r.voltage.toFixed(2)}</td>
                  <td className="py-1">{r.charge.toFixed(3)}</td>
                  {mode==='free' && <td className="py-1 font-semibold text-sky-700">{r.capPf.toFixed(1)}</td>}
                  <td className="py-1 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        labAudio.playClick();
                        setRecords((prev) => prev.filter((i) => i.id !== r.id));
                      }}
                      aria-label={"Удалить измерение d="+r.gapMm+" мм"} className="rounded p-1 text-slate-400 hover:text-red-600"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </div>
      </aside>
    </div>
  );
};
