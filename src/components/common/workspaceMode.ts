import { createContext } from 'react';
import type { LabMode } from '../../labs/types';
export const WorkspaceModeContext=createContext<((mode:LabMode)=>void)|null>(null);
export const WORKSPACE_REVEAL_EVENT='fizlab:reveal-section';
