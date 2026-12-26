import { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';


// A stylised illustration. The experiment uses the refraction model.
export function PrismScene({ onOpen }: { onOpen: () => void }) {
  const [laser, setLaser] = useState(false);
  return <div className="prism-scene">
    <svg viewBox="0 0 800 560" aria-hidden="true" className="prism-art">
      <defs>
        <linearGradient id="facet" x1="0" y1="0" x2=".8" y2="1">
          <stop stopColor="#e8faff" stopOpacity=".72"/><stop offset=".32" stopColor="#a9bcfa" stopOpacity=".13"/>
          <stop offset=".66" stopColor="#6f85ad" stopOpacity=".06"/><stop offset=".92" stopColor="#d1deff" stopOpacity=".25"/>
          <stop offset="1" stopColor="#c3e4ff" stopOpacity=".46"/>
        </linearGradient>
        <linearGradient id="edge">
          <stop stopColor="#faffff"/><stop offset=".15" stopColor="#7687b0"/><stop offset=".38" stopColor="#dae7ff"/>
          <stop offset=".52" stopColor="#56658a"/><stop offset=".91" stopColor="#7889a8"/><stop offset="1" stopColor="#fff"/>
        </linearGradient>
        <linearGradient id="beam">
          <stop stopColor="white" stopOpacity="0"/><stop offset=".38" stopColor="white" stopOpacity=".9"/><stop offset="1" stopColor="white"/>
        </linearGradient>
        <filter id="bloom" x="-60%" y="-100%" width="220%" height="300%"><feGaussianBlur stdDeviation="10"/></filter>
        <filter id="halo" x="-60%" y="-100%" width="220%" height="300%"><feGaussianBlur stdDeviation="3"/></filter>
        <g id="spectrum-rays">
          {Array.from({length:96},(_,i)=>{
            const k = i / 95;
            return <path key={i} d={`M246 268 L${432+13*k} ${270+23*k} L970 ${346+300*k}`}
              stroke={`hsl(${k*273} 100% 56%)`} strokeWidth={4.5} opacity=".83" fill="none"/>;
          })}
        </g>
        <g id="light-path">
          <path d="M-60 334 L246 268" stroke={laser ? '#ff4047' : 'url(#beam)'} strokeWidth="4"/>
          {laser ? <path d="M246 268 L432 270 L970 346" fill="none" stroke="#ff263f" strokeWidth="4"/> : <use href="#spectrum-rays"/>}
        </g>
      </defs>
      <g fill="none" stroke="#adbeed" opacity=".17">
        <circle cx="336" cy="292" r="233" strokeDasharray="1 7" strokeWidth="2"/>
        <circle cx="336" cy="292" r="213" strokeDasharray="92 30 2 440"/>
        <path d="M336 32v26m0 460v26M88 292h22m450 0h22"/>
      </g>
      <ellipse cx="335" cy="447" rx="220" ry="10" fill="#879cfb" opacity=".22" filter="url(#bloom)"/>
      <g strokeLinejoin="round" stroke="url(#edge)">
        <path d="M144 433L336 107L528 433Z" fill="#172035" strokeWidth="2"/>
        <path d="M144 433L186 404L365 101L336 107Z" fill="url(#facet)"/>
        <path d="M336 107L365 101L548 402L528 433Z" fill="url(#edge)" fillOpacity=".32"/>
        <path d="M186 404L365 101L548 402Z" fill="url(#facet)" opacity=".57"/>
        <path d="M144 433L186 404L548 402L528 433Z" fill="url(#edge)" fillOpacity=".46"/>
        <path d="M172 420L336 135L503 420Z" fill="#0a0e1c" fillOpacity=".47" strokeOpacity=".55"/>
        <path d="M182 415L336 146L494 415Z" fill="none" strokeOpacity=".29" strokeWidth="4"/>
      </g>
      <g className="prism-light">
        <use href="#light-path" filter="url(#bloom)" opacity=".68"/>
        <use href="#light-path" filter="url(#halo)" opacity=".84"/>
        <use href="#light-path" opacity=".92"/>
        <path d="M-60 334 L246 268" stroke={laser ? '#ffaaaa' : 'url(#beam)'} strokeWidth="2"/>
      </g>
      <g stroke="url(#edge)" strokeLinejoin="round">
        <path d="M144 433L336 107L528 433Z" fill="url(#facet)" fillOpacity=".46" strokeWidth="2.5"/>
        <path d="M149 430L336 113L521 430Z" fill="none" strokeWidth="4" opacity=".48"/>
        <path d="M164 426L336 125L510 426Z" fill="none" strokeWidth="1.4"/>
        <path d="M151 431L186 404L205 405L167 432ZM445 430L487 404H508L475 432Z" fill="#fff" opacity=".38"/>
      </g>
      <circle cx="244" cy="268" r="9" fill={laser?'#ff3434':'white'} filter="url(#halo)"/>
    </svg>
    <div className="prism-controls">
      <div role="group" aria-label="Источник света">
        <button aria-pressed={!laser} onClick={()=>setLaser(false)}><i/>Белый свет</button>
        <button aria-pressed={laser} onClick={()=>setLaser(true)}><i/>Лазер</button>
      </div>
      <button type="button" className="prism-open" onClick={onOpen}>Дисперсия света <ArrowUpRight size={16}/></button>
    </div>
  </div>;
}
