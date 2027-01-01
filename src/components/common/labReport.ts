import { focusFromDistances, meanMeasuredFocus } from '../../physics/optics.ts';

/** Printable evidence snapshot. All values are copied from explicitly recorded,
 * rendered observations or from the learner's own answer. Never inspect state,
 * hidden reference values, live theoretical tables or free-mode formula cards. */
export interface ReportMeta {
  id: string;
  title: string;
  grade: string;
  category: string;
  subtitle: string;
}
export interface ReportTable { title: string; headers: string[]; rows: string[][]; context?: string; rowIds?: (string|null)[] }
export interface ReportReading { label: string; value: string; id?: string }
export interface ReportAnswer extends ReportReading { verification: 'accepted' | 'unchecked' | 'incorrect' }
export interface LabReportSnapshot {
  meta: ReportMeta;
  mode: 'labwork' | 'free' | 'mini';
  goal: string;
  formula: string;
  tables: ReportTable[];
  readings: ReportReading[];
  answers: ReportAnswer[];
  missing: string[];
  recordedCount: number;
  accepted: boolean;
  createdAt: string;
}

// Only the public method, never its computed or substituted reference result.
// Formulas use the same units/instructions as the individual work panels.
export const REPORT_FORMULAS: Readonly<Record<string, string>> = {
  archimedes: 'Fₐ = P₀ − P, где P₀ и P — показания динамометра в воздухе и в жидкости. Сравните результаты при 50% и 100% погружения.',
  hooke: 'k = F/Δx (Δx в метрах). Найдите k для каждого записанного замера и вычислите среднее.',
  pendulum: 'T = t/N, где t — измеренное время N полных колебаний. T₀ = 2π√(l/g) — приближение малых углов; для проверки используйте начальную амплитуду 3–15°. При больших амплитудах период отличается от T₀.',
  collisions: 'P = m₁v₁ + m₂v₂. Учтите знаки скоростей; сравните суммарные импульсы до и после удара.',
  incline: 'η = Aпол/Aзатр · 100%. Для подъёма тела Aпол = mgh, Aзатр = F·s.',
  lever: 'M = m·g·l; при равновесии M₁ = M₂. Используйте измеренное плечо и массу груза, g = 9,81 м/с².',
  circuits: 'r = (ℰ − U)/I. Найдите внутреннее сопротивление по записанным замерам и усредните.',
  capacitor: 'C = q/U. Если q в нКл, U в В, умножьте частное на 1000 для результата в пФ.',
  generator: 'Сравните величины ℰ₀(2 Гц)/ℰ₀(1 Гц) по записанным пиковым напряжениям.',
  'gas-laws': 'При изотерме p·V = const. Найдите произведение p·V для каждого записанного состояния.',
  humidity: 'Оцените Tросы по зафиксированной температуре начала конденсации; граница лежит между сухим и влажным отсчётом.',
  'heat-engine': 'A = Δp·ΔV; Qподв = 3VₘᵢₙΔp/2 + 5pₘₐₓΔV/2; η = A/Qподв · 100%.',
  optics: '1/F = 1/d + 1/b. Для собирательной линзы F = d·b/(d+b); используйте измеренные расстояния и усредните три результата.',
  refraction: 'n₁ sin α = n₂ sin β. Используйте записанные углы и известный показатель первой среды.',
  diffraction: 'x = (|x₋| + |x₊|)/2; λ = d·x/(m·√(L²+x²)). Найдите среднее значение для каждого края спектра.',
  polarization: 'По записанным показаниям найдите I₂(60°)/I₂(0°).',
  young: 'Δx = (x₂ − x₁)/(m₂ − m₁); λ ≈ Δx·d/L. При Δx и d в мм, L в м: λ (нм) = 1000·Δx·d/L.',
  dispersion: 'Δδ = |δф − δк|. Вычтите измеренные углы отклонения.',
  'wave-interference': 'Сопоставьте Δr/λ и графу AΣ/A в записанных точках. Объясните различие амплитуд.',
  photoelectric: 'Eγ = 1239,8/λ (эВ, λ в нм); A = Eγ − |Uст| (эВ). Оцените |Uст| по середине записанной пары напряжений.',
  spectra: 'ΔE = Eнач − Eкон (эВ); λ = 1239,84/ΔE (нм). Сравните с записанным показанием спектроскопа.',
  'radioactive-decay': 'Оцените T½ по времени первого зафиксированного отсчёта N ≤ N₀/2.',
  astronomy: 'K = T²/a³. Используйте измеренный период обращения T и большую полуось a в единицах таблицы.',
  eclipses: 'δконт ≈ (δвнутр + δвнеш)/2; θL = δконт − θS. Используйте две собственные отметки и известный радиус Солнца.',
};

