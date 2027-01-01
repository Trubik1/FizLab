import { useSyncExternalStore } from 'react';
import { AlertTriangle } from 'lucide-react';
import { getDraftStorageProblem, subscribeDraftStorageProblem } from '../utils/savedLabStorage';
import './DraftStorageWarning.css';

export function DraftStorageWarning(){
  const problem=useSyncExternalStore(subscribeDraftStorageProblem,getDraftStorageProblem,getDraftStorageProblem);
  if(!problem)return null;
  return <aside className="draft-storage-warning" data-storage-problem={problem} role="alert">
    <AlertTriangle size={18} aria-hidden="true"/>
    <span><strong>{problem==='unsaved'?'Не удалось сохранить параметры или замеры.':'Локальное хранилище недоступно.'}</strong> До обновления страницы сохраните текущие замеры в CSV или отчёт в PDF. При конфликте с другой вкладкой сохранённый журнал остаётся без изменений: после экспорта обновите страницу, чтобы его открыть.</span>
  </aside>;
}
