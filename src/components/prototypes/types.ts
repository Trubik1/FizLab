import type { MeasurementRecord, SpringDemoParams } from '../../physics/springDemo';
import type { LabNavItem } from '../../types/theme';
import type { LiveTelemetry } from '../DemoCanvas';

export interface PrototypeProps {
  labs: LabNavItem[];
  activeLabId: string;
  onSelectLab: (lab: LabNavItem) => void;
  labNotice: string | null;
  params: SpringDemoParams;
  amplitudeCm: number;
  timeScale: number;
  isPaused: boolean;
  onChangeMassGrams: (grams: number) => void;
  onChangeStiffness: (k: number) => void;
  onChangeAmplitudeCm: (cm: number) => void;
  onChangeTimeScale: (scale: number) => void;
  onTogglePause: () => void;
  showVectors: boolean;
  onToggleVectors: () => void;
  pluckSignal: number;
  resetSignal: number;
  onPluck: () => void;
  onReset: () => void;
  telemetry: LiveTelemetry;
  samples: number[];
  onTelemetry: (data: LiveTelemetry, sampleCm: number) => void;
  records: MeasurementRecord[];
  onAddRecord: () => void;
  onDeleteRecord: (id: number) => void;
  onClearRecords: () => void;
}
