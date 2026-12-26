import type { PointerEvent } from 'react';
import { medium, computeRefraction, type RefractionParams } from '../../physics/refraction';

interface Props {
  params: RefractionParams;
  showAngles: boolean;
  hiddenGlass: boolean;
  onChangeAngle: (deg:number) => void;
}

const rad = Math.PI / 180;
const color = (n:number) => n === 1 ? '#111c34' : n === 1.33 ? '#07506b' : '#253965';
const angle = (deg:number) => deg.toFixed(1)+'°';

export function RefractionCanvas({params,showAngles,hiddenGlass,onChangeAngle}:Props) {
  const {n1,n2,incidentDeg:a} = params;
  const {refractedDeg:b,criticalAngleDeg:limit} = computeRefraction(params);
  const reflected = n1 !== n2;
  const explanation = b === null
    ? 'Полное внутреннее отражение. Угол больше критического ('+angle(limit!)+'). Весь свет возвращается в первую среду.'
    : n1 === n2 ? 'Скорость света одинакова. Луч проходит прямо, отражения нет.'
    : a === 0 ? 'Луч падает перпендикулярно границе. Он проходит прямо, а отражённая часть идёт обратно к лазеру.'
    : b === 90 ? 'При критическом угле преломлённый луч идёт вдоль границы.'
    : n2 > n1 ? 'Во второй среде свет идёт медленнее. Луч поворачивает к пунктиру, поэтому угол преломления меньше угла падения.'
    : 'Во второй среде свет идёт быстрее. Луч отклоняется от пунктира. При угле больше '+angle(limit!)+' он полностью отразится.';
  function move(e:PointerEvent<SVGSVGElement>) {
    const matrix = e.currentTarget.getScreenCTM();
    if (!matrix) return;
    const p = new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
    const deg = Math.atan2(Math.max(0,300-p.x),Math.max(0,194-p.y))/rad;
    onChangeAngle(Math.min(89,Math.round(deg*10)/10));
  }
  function ray(deg:number,paint:string,length:number,reverse=false) {
    return <g transform={`rotate(${deg})`}>
      <path d={`M0 0V-${length}`} stroke={paint} strokeWidth="10" opacity=".13"/>
      <path d={`M0 0V-${length}`} stroke={paint} strokeWidth="3"/>
      <path transform={`translate(0 ${reverse?-91:-113}) rotate(${reverse?180:0})`} d="M-7 6L0 -9 7 6Z" fill={paint}/>
    </g>;
  }
  function sector(deg:number,rotation:number,paint:string) {
    return <g transform={`rotate(${rotation})`}>
      <path d={`M0 0V-57A57 57 0 0 1 ${57*Math.sin(deg*rad)} ${-57*Math.cos(deg*rad)}Z`}
        fill={paint} fillOpacity=".14" stroke={paint} strokeWidth="1.5"/>
    </g>;
  }
  return <div className="bg-[#111c34] text-white">
    <div className="flex flex-wrap justify-between gap-2 px-4 pt-3 text-xs text-slate-200" style={{background:color(n1)}}>
      <b>{medium(n1)} · n₁ = {n1.toFixed(2)}</b><span>Потяните лазер за корпус</span>
    </div>
    <svg className="block w-full select-none" role="img" aria-label="Лазер и преломление на границе двух сред" viewBox="0 0 600 388"
      onPointerDown={e=>{if(e.clientX>e.currentTarget.getBoundingClientRect().left+e.currentTarget.clientWidth/2+16)return;e.currentTarget.setPointerCapture(e.pointerId);move(e)}}
      onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))move(e)}}>
      <defs>
        <linearGradient id="laser-metal" x2="0" y2="1"><stop stopColor="#6d809e"/><stop offset=".4" stopColor="#f3f6ff"/><stop offset="1" stopColor="#627394"/></linearGradient>
      </defs>
      <path d="M-600 0H1200V194H-600Z" fill={color(n1)}/>
      <path d="M-600 194H1200V388H-600Z" fill={color(n2)}/>
      <path d="M0 194H600" stroke="#8ad3ff" strokeWidth="2"/>
      <text x="14" y="222" fontSize="16" fill="#b8dcff">Граница сред</text>
      <g transform="translate(300 194)">
        <rect x="-226" y="-194" width="246" height="209" fill="transparent" style={{touchAction:'none'}}/>
        <path d="M0 -184V184" stroke="#e0ebfa" strokeDasharray="6 6" strokeWidth="2"/>
        {showAngles && <>
          {Array.from({length:72},(_,i)=><path key={i} transform={`rotate(${i*5})`} d={i%6?'M0 -134v5':'M0 -134v12'} stroke="#e1edff" opacity={i%6?.3:.65} strokeWidth="1.5"/>)}
          {sector(a,-a,'#ff9b9b')}
          {b!==null && sector(b,180-b,'#69ffcd')}
          {a>20 && <text x={-75*Math.sin(a*rad/2)} y={-75*Math.cos(a*rad/2)+6} fontSize="22" fill="#ffacac" textAnchor="middle">α</text>}
          {b!==null && b>20 && <text x={75*Math.sin(b*rad/2)} y={75*Math.cos(b*rad/2)+6} fontSize="22" fill="#76ffd5" textAnchor="middle">β</text>}
        </>}
        {ray(-a,'#ff777e',130,true)}
        {reflected && ray(a,'#ffcc63',a<10?120:172)}
        {b!==null && ray(180-b,'#61f9c8',176)}
        <g transform={`rotate(${-a}) translate(0 -151)`} className="cursor-grab active:cursor-grabbing" style={{touchAction:'none'}}>
          <rect x="-22" y="-35" width="44" height="68" fill="transparent"/>
          <rect x="-13" y="-28" width="26" height="51" rx="6" fill="url(#laser-metal)" stroke="white"/>
          <rect x="-12" y="12" width="24" height="12" rx="3" fill="#39435a"/>
          <circle r="5" fill="#ee444f"/><path d="M-7 24H7" stroke="#ff6969" strokeWidth="5"/>
        </g>
        <circle r="5" fill="white"/>
      </g>
    </svg>
    <div style={{background:color(n2)}} className="flex flex-wrap justify-between gap-2 px-4 pb-3 text-xs text-slate-200">
      <b>{hiddenGlass?'Образец стекла · n₂ неизвестен':medium(n2)+' · n₂ = '+n2.toFixed(2)}</b><span>Пунктир — перпендикуляр к границе</span>
    </div>
    <div className="flex flex-wrap gap-x-5 gap-y-1 px-4 py-3 text-sm font-semibold">
      <span className="text-rose-300">Падение α · {angle(a)}</span>
      {reflected && <span className="text-amber-300">Отражение · {angle(a)}</span>}
      <span className="text-emerald-300">{b===null?'Преломлённого луча нет':'Преломление β · '+angle(b)}</span>
    </div>
    <p className="bg-indigo-50 px-4 py-3 text-sm leading-relaxed text-indigo-950">{explanation}</p>
  </div>;
}