/** A free experiment is not necessarily the prescribed guided procedure.
 * Keep the public formula consistent with the apparatus's selected process. */
export function reportFormula(labId:string,mode:LabReportSnapshot['mode'],gasProcess?:string):string {
  if(labId==='gas-laws'&&mode==='free'){
    if(gasProcess==='isothermal')return 'Изотерма: p·V = const при T = const. Сравните произведения p·V по записанным отсчётам.';
    if(gasProcess==='isobaric')return 'Изобара: V/T = const при p = const. Сравните отношения V/T по записанным отсчётам; температура в кельвинах.';
    if(gasProcess==='isochoric')return 'Изохора: p/T = const при V = const. Сравните отношения p/T по записанным отсчётам; температура в кельвинах.';
    return 'p·V = νRT. При постоянном количестве газа: изотерма — p·V = const; изобара — V/T = const; изохора — p/T = const.';
  }
  if(mode==='free'){
    const free:Record<string,string>={
      archimedes:'Fₐ = ρж·g·Vпогр. При неподвижном подвесе Fₐ = P₀ − P; у свободно плавающего тела Fₐ = Fтяж.',
      incline:'Fтр ≤ μₛN в покое; при скольжении |Fтр| = μₖN. Для равномерного подъёма η = mgh/(F·s) · 100%.',
      generator:'ℰ₀ = NBSω, ω = 2πf. При неизменных N, B, S амплитуда ЭДС пропорциональна частоте.',
      optics:'1/F = 1/d + 1/b. Используйте знаки: F > 0 для собирающей, F < 0 для рассеивающей линзы; b > 0 для действительного и b < 0 для мнимого изображения.',
      polarization:'Закон Малюса: I₂ = I₁ cos²φ, где I₁ — интенсивность света после поляризатора. Сравните записанные значения для выбранных углов.',
      photoelectric:'Фотоэффект возможен при Eγ = 1239,8/λ ≥ A (эВ, λ в нм). Для испущенных электронов Kmax = Eγ − A. Модуль запирающего напряжения |Uст| = Kmax/e; если фотоэффекта нет, запирающее напряжение не определяют.',
      spectra:'ΔE = |Eнач − Eкон|, λ = 1239,84/ΔE (нм); ΔE в электрон-вольтах. Переход на меньший уровень — излучение, на больший — поглощение.',
      astronomy:'T²/a³ = 1/(M/M☉) в год²/а.е.³. В свободном опыте T рассчитан по модели, а не измерен секундомером. Сравните отношения для орбит с одинаковой массой звезды.',
      eclipses:'Солнечное затмение возможно при перекрытии видимых дисков; сравните их угловые радиусы θL, θS и расстояние δ между центрами. Полное солнечное затмение: θL ≥ θS и δ ≤ θL − θS; кольцеобразное: θL < θS и δ ≤ θS − θL.',
    };
    if(free[labId])return free[labId];
  }
  return REPORT_FORMULAS[labId]??'';
}

export function reportDataKind(labId:string,mode:LabReportSnapshot['mode']):'calculated'|'measured' {
  return labId==='astronomy'&&mode==='free'?'calculated':'measured';
}

const tidy = (text: string | null | undefined) => (text ?? '').replace(/\s+/g,' ').trim();
const text = (e?: Element | null) => tidy(e?.textContent);
const visible = (el: HTMLElement) => el.getClientRects().length > 0 && !el.closest('[hidden],[aria-hidden="true"]');
const stringValues = (row: HTMLTableRowElement, omit: boolean) =>
  (omit ? Array.from(row.cells).slice(0,-1) : Array.from(row.cells)).map(cell => text(cell));
const nearestTitle = (table: HTMLTableElement) => {
  // The actual recording card (not a graph or current readings) has its own h3.
  for(let parent=table.parentElement;parent;parent=parent.parentElement){
    const title=parent.querySelector('h3');if(title)return text(title);
    if(parent.classList.contains('workspace-experience'))break;
  }
  return 'Таблица замеров';
};

