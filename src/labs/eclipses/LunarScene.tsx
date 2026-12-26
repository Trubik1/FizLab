import type { PointerEvent } from 'react';

function phaseName(deg:number) {
  if (deg===0 || deg===360) return 'Новолуние';
  if (deg===90) return 'Первая четверть';
  if (deg===180) return 'Полнолуние';
  if (deg===270) return 'Последняя четверть';
  return deg<90?'Растущий серп':deg<180?'Растущая Луна':deg<270?'Убывающая Луна':'Убывающий серп';
}

function MoonDisc({deg}:{deg:number}) {
  const c=Math.cos(deg*Math.PI/180);
  const r=Math.abs(c)*74;
  return <g transform={deg>180?'scale(-1 1)':undefined}>
    <circle r="74" fill="#273147" stroke="#62708f"/>
    <path fill="url(#moon-face)" d={`M0 -74 A74 74 0 0 1 0 74 A${r} 74 0 0 ${c<0?1:0} 0 -74Z`}/>
    <g fill="#111b30" opacity=".18" transform={deg>180?'scale(-1 1)':undefined}>
      {[[28,-30,20],[-18,16,14],[-36,-32,12],[8,45,9],[43,21,13],[-20,-4,7],[-43,31,6],[15,-12,9],[32,-53,5],[52,-8,7],[-52,-12,8]].map(([x,y,r])=><circle key={x} cx={x} cy={y} r={r}/>)}
    </g>
  </g>;
}

interface SceneProps {
  deg:number;
  setDeg:(deg:number)=>void;
  labels:boolean;
  eclipse:boolean;
  moon:number;
  sun:number;
  offset:number;
  setOffset:(offset:number)=>void;
  caption:string;
}

