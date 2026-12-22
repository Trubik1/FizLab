import type React from 'react';

export type LabMode = 'free' | 'labwork';

export type LabCategory =
  | 'Механика и статика'
  | 'Электричество и магнетизм'
  | 'Термодинамика и МКТ'
  | 'Оптика и волны'
  | 'Кванты, ядро и астрономия';

export interface LabPreset {
  id: string;
  label: string;
  description: string;
}

export interface LabModuleMeta {
  id: string;
  number: number;
  grade: '9 класс' | '10 класс' | '11 класс';
  category: LabCategory;
  title: string;
  shortTitle: string;
  subtitle: string;
  status: 'ready' | 'planned';
  component?: React.ComponentType;
}