export function recordedReportTable(table: HTMLTableElement, pendulum = false): ReportTable | null {
  const omit=pendulum || table.dataset.reportOmitLastColumn!=='false';
  const header=table.tHead?.rows[0];
  if(!header)return null;
  const headers=stringValues(header,omit);
  const selector=pendulum&&!table.querySelector('tbody tr[data-measurement-row]')?'tbody tr':'tbody tr[data-measurement-row="true"]';
  const captured=[...table.querySelectorAll<HTMLTableRowElement>(selector)].filter(row=>
    // Pendulum's legacy row is identifiable by its full set of cells; its
    // placeholder has one colSpan cell. Do not copy summary/placeholder rows.
    Array.from(row.cells).every(cell=>cell.colSpan===1)
  ).map(row=>({values:stringValues(row,omit),id:row.dataset?.measurementId||null})).filter(row=>row.values.length===headers.length&&row.values.some(cell=>cell!==''&&cell!=='—'));
  if(!headers.length||!captured.length)return null;
  const rowIds=captured.map(row=>row.id);
  return {title:nearestTitle(table)||'Таблица замеров',headers,rows:captured.map(row=>row.values),context:table.dataset.reportContext,...(rowIds.some(Boolean)?{rowIds}:{})};
}

/** Recognize exact, intentionally recorded notes used by the five experiments
 * whose readings are not represented in MeasurementTable. No live sensors or
 * other paragraphs are copied. The fallback wording is public on the screen. */
export function specificReportReadings(root: HTMLElement, id: string, mode: LabReportSnapshot['mode']): ReportReading[] {
  const readings: ReportReading[]=[];
  const exactNote=(selector:string,pattern:RegExp)=>[...root.querySelectorAll<HTMLElement>(selector)].filter(visible).find(node=>pattern.test(text(node)));
  const add=(node:HTMLElement|undefined,label:string,value:string)=>{
    const identity=node?.dataset?.measurementId;
    readings.push({label,value,...(identity?{id:identity}:{})});
  };
  if(mode==='labwork' && id==='humidity'){
    const note=exactNote('p',/^Зафиксирована пара:/);
    const match=text(note).match(/^Зафиксирована пара: сухое зеркало ([−-]?\d+(?:[.,]\d+)?) °C, первые капли ([−-]?\d+(?:[.,]\d+)?) °C\./);
    if(match){add(note,'Сухое зеркало',match[1]+' °C');add(note,'Первые капли',match[2]+' °C');}
  } else if(mode==='labwork'&&id==='spectra'){
    const note=exactNote('span',/^Измерено: ≈ \d+/);
    const match=text(note).match(/^Измерено: ≈ (\d+(?:[.,]\d+)?) нм\./);
    if(match){
      add(note,'Линия водорода (спектроскоп)','≈ '+match[1]+' нм');
      const levels=text(note).match(/Переход n = (\d+) → (\d+)\./);
      if(levels)add(note,'Переход электрона',levels[1]+' → '+levels[2]);
    }
  } else if(mode==='labwork'&&id==='eclipses'){
    const note=exactNote('p',/^Перекрываются:/);
    const match=text(note).match(/^Перекрываются: (—|\d+(?:[.,]\d+)?°) · разошлись: (—|\d+(?:[.,]\d+)?°)$/);
    if(match){if(match[1]!=='—')add(note,'Диски перекрываются',match[1]);if(match[2]!=='—')add(note,'Диски разошлись',match[2]);}
  } else if(mode==='mini'&&id==='wave-interference'){
    for(const node of root.querySelectorAll<HTMLElement>('[data-wave-finding]')){
      const value=[...node.querySelectorAll('p')].map(text).find(t=>/^AΣ\/A = [\d.,]+; Δr = [\d.,]+ см · Δr\/λ = [\d.,]+$/.test(t));
      if(value)add(node,node.dataset.waveFinding==='enhancement'?'Усиление':'Гашение',value);
    }
  }
  // The radioactive-decay panel also permits a separate, recorded half-life
  // observation. Deliberately omit the theoretical reference printed beside it.
  if(mode==='labwork'&&id==='radioactive-decay'){
    const note=exactNote('p',/^Зафиксированный отсчёт этой случайной серии:/);
    const match=text(note).match(/^Зафиксированный отсчёт этой случайной серии: (\d+(?:[.,]\d+)?) с\./);
    if(match)add(note,'Зафиксированный отсчёт полураспада',match[1]+' с');
  }
  return readings;
}

