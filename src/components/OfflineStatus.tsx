import { useEffect,useState } from 'react';
import { CheckCircle2, DownloadCloud, AlertCircle } from 'lucide-react';
import './OfflineStatus.css';

type State='checking'|'ready'|'partial'|'unavailable'|'legacy';
/** The status comes from the actual active worker/cache, not from online status. */
export function OfflineStatus(){
  const [state,setState]=useState<State>(()=>'serviceWorker' in navigator?'checking':'unavailable');
  const [online,setOnline]=useState(()=>navigator.onLine);
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    if(!('serviceWorker' in navigator))return;
    let disposed=false,registration:ServiceWorkerRegistration|undefined,timer:number|undefined,request=0;
    const watched=new Map<ServiceWorker,EventListener>();
    const sw=navigator.serviceWorker;
    const publish=(value:State)=>{if(!disposed)setState(value);};
    const inspect=(repair=false)=>{
      clearTimeout(timer);const worker=sw.controller;
      if(!worker){publish(navigator.onLine?'checking':'unavailable');return;}
      const n=++request;
      // Retry can fetch several missing core assets; keep readiness unknown
      // until the worker has rechecked the actual cache contents.
      if(repair)publish('checking');
      const channel=new MessageChannel();
      channel.port1.onmessage=(event:MessageEvent)=>{
        channel.port1.close();if(disposed||request!==n)return;clearTimeout(timer);
        const result=event.data;
        if(result?.type==='fizlab-cache-status')publish(result.core ? result.optionalMissing?'partial':'ready' : 'unavailable');
        else publish('unavailable');
      };
      timer=window.setTimeout(()=>{channel.port1.close();if(request===n)publish(repair?'unavailable':'legacy');},repair?30000:2500);
      try{worker.postMessage({type:repair&&navigator.onLine?'fizlab-cache-retry':'fizlab-cache-status'},[channel.port2]);}catch{channel.port1.close();clearTimeout(timer);publish('unavailable');}
    };
    const watch=(worker:ServiceWorker|null)=>{
      if(!worker||watched.has(worker))return;
      const listener:EventListener=()=>{
        if(worker.state==='redundant'&&!sw.controller)publish('unavailable');
        if(worker.state==='activated')inspect();
      };
      watched.set(worker,listener);worker.addEventListener('statechange',listener);
    };
    const onUpdate=()=>watch(registration?.installing??null);
    const onController=()=>inspect();
    const onOnline=()=>{setOnline(true);setRetry(v=>v+1);};
    const onOffline=()=>{setOnline(false);inspect();};
    sw.addEventListener('controllerchange',onController);window.addEventListener('online',onOnline);window.addEventListener('offline',onOffline);
    void (async()=>{
      try {
        if(sw.controller)inspect();
        // Never start install/repair requests during a disconnected visit.
        registration=navigator.onLine?await sw.register(new URL('sw.js',document.baseURI)):await sw.getRegistration();
        if(disposed)return;
        registration?.addEventListener('updatefound',onUpdate);
        watch(registration?.installing??null);
        if(retry>0 && navigator.onLine && !sw.controller && registration){await registration.update();watch(registration.installing);}
        if(sw.controller)inspect(retry>0);
        else if(!registration?.installing&&!registration?.waiting&&!registration?.active)publish('unavailable');
      }catch{if(!sw.controller)publish('unavailable');else inspect();}
    })();
    return ()=>{disposed=true;clearTimeout(timer);for(const [worker,listener] of watched)worker.removeEventListener('statechange',listener);registration?.removeEventListener('updatefound',onUpdate);sw.removeEventListener('controllerchange',onController);window.removeEventListener('online',onOnline);window.removeEventListener('offline',onOffline);};
  },[retry]);
  const text=state==='ready'?'Готово без интернета':state==='partial'?'Опыты готовы без интернета; не все превью':state==='checking'?'Подготовка офлайн…':state==='legacy'?'Закройте все вкладки для проверки новой версии':'Офлайн ещё не готов';
  const needsRetry=(state==='partial'||state==='unavailable')&&online;
  const Icon=state==='ready'||state==='partial'?CheckCircle2:state==='checking'?DownloadCloud:AlertCircle;
  return <div className="offline-status" data-offline-status={state} role="status" aria-live="polite"><Icon size={16} aria-hidden="true"/><span>{text}</span>{needsRetry&&<button type="button" onClick={()=>setRetry(v=>v+1)}>Повторить</button>}</div>;
}