export function LunarScene({deg,setDeg,labels,eclipse,moon,sun,offset,setOffset,caption}:SceneProps) {
  const theta=deg*Math.PI/180;
  const mx=200+108*Math.cos(theta), my=152-108*Math.sin(theta);
  function move(e:PointerEvent<SVGSVGElement>) {
    const matrix=e.currentTarget.getScreenCTM();
    if (!matrix) return;
    const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
    if (eclipse) setOffset(Math.min(.6,Math.max(0,Math.round((p.x-132)/220*1000)/1000)));
    else if(Math.hypot(p.x-200,p.y-152)>30) setDeg((Math.round(Math.atan2(152-p.y,p.x-200)*180/Math.PI)+360)%360);
  }
  const drag={
    onPointerDown:(e:PointerEvent<SVGSVGElement>)=>{e.currentTarget.setPointerCapture(e.pointerId);move(e)},
    onPointerMove:(e:PointerEvent<SVGSVGElement>)=>{if(e.currentTarget.hasPointerCapture(e.pointerId))move(e)},
  };
  return <div className="overflow-hidden bg-[#080f21] text-white">
    <svg width="0" height="0" aria-hidden="true">
      <defs>
        <radialGradient id="moon-face" cx=".65" cy=".35" r=".72"><stop stopColor="#fffdf3"/><stop offset=".8" stopColor="#c5ccde"/><stop offset="1" stopColor="#8793ae"/></radialGradient>
        <radialGradient id="sun-face"><stop stopColor="#fffde8"/><stop offset=".72" stopColor="#ffdb6a"/><stop offset="1" stopColor="#ff9322"/></radialGradient>
        <radialGradient id="sun-glow"><stop stopColor="#ff9f23" stopOpacity=".85"/><stop offset="1" stopColor="#ff9822" stopOpacity="0"/></radialGradient>
        <pattern id="stars" width="83" height="71" patternUnits="userSpaceOnUse"><circle cx="8" cy="9" r=".9" fill="#a3caff"/><circle cx="53" cy="45" r=".65" fill="#fff"/><circle cx="38" cy="20" r=".5" fill="#b9bcff"/></pattern>
      </defs>
    </svg>
    {eclipse ? <>
      <div className="px-5 pt-4 text-sm font-semibold text-amber-200">Вид с Земли в новолуние</div>
      <svg viewBox="0 0 400 218" className="mx-auto block w-full max-w-[540px] touch-none cursor-ew-resize" role="img" aria-label="Диски Солнца и Луны. Перетащите Луну вправо" {...drag}>
        <rect width="400" height="218" fill="url(#stars)" opacity=".35"/>
        <circle cx="132" cy="106" r="106" fill="url(#sun-glow)"/>
        <circle cx="132" cy="106" r={sun*220} fill="url(#sun-face)"/>
        <circle cx={132+offset*220} cy="106" r={moon*220} fill="#070b16" stroke="#727e9b" strokeWidth=".6"/>
        {labels && <g fill="#e1ebff" fontSize="12" textAnchor="middle">
          <text x="132" y="25" fill="#ffd782">Солнце</text>
          <text x={132+offset*220} y="195">Луна ↔</text>
        </g>}
      </svg>
      <div className="px-4 pb-4 text-center font-semibold">{caption}</div>
    </> : <div className="grid grid-cols-[1.45fr_1fr] max-[560px]:grid-cols-1">
      <div>
        <div className="px-4 pt-4 text-sm font-semibold text-blue-200">Орбита · вид сверху</div>
        <svg viewBox="0 0 400 303" className="block w-full cursor-grab touch-none active:cursor-grabbing" role="img" aria-label="Луна на орбите Земли. Потяните её по окружности" {...drag}>
          <rect width="400" height="303" fill="url(#stars)" opacity=".55"/>
          <circle cx="439" cy="152" r="127" fill="url(#sun-glow)"/>
          <circle cx="439" cy="152" r="77" fill="url(#sun-face)"/>
          {[90,152,214].map(y=><path key={y} d={`M359 ${y}h-38l7 -4m-7 4l7 4`} stroke="#ffcd76" fill="none" strokeWidth="2"/>)}
          <circle cx="200" cy="152" r="108" stroke="#7793be" strokeDasharray="4 5" fill="none" strokeWidth="1.5"/>
          <path d={`M200 152L${mx} ${my}`} stroke="#a5c2ec" strokeWidth="2"/>
          <g transform="translate(200 152)">
            <circle r="34" fill="#278bec" stroke="#95dfff" strokeWidth="2"/>
            <path d="M-30 -14Q-8 -36 3 -25L-5 -5L9 4L-11 26L-19 6ZM11 -28L28 -16L31 3L19 -1L9 -12Z" fill="#81d4a2"/>
            <path d="M0 -34A34 34 0 0 0 0 34Z" fill="#101a38" opacity=".72"/>
          </g>
          <g transform={`translate(${mx} ${my})`}>
            <circle r="25" stroke="#a6c2fc" fill="#8cabf222"/>
            <circle r="17" fill="#323e55"/><path d="M0 -17A17 17 0 0 1 0 17Z" fill="url(#moon-face)"/>
          </g>
          {labels && <g fill="#d7e7ff" fontSize="15" fontWeight="600" textAnchor="middle">
            <text x="200" y={my>152?105:204}>Земля</text>
            <text x={mx<150?mx-50:mx>250?mx-48:mx+49} y={my+5}>Луна</text>
            <text x="346" y="47" fill="#ffda81">Солнце</text>
          </g>}
        </svg>
      </div>
      <div className="flex flex-col items-center justify-center bg-[#111c35] px-3 py-4 max-[560px]:flex-row max-[560px]:gap-4">
        <svg viewBox="-90 -90 180 180" className="w-full max-w-[180px] max-[560px]:w-28" role="img" aria-label={phaseName(deg)}>
          <MoonDisc deg={deg}/>
        </svg>
        <div className="text-center">
          <p className="text-xs text-blue-200">Вид с Земли</p>
          <p className="my-1 font-semibold">{phaseName(deg)}</p>
          <p className="text-sm text-slate-300">Видно {((1-Math.cos(theta))*50).toFixed(1)}% диска в свете</p>
        </div>
      </div>
    </div>}
  </div>;
}