function studentAnswers(root: HTMLElement, mode: LabReportSnapshot['mode'], id: string): ReportAnswer[] {
  if(mode==='free')return [];
  const answers:ReportAnswer[]=[];
  const form=root.querySelector<HTMLElement>('[data-report-answer-form]');
  if(form){
    const input=form.querySelector<HTMLInputElement>('[data-report-student-answer]');
    const value=tidy(input?.value);
    if(value){const status=form.dataset.reportVerification;answers.push({label:text(form.querySelector('[data-report-answer-label]')).replace(/^Итоговый ответ:\s*/,''),value,verification:status==='ok'?'accepted':!status||status==='unchecked'?'unchecked':'incorrect'});}
  } else if(id==='diffraction'){
    const heading=[...root.querySelectorAll('h3')].find(h=>text(h).startsWith('Лабораторная работа'));
    const form=heading?.closest('.rounded-2xl')?.querySelector('form');
    if(form){
      const result=text(form.querySelector('[role="status"]'));
      const passed=result.includes('Обе длины волн и снятые отсчёты согласуются');
      const tagged=[...form.querySelectorAll<HTMLInputElement>('input[data-diffraction-answer]')];
      const fields=tagged.length?tagged:[...form.querySelectorAll<HTMLInputElement>('input[type="text"]')];
      for(const [index,field] of fields.entries()){
        const value=tidy(field.value);if(!value)continue;
        // A correct calculation of one edge does not imply correctness of
        // the other. The separate missing-observation marker blocks overall
        // acceptance when the recorded reticles did not match the spectrum.
        const status=field.dataset?.reportVerification;
        const oldAccepted=passed||result.includes(index===0?'Фиолетовая граница: верно.':'Красная граница: верно.');
        const verification=status?status==='ok'?'accepted':status==='unchecked'?'unchecked':'incorrect':oldAccepted?'accepted':result?'incorrect':'unchecked';
        answers.push({label:text(field.closest('label')),value,verification});
      }
    }
  } else if(id==='wave-interference'){
    const panel=root.querySelector<HTMLElement>('[data-workspace-task]');
    const fieldset=panel?.querySelector('fieldset'); const selected=fieldset?.querySelector('button[aria-pressed="true"]');
    if(selected){const msg=text(fieldset?.querySelector('[role="status"]'));answers.push({label:text(fieldset?.querySelector('legend')),value:text(selected),verification:msg.includes('Опыт завершён!')?'accepted':msg?'incorrect':'unchecked'});}
  }
  return answers;
}

