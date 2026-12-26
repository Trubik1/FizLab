import { createContext } from 'react';
import type { LabMode } from '../../labs/types';
export const WorkspaceModeContext=createContext<((mode:LabMode)=>void)|null>(null);
export const WORKSPACE_REVEAL_EVENT='fizlab:reveal-section';

export interface WorkspaceTaskInfo {
  goal: string;
  next: string;
  measurement: {label:string; enabled:boolean}|null;
  measurementMessage:string;
  goToTask:()=>void;
  goToMeasurement:()=>void;
  recordMeasurement:()=>void;
}
export const WorkspaceTaskContext=createContext<WorkspaceTaskInfo|null>(null);