export function snapshotLabReport(root:HTMLElement, meta:ReportMeta, now = new Date()):LabReportSnapshot {
  const experience=root.querySelector<HTMLElement>('.workspace-experience')??root;
  const mode=meta.id==='wave-interference'?'mini':experience.dataset.experimentMode==='labwork'?'labwork':'free';
  const tableNodes=[...experience.querySelectorAll<HTMLTableElement>('table[data-report-table="recorded"]')];
  // The pendulum predates the shared table; uniquely identify its recording card.
  if(meta.id==='pendulum'&&!tableNodes.length){const heading=[...experience.querySelectorAll('h3')].find(h=>text(h)==='Таблица замеров');const table=heading?.closest('.rounded-2xl')?.querySelector('table');if(table)tableNodes.push(table);}
  const tables=tableNodes.map(t=>recordedReportTable(t,meta.id==='pendulum'&&!t.dataset.reportTable)).filter((t):t is ReportTable=>t!==null);
  const readings=specificReportReadings(experience,meta.id,mode);
  const recordedCount=tables.reduce((sum,t)=>sum+t.rows.length,0)+readings.filter(r=>r.label!=='Переход электрона').length;
  const answers=studentAnswers(experience,mode,meta.id);
  const answerAccepted=answers.length>0&&(meta.id!=='diffraction'||answers.length===2)&&answers.every(a=>a.verification==='accepted');
  const standard=experience.querySelector<HTMLElement>('[data-workspace-task]');
  let goal=mode!=='free'?standard?.dataset.workspaceGoal??'':'';
  if(!goal&&mode==='labwork'){
    const heading=[...experience.querySelectorAll('h3')].find(h=>/^Лабораторная работа(?:\s*№\s*\d+)?$/.test(text(h)));
    goal=text(heading?.closest('.rounded-2xl')?.querySelector('p')).replace(/^Цель(?: работы)?:\s*/, '');
  }
  if(!goal&&mode==='mini')goal='Найти точки усиления и гашения двух когерентных волн и сравнить разность хода с длиной волны.';
  if(!goal)goal='Исследовать: '+meta.subtitle+'.';
  const missing:string[]=[];
  if(!recordedCount)missing.push(reportDataKind(meta.id,mode)==='calculated'?'Нет записанных расчётов. Сначала сохраните рассчитанную орбиту в таблицу на стенде.':'Нет записанных измерений. Отчёт не содержит текущих расчётных показаний: сначала сохраните замеры на стенде.');
  const reason=text(experience.querySelector('[data-report-missing]'));
  if(reason)missing.push(reason);
  if(meta.id==='eclipses'&&mode==='labwork'&&readings.length===1)missing.push('Нужны два отсчёта: перекрывающиеся и разошедшиеся диски.');
  if(meta.id==='wave-interference'&&readings.length<2)missing.push('В режиме «Два источника» запишите обе точки — усиление и гашение.');
  if(meta.id==='diffraction'&&mode==='labwork'&&experience.querySelector('button[type="submit"]:disabled'))missing.push('Снимите обе границы спектра на двух разных расстояниях.');
  if(mode!=='free'&&!answerAccepted)missing.push('Итоговый результат ещё не проверен или не принят.');
  // The numeric check alone is not evidence that the complete prescribed
  // measurement was carried out. Never propose a successful conclusion
  // for a report with missing observations or prerequisites.
  const accepted=answerAccepted&&recordedCount>0&&!missing.length;
  return {meta,mode,goal,formula:reportFormula(meta.id,mode,tableNodes[0]?.dataset.reportGasProcess),tables,readings,answers,missing,recordedCount,accepted,createdAt:now.toLocaleString('ru-RU',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'})};
}

export function suggestedConclusion(snapshot:LabReportSnapshot):string {
  if(!snapshot.recordedCount||!snapshot.accepted||snapshot.missing?.length)return '';
  return 'В виртуальном опыте получен результат: '+snapshot.answers.map(a=>a.label+' — '+a.value).join('; ')+'. Проверка в ФизЛаб пройдена. Полученные данные относятся к модели, а не к физической установке.';
}

const numeric = (value:string|undefined):number|null => {
  const normalized=(value??'').trim().replace('−','-').replace(',','.');
  if(!/^[+-]?\d+(?:\.\d+)?$/.test(normalized))return null;
  const n=Number(normalized);return Number.isFinite(n)?n:null;
};
const fmt=(n:number,digits=3)=>n.toLocaleString('ru-RU',{useGrouping:false,maximumFractionDigits:digits});
const finite=(values:(number|null)[]):values is number[]=>values.every(v=>v!==null);

/** A short worked example from displayed measurements, only after the learner
 * has independently passed the answer check. It is not the reference used by
 * the simulation. If the journal lacks a needed parameter, leave the field
 * blank rather than guess or use live controls belonging to another series. */
export function suggestedCalculation(s:LabReportSnapshot):string {
  if(!s.accepted||!s.recordedCount||s.missing?.length)return '';
  const t=s.tables[0], rows=t?.rows??[];
  const cell=(row:string[],col:number)=>numeric(row[col]);
  const rowAt=(col:number,value:number)=>rows.find(r=>cell(r,col)===value);
  const reading=(label:string)=>s.readings.find(r=>r.label===label)?.value;
  const numberReading=(label:string)=>numeric(reading(label)?.replace(/\s*(?:°C|°|с)$/,''));
  const first=rows[0];
  const show=(label:string,values:(number|null)[],result:(v:number[])=>string)=>{if(!finite(values))return '';const value=result(values);return value?label+value:'';};
  switch(s.meta.id){
    case 'archimedes':{
      const volume=numeric(t?.context?.match(/объём тела ([\d.,]+) см³/)?.[1]);
      if(volume===null||volume<=0)return '';
      // Match the lab's ±0.5% immersion threshold, plus half a displayed digit.
      const tolerance=volume*.005+.05;
      const air=rows.find(r=>(cell(r,1)??Infinity)<=tolerance);
      const full=rows.find(r=>Math.abs((cell(r,1)??Infinity)-volume)<=tolerance);
      if(!air||!full)return '';
      return show('Fₐ = ',[cell(air,3),cell(full,3)],([p0,p])=>`${fmt(p0)} − ${fmt(p)} = ${fmt(p0-p,2)} Н`);
    }
    case 'collisions':{
      const masses=t?.context?.match(/m₁ = ([\d.,]+) кг; m₂ = ([\d.,]+) кг/);
      if(!masses)return '';
      const m1=numeric(masses[1]),m2=numeric(masses[2]);
      if(m1===null||m2===null)return '';
      return [0,1].map(e=>{
        const row=rowAt(0,e);if(!row)return '';
        return show(`e = ${e}: `,[cell(row,1),cell(row,2),cell(row,3)],([before,v1,v2])=>`Pпосле = ${fmt(m1)} · (${fmt(v1)}) + ${fmt(m2)} · (${fmt(v2)}) ≈ ${fmt(m1*v1+m2*v2,2)} кг·м/с; Pдо = ${fmt(before)} кг·м/с.`);
      }).filter(Boolean).join('\n');
    }
    case 'incline':{
      const row=rows.find(r=>r[5]==='Подъём'),length=numeric(t?.context?.match(/s = ([\d.,]+) м/)?.[1]);
      if(!row||length===null||length<=0)return '';
      return show('',[cell(row,0),cell(row,3),cell(row,4)],([m,f,h])=>f>0?`Aпол = ${fmt(m)} · 9,81 · ${fmt(h)} ≈ ${fmt(m*9.81*h,2)} Дж.\nAзатр = ${fmt(f)} · ${fmt(length)} = ${fmt(f*length,2)} Дж.\nη ≈ ${fmt(m*9.81*h/(f*length)*100,2)}%.`:'');
    }
    case 'spectra':{
      const levels=reading('Переход электрона')?.match(/^([3-6]) → (2)$/);
      if(!levels)return '';
      const from=Number(levels[1]),to=Number(levels[2]),delta=13.6*(1/to**2-1/from**2);
      return `ΔE = 13,6 · (1/${to}² − 1/${from}²) ≈ ${fmt(delta,4)} эВ.\nλ = 1239,84 / ${fmt(delta,4)} ≈ ${fmt(1239.84/delta,1)} нм.\nПоказание спектроскопа: ${reading('Линия водорода (спектроскоп)')??'не записано'}.`;
    }
    case 'lever':{
      const balanced=rows.find(r=>r[2]==='Равновесие');if(!balanced)return '';
      return show('M₂ = ',[cell(balanced,0),cell(balanced,1)],([m,l])=>`${fmt(m)} · 9,81 · ${fmt(l)} ≈ ${fmt(m*9.81*l,2)} Н·м`);
    }
    case 'hooke':return first?show('Для записанного замера: k = ',[cell(first,1),cell(first,2)],([f,x])=>x>0?`${fmt(f)} / (${fmt(x)} · 0,01) ≈ ${fmt(f*100/x,2)} Н/м`:'') : '';
    case 'pendulum':{
      if(!first)return '';
      return show('',[cell(first,3),cell(first,2),cell(first,0),cell(first,5)],([seconds,n,length,angle])=>{
        if(n<=0||length<=0||angle<3||angle>15)return '';
        const period=seconds/n,small=2*Math.PI*Math.sqrt(length/9.81);
        return `При α₀ = ${fmt(angle,1)}°: T = ${fmt(seconds)} / ${fmt(n)} ≈ ${fmt(period)} с.\nT₀ = 2π√(${fmt(length)} / 9,81) ≈ ${fmt(small)} с.\nОтносительное отклонение ≈ ${fmt(Math.abs(period-small)/small*100,2)}%.`;
      });
    }
    case 'circuits':{
      const open=rows.find(r=>r[0]==='Разомкн.');const closed=rows.find(r=>r[0]==='Замкн.'&&(cell(r,2)??0)>0);if(!open||!closed)return '';
      return show('Для записанного замера: r = ',[cell(open,3),cell(closed,3),cell(closed,2)],([e,u,i])=>`(${fmt(e)} − ${fmt(u)}) / ${fmt(i)} ≈ ${fmt((e-u)/i,2)} Ом`);
    }
    case 'capacitor':{
      const r=rowAt(0,2);if(!r)return '';
      return show('При d = 2 мм: C = ',[cell(r,3),cell(r,2)],([q,u])=>u!==0?`${fmt(q)} / ${fmt(u)} · 1000 ≈ ${fmt(q/u*1000,2)} пФ`:'');
    }
    case 'generator':{
      const a=rowAt(0,1),b=rowAt(0,2);if(!a||!b)return '';
      return show('Отношение амплитуд = ',[cell(b,1),cell(a,1)],([hi,lo])=>lo!==0?`${fmt(hi)} / ${fmt(lo)} ≈ ${fmt(hi/lo,2)}`:'');
    }
    case 'gas-laws':return first?show('Для записанного состояния: p·V = ',[cell(first,1),cell(first,0)],([p,v])=>`${fmt(p)} · ${fmt(v)} ≈ ${fmt(p*v,2)} Дж`):'';
    case 'humidity':return reading('Первые капли')?`Tросы ≈ ${reading('Первые капли')}. Сухое зеркало: ${reading('Сухое зеркало')??'не записано'}.` : '';
    case 'heat-engine':{
      if(![1,2,3,4].every(n=>rowAt(0,n)))return '';
      const pressures=rows.map(r=>cell(r,1)),volumes=rows.map(r=>cell(r,2));if(!finite(pressures)||!finite(volumes))return '';
      const pMax=Math.max(...pressures),dp=pMax-Math.min(...pressures),vMin=Math.min(...volumes),dv=Math.max(...volumes)-vMin;
      const work=dp*dv,heat=(3*vMin*dp+5*pMax*dv)/2;if(heat<=0)return '';
      return `Δp = ${fmt(dp)} кПа; ΔV = ${fmt(dv)} л.\nA = ${fmt(dp)} · ${fmt(dv)} = ${fmt(work)} Дж.\nQподв = (3 · ${fmt(vMin)} · ${fmt(dp)} + 5 · ${fmt(pMax)} · ${fmt(dv)}) / 2 = ${fmt(heat)} Дж.\nη = ${fmt(work)} / ${fmt(heat)} · 100% ≈ ${fmt(work/heat*100,2)}%.`;
    }
    case 'optics':{
      if(!first)return '';
      const example=show('Для записанного замера: F = ',[cell(first,0),cell(first,1)],([d,b])=>d+b!==0?`(${fmt(d)} · ${fmt(b)}) / (${fmt(d)} + ${fmt(b)}) ≈ ${fmt(focusFromDistances(d,b),2)} см`:'');
      // The guided check uses the mean of *all* readings once at least three
      // different object distances have been measured, including repeat trials.
      const readings=rows.flatMap(r=>{const dCm=cell(r,0),bCm=cell(r,1);return dCm!==null&&bCm!==null&&dCm>0&&bCm>0?[{dCm,bCm}]:[];});
      const mean=readings.length===rows.length?meanMeasuredFocus(readings):null;
      if(mean===null)return example;
      const focalLengths=readings.map(r=>focusFromDistances(r.dCm,r.bCm));
      const numerator=focalLengths.length<=8?'('+focalLengths.map(f=>fmt(f,3)).join(' + ')+')':fmt(focalLengths.reduce((sum,f)=>sum+f,0),3);
      return example+'\n'+`Среднее по всем замерам: Fср ≈ ${numerator} / ${readings.length} ≈ ${fmt(mean,2)} см.`;
    }
    case 'refraction':return first?show('Для записанного замера: n₂ = ',[cell(first,0),cell(first,1)],([a,b])=>Math.abs(Math.sin(b*Math.PI/180))>1e-8?`sin(${fmt(a)}°) / sin(${fmt(b)}°) ≈ ${fmt(Math.sin(a*Math.PI/180)/Math.sin(b*Math.PI/180))}`:''):'';
    case 'diffraction':{
      const d=numeric(t?.context?.match(/\bd\s*=\s*([\d.,]+)\s*нм/)?.[1]);if(d===null)return '';
      const lines:string[]=[],byColor:Record<string,number[]>={};
      const compact=rows.length>10;
      for(const row of rows){const L=cell(row,0),x=cell(row,4),m=numeric(row[1]?.split('/')[0]),color=row[1]?.split('/')[1]?.trim();if(L===null||x===null||m===null||m<=0||L<=0||!color)return '';
        const lam=d*x/(m*Math.hypot(L,x));const samples=byColor[color]??=[];
        // A 62-row school journal formerly produced an over-4000-character
        // default calculation, exceeding the report's 3000-char save limit.
        // Show worked examples, keep every row in the table and every reading
        // in the actual average.
        if(!compact||samples.length<2)lines.push(`L = ${fmt(L)} см, ${color}: λ = ${fmt(d)} · ${fmt(x)}/(${fmt(m)} · √(${fmt(L)}² + ${fmt(x)}²)) ≈ ${fmt(lam,1)} нм.`);
        samples.push(lam);
      }
      if(compact)lines.push('Показаны примеры для каждого края. Остальные замеры — в таблице; они также входят в средние.');
      for(const [color,v] of Object.entries(byColor))lines.push(`Среднее (${color}) по ${v.length} замерам ≈ ${fmt(v.reduce((a,b)=>a+b,0)/v.length,1)} нм.`);
      return lines.join('\n');
    }
    case 'polarization':{
      const zero=rowAt(0,0),sixty=rowAt(0,60);if(!zero||!sixty)return '';
      return show('I₂(60°) / I₂(0°) = ',[cell(sixty,3),cell(zero,3)],([a,b])=>b!==0?`${fmt(a)} / ${fmt(b)} ≈ ${fmt(a/b)}`:'');
    }
    case 'young':{
      const geometry=t?.context?.match(/d\s*=\s*([\d.,]+)\s*мм;\s*L\s*=\s*([\d.,]+)\s*м/);if(!geometry||rows.length<2)return '';
      const d=numeric(geometry[1]),L=numeric(geometry[2]);const ordered=rows.slice().sort((a,b)=>(cell(a,0)??0)-(cell(b,0)??0));const a=ordered[0],b=ordered.at(-1)!;
      return show('',[cell(a,0),cell(b,0),cell(a,1),cell(b,1),d,L],([m1,m2,x1,x2,spacing,distance])=>m1!==m2&&distance>0?`Δx = (${fmt(x2)} − (${fmt(x1)})) / (${fmt(m2)} − (${fmt(m1)})) ≈ ${fmt((x2-x1)/(m2-m1))} мм.\nλ ≈ 1000 · ${fmt((x2-x1)/(m2-m1))} · ${fmt(spacing)} / ${fmt(distance)} ≈ ${fmt(1000*(x2-x1)/(m2-m1)*spacing/distance,1)} нм.`:'');
    }
    case 'dispersion':{
      const r=rows.find(r=>r[0].toLowerCase().startsWith('красн')),v=rows.find(r=>r[0].toLowerCase().startsWith('фиолет'));if(!r||!v)return '';
      return show('Δδ = ',[cell(v,2),cell(r,2)],([violet,red])=>`|${fmt(violet)} − ${fmt(red)}| = ${fmt(Math.abs(violet-red),2)}°`);
    }
    case 'wave-interference':return s.readings.map(r=>r.label+': '+r.value).join('\n');
    case 'photoelectric':{
      for(const a of rows){const lambda=cell(a,0),u=cell(a,1),i=cell(a,2);if(lambda===null||u===null||i===null||i<=0)continue;
        const b=rows.find(r=>cell(r,0)===lambda&&cell(r,2)===0&&Math.abs(Math.abs((cell(r,1)??99)-u)-.1)<.01);if(!b)continue;
        const v=cell(b,1)!;const stop=Math.abs((u+v)/2);return `|Uст| ≈ |(${fmt(u)} + (${fmt(v)}))/2| = ${fmt(stop)} В.\nEγ = 1239,8 / ${fmt(lambda)} ≈ ${fmt(1239.8/lambda)} эВ.\nA ≈ ${fmt(1239.8/lambda)} − ${fmt(stop)} ≈ ${fmt(1239.8/lambda-stop)} эВ.`;
      }return '';
    }
    case 'radioactive-decay':return reading('Зафиксированный отсчёт полураспада')?`T½ ≈ ${reading('Зафиксированный отсчёт полураспада')}.`:'';
    case 'astronomy':{
      const used=[1,1.6,2].flatMap(axis=>{
        // Match the guided task's newest row for each of the prescribed axes.
        // Extra trials at other stellar masses or axes never enter its answer.
        const row=rows.find(r=>Math.abs((cell(r,0)??Infinity)-1)<.001&&Math.abs((cell(r,1)??Infinity)-axis)<.001);
        const period=row?cell(row,2):null;
        return period===null||period<=0?[]:[{axis,period,k:period**2/axis**3}];
      });
      if(s.mode!=='labwork')return first?show('Для записанной рассчитанной орбиты: K = ',[cell(first,2),cell(first,1)],([period,axis])=>axis>0?`${fmt(period)}² / ${fmt(axis)}³ ≈ ${fmt(period**2/axis**3)} год²/а.е.³`:''):'';
      const lines=used.map(({axis,period,k})=>`При a = ${fmt(axis)} а.е.: K = ${fmt(period)}² / ${fmt(axis)}³ ≈ ${fmt(k,4)} год²/а.е.³.`);
      if(used.length===3)lines.push(`Среднее по трём заданным орбитам: Kср ≈ (${used.map(r=>fmt(r.k,4)).join(' + ')}) / 3 ≈ ${fmt(used.reduce((sum,r)=>sum+r.k,0)/3,4)} год²/а.е.³.`);
      return lines.join('\n');
    }
    case 'eclipses':return show('',[numberReading('Диски перекрываются'),numberReading('Диски разошлись')],([a,b])=>`δконт ≈ (${fmt(a)} + ${fmt(b)})/2 = ${fmt((a+b)/2,4)}°.\nθL ≈ ${fmt((a+b)/2,4)} − 0,266 ≈ ${fmt((a+b)/2-.266,4)}°.`);
    default:return '';
  }
}
