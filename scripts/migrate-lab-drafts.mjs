/** After merging lab changes: node scripts/migrate-lab-drafts.mjs [--dry-run]
 * Explicit allow-list. The TypeScript AST keeps existing initializer expressions,
 * generics and formatting intact. Validation schemas come from the actual merged
 * state types, not from demo values; missing/changed declarations are reported.
 */
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const ts=require(process.env.FIZLAB_TYPESCRIPT_API||'typescript');
if(!ts.createProgram)throw new Error('Need TypeScript 5 API: npm install --prefix /tmp/fizlab-migration-tools --no-save typescript@5.9.3; FIZLAB_TYPESCRIPT_API=/tmp/fizlab-migration-tools/node_modules/typescript node scripts/migrate-lab-drafts.mjs');
import fs from 'node:fs';
import path from 'node:path';
const root=process.cwd(), dry=process.argv.includes('--dry-run');
// Completed records and independent setup inputs, NEVER animation frames,
// accumulated telemetry, live counters, in-progress measurement/timestamp state.
const fields={
 archimedes:'mode liquid material customDensity bodyVolumeCm3 isSuspended targetSubmerged records',
 hooke:'mode massGrams stiffnessNm amplitudeCm extremeEnabled elasticLimitN records freeSetup',
 pendulum:'mode lengthM massGrams initialAngleDeg records',
 collisions:'mode m1Kg m2Kg u1Ms u2Ms restitution records',
 incline:'mode massKg angleDeg muStatic muKinetic pullForceN records',
 lever:'mode m1Kg l1M m2Kg l2M records freeSetup',
 circuits:'mode emfV internalR loadR isClosed allRecords labLoadR labClosed',
 capacitor:'mode freeArea freeGap freeEpsilon freeConnected freeVoltage isolatedChargeNc allRecords labGap',
 generator:'mode freeParams labParams records',
 gasLaws:'mode process moles volumeL temperatureK fixedPressureKpa records sessions',
 humidity:'mode initialTempC initialRhPct plateTempC bracket observedDew sessions',
 heatEngine:'mode pMinKpa pMaxKpa vMinL vMaxL recordedStates sessions',
 optics:'mode lensType focalLengthAbsCm objectDistanceCm objectHeightCm screenDistanceCm recordsByMode',
 refraction:'mode n1 n2 incidentDeg recordsByMode',
 diffraction:'mode freeL labL freeN freeM edge markers moved recordsByMode violetAnswer redAnswer',
 polarization:'mode angle source recordsByMode',
 young:'mode free range xMm order recordsByMode',
 dispersion:'mode paramsByMode distance targets records cursors',
 photoelectric:'mode wavelengthNm workFunctionEv intensityPct voltageV records recordContext',
 spectra:'mode nFrom nTo view reticle observed',
 radioactiveDecay:'mode initialCount halfLifeS seed records halfObservation',
 astronomy:'mode starMassSolar semiMajorAu eccentricity isRadialFall records',
 eclipses:'mode phaseDeg moonRadiusDeg offsetDeg inside outside',
 waves:'mode positions wavelength speed opening probe attempt',
};
// Potential future measurement tables in synthetic workshops (lever/heat engine/
// spectra/eclipses) may be added by other repair branches. A missing optional field
// is not a migration failure, but always reported.
const optional=new Set(['lever.records','lever.freeSetup','hooke.freeSetup','humidity.bracket','heatEngine.recordedStates','spectra.reticle','spectra.observed','eclipses.inside','eclipses.outside','radioactiveDecay.halfObservation','waves.attempt']);
const slug=d=>({gasLaws:'gas-laws',heatEngine:'heat-engine',radioactiveDecay:'radioactive-decay',waves:'wave-interference'})[d]??d;
// Bounds for SETUP parameters, not measured historical observations; bounds
// intentionally include legal presets/manual controls as well as range sliders.
const ranges={
 archimedes:{customDensity:[100,15000],bodyVolumeCm3:[20,350],targetSubmerged:[0,1],densityKgM3:[100,15000],viscosity:[.01,100]},
 hooke:{massGrams:[10,5000],stiffnessNm:[1,500],amplitudeCm:[0,25],elasticLimitN:[.1,100]},
 pendulum:{lengthM:[.15,2.5],massGrams:[20,2000],initialAngleDeg:[3,45]},
 collisions:{m1Kg:[.2,3],m2Kg:[.2,3],u1Ms:[-3,3],u2Ms:[-3,3],restitution:[0,1]},
 incline:{massKg:[.2,3],angleDeg:[5,60],muStatic:[.05,.9],muKinetic:[.05,.7],pullForceN:[0,25]},
 lever:{m1Kg:[.5,5],m2Kg:[.5,5],l1M:[.2,1],l2M:[.2,1]},
 circuits:{emfV:[1,12],internalR:[.1,5],loadR:[0,100],labLoadR:[0,100]},
 capacitor:{freeArea:[100,400],freeGap:[.3,3],freeEpsilon:[1,8],freeVoltage:[1,12],isolatedChargeNc:[0,2000],labGap:[.3,3]},
 generator:{turns:[1,200,true],magneticFieldT:[.05,.5],areaCm2:[10,200],frequencyHz:[0,5],resistanceOhm:[5,100]},
 gasLaws:{moles:[.01,.08],volumeL:[.25,3],temperatureK:[250,600],fixedPressureKpa:[50,250]},
 humidity:{initialTempC:[5,40],initialRhPct:[10,100],plateTempC:[0,40],dryC:[0,40],wetC:[0,40]},
 heatEngine:{pMinKpa:[1,240],pMaxKpa:[50,240],vMinL:[.1,2.8],vMaxL:[1,2.8],phase:[0,1e6]},
 optics:{focalLengthAbsCm:[10,50],objectDistanceCm:[5,150],objectHeightCm:[1,10],screenDistanceCm:[10,150]},
 refraction:{n1:[1,2.4],n2:[1,2.4],incidentDeg:[0,89.9]},
 diffraction:{freeL:[20,50],labL:[20,50],freeN:[50,150],freeM:[1,3,true],left:[0,15],right:[0,15]},
 polarization:{angle:[0,180],source:[20,100]},
 young:{wavelengthNm:[380,700],separationMm:[.15,.5],distanceM:[.5,2],slitWidthUm:[1,500],range:[1,150],xMm:[-150,150],order:[-100,100,true]},
 dispersion:{apexDeg:[40,65],incidenceDeg:[0,80],distance:[1.4,4],free:[-180,180],labwork:[-180,180]},
 photoelectric:{wavelengthNm:[200,750],workFunctionEv:[1.5,5],intensityPct:[0,100],voltageV:[-6,6]},
 spectra:{nFrom:[1,6,true],nTo:[1,6,true],from:[1,6,true],to:[1,6,true],reticle:[380,750],nm:[380,750]},
 radioactiveDecay:{initialCount:[1,8192,true],halfLifeS:[1,20],seed:[0,4294967295,true],halfObservation:[0,200]},
 astronomy:{starMassSolar:[.5,3],semiMajorAu:[.2,3],eccentricity:[0,.9]},
 eclipses:{phaseDeg:[0,360],moonRadiusDeg:[.23,.29],offsetDeg:[0,.6],inside:[0,.6],outside:[0,.6]},
 waves:{wavelength:[8,34],speed:[6,42],opening:[6,60],x:[0,240],y:[0,140],attempt:[0,1e9,true]},
};
const c=ts.readConfigFile(path.join(root,'tsconfig.app.json'),ts.sys.readFile);if(c.error)throw new Error('Cannot read tsconfig');
const config=ts.parseJsonConfigFileContent(c.config,ts.sys,root);
const program=ts.createProgram(config.fileNames,{...config.options,strictNullChecks:true});const checker=program.getTypeChecker();
const schemaByFile={}; const warnings=[];const changes=[];
const describe=(type,limits,chain=[],depth=0)=>{
 if(depth>10)throw new Error('schema depth exceeded');
 const flags=type.flags; const name=chain.at(-1),isHistory=chain.some(p=>/record/i.test(p));const bounds=isHistory?undefined:limits[name];
 if(flags&ts.TypeFlags.NumberLiteral||flags&ts.TypeFlags.StringLiteral)return {const:type.value};
 if(flags&ts.TypeFlags.BooleanLiteral)return {const:checker.typeToString(type)==='true'};
 if(flags&ts.TypeFlags.Number)return bounds?{number:bounds.slice(0,2),...(bounds[2]?{integer:true}:{})}:'number';
 if(flags&ts.TypeFlags.String)return 'string';
 if(flags&ts.TypeFlags.Boolean)return 'boolean';
 if(flags&ts.TypeFlags.Null)return 'null';
 if(type.isUnion()){
  const types=type.types.filter(t=>!(t.flags&ts.TypeFlags.Undefined));if(types.length===1)return describe(types[0],limits,chain,depth+1);
  return {anyOf:types.map(t=>describe(t,limits,chain,depth+1))};
 }
 if(checker.isTupleType(type))return {tuple:checker.getTypeArguments(type).map(t=>describe(t,limits,[...chain,'[]'],depth+1))};
 if(checker.isArrayType(type)){
  const element=checker.getIndexTypeOfType(type,ts.IndexKind.Number);if(!element)throw new Error('array without element type');
  return {array:describe(element,limits,[...chain,'[]'],depth+1)};
 }
 if(flags&(ts.TypeFlags.Object|ts.TypeFlags.Intersection)){
  if(type.getCallSignatures().length||type.getConstructSignatures().length||checker.getIndexInfosOfType(type).length)throw new Error('unsupported function or index record '+checker.typeToString(type));
  const object={},optional=[];
  for(const prop of type.getProperties()){
   const key=prop.getName();const loc=prop.valueDeclaration??prop.declarations?.[0];
   const propType=loc?checker.getTypeOfSymbolAtLocation(prop,loc):checker.getTypeOfPropertyOfType(type,key);
   if(!propType)throw new Error(`unknown property ${key}`);
   object[key]=describe(propType,limits,[...chain,key],depth+1);
   if(prop.flags&ts.SymbolFlags.Optional)optional.push(key);
  }
  if(!Object.keys(object).length)throw new Error('empty object '+checker.typeToString(type));
  return {object,...(optional.length?{optional}:{})};
 }
 throw new Error('unsupported type '+checker.typeToString(type));
};
const apply=(text,edits)=>edits.sort((a,b)=>b.start-a.start).reduce((s,e)=>s.slice(0,e.start)+e.text+s.slice(e.end),text);
for(const [dir,raw] of Object.entries(fields)){
 const names=raw.split(' '), wanted=new Set(names), base=path.join(root,'src/labs',dir);
 const file=fs.readdirSync(base).find(n=>/Lab\.tsx$/.test(n));const filePath=path.join(base,file),sf=program.getSourceFile(filePath);
 if(!sf){warnings.push(`${dir}: missing module`);continue;}
 const before=sf.text,edits=[],found=new Set(),schemas={};
 const replace=(start,end,text)=>edits.push({start,end,text});
 const setUp=(name,expr,type,restore='')=>{
  const schema=describe(type,ranges[dir]??{},[name]);schemas[name]=schema;found.add(name);
  const initializer=expr.arguments[expr.expression.getText(sf)==='useSavedLabState'?2:0]?.getText(sf);
  if(!initializer)throw new Error('missing initializer');
  const generic=expr.typeArguments?.length?`<${expr.typeArguments.map(x=>x.getText(sf)).join(',')}>`:'';
  return `useSavedLabState${generic}('${slug(dir)}','${name}',${initializer},draftSchemas.${name}${restore})`;
 };
 let sessionConverted=false,freeSetupConverted=false;
 function visit(node){
  if(ts.isVariableDeclaration(node)&&node.initializer&&ts.isCallExpression(node.initializer)){
   const expr=node.initializer,callee=expr.expression.getText(sf);
   // Explicitly migrate the two saved mode snapshots and the thermal setup
   // snapshot. In-progress clock/phase is reset on restoring from disk.
   if(ts.isIdentifier(node.name)&&node.name.text==='sessions'&&wanted.has('sessions')&&callee==='useRef'){
    try{
     const type=checker.getTypeFromTypeNode(expr.typeArguments[0]);
     const restore=dir==='heatEngine'?`,value=>Object.fromEntries(Object.entries(value).map(([m,v])=>[m,{...v,phase:0,isPaused:false,activeCorner:null}]))`:'';
     const text=setUp('sessions',expr,type,restore);
     replace(node.getStart(sf),node.end,`[sessions,setSessions]=${text}`);sessionConverted=true;
    }catch(error){warnings.push(`${dir}.sessions: ${error.message}`);}
   }else if(ts.isIdentifier(node.name)&&node.name.text==='freeSetup'&&wanted.has('freeSetup')&&callee==='useRef'){
    try{const type=checker.getTypeAtLocation(expr.arguments[0]);const text=setUp('freeSetup',expr,type);replace(node.getStart(sf),node.end,`[freeSetup,setFreeSetup]=${text}`);freeSetupConverted=true;}catch(error){warnings.push(`${dir}.freeSetup: ${error.message}`);}
   }else if(ts.isArrayBindingPattern(node.name)&&node.name.elements[0]&&ts.isIdentifier(node.name.elements[0].name)){
    const name=node.name.elements[0].name.text;
    if(wanted.has(name)&&['useState','useSavedLabState'].includes(callee)){
     if(found.has(name)){warnings.push(`${dir}.${name}: duplicate declaration`);return;}
     try{
      const type=checker.getTypeAtLocation(node.name.elements[0].name);
      let restore='';if(dir==='archimedes'&&name==='liquid')restore=',value=>LIQUIDS.find(item=>item.id===value.id)??LIQUIDS[0]';
      if(dir==='archimedes'&&name==='material')restore=',value=>MATERIALS.find(item=>item.id===value.id)??MATERIALS[2]';
      const text=setUp(name,expr,type,restore);
      replace(expr.getStart(sf),expr.end,text);
     }catch(error){found.delete(name);warnings.push(`${dir}.${name}: ${error.message}`);}
    }else if((name==='records'||name==='recordsByMode'||name==='allRecords')&&callee==='useState')warnings.push(`${dir}.${name}: observation field NOT on allow-list; review`);
   }
  }
  ts.forEachChild(node,visit);
 }
 visit(sf);
 for(const name of names)if(!found.has(name))warnings.push(`${dir}.${name}: ${optional.has(`${dir}.${name}`)?'optional ':''}not migrated (absent/changed declaration)`);
 if(!found.size)continue;
 let after=apply(before,edits);
 if(sessionConverted){
  let assignments=0;
  after=after.replace(/sessions\.current\[mode\]\s*=\s*(\{[^}]+\});/g,(_match,value)=>{assignments++;return `setSessions(prev=>({...prev,[mode]:${value}}));`;});
  if(assignments!==1)throw new Error(`${dir}: unexpected mutable sessions assignment count ${assignments}; no files have been written`);
  after=after.replaceAll('sessions.current[','sessions[');
 }
 if(freeSetupConverted){
  let assignments=0;after=after.replace(/freeSetup\.current\s*=\s*(\{[^}]+\});/g,(_match,value)=>{assignments++;return `setFreeSetup(${value});`;});
  if(assignments!==1)throw new Error(`${dir}: unexpected mutable freeSetup assignment count ${assignments}`);
  after=after.replaceAll('freeSetup.current','freeSetup');
 }
 if(dir==='waves'&&after.includes('setMode(m);setProbe(null);')&&!after.includes('setMode(m);setProbe(null);setAttempt('))after=after.replace('setMode(m);setProbe(null);','setMode(m);setProbe(null);setAttempt(v=>v+1);');
 if(dir==='waves'&&after.includes(`<WaveChallenge key={challengeKey(params,speed)+':'+attempt}`)&&!after.includes(' contextKey='))after=after.replace(`<WaveChallenge key={challengeKey(params,speed)+':'+attempt}`,`<WaveChallenge key={challengeKey(params,speed)+':'+attempt} contextKey={challengeKey(params,speed)+':'+attempt} params={params}`);
 // Counter IDs must be unique relative to restored observations, not just this tab.
 for(const counter of ['recordCounter','sampleCounter'])if(new RegExp(`\\b${counter}\\b`).test(after)){
  after=after.replace(new RegExp(`let ${counter}\\s*=\\s*0;\\s*`),'').replace(new RegExp(`\\+\\+${counter}\\b`),'Math.max(Date.now(),...prev.map(r=>r.id+1))');
  if(after.includes(counter))throw new Error(`${dir} counter migration needs review`);
 }
 // The photoelectric series is sorted by voltage for display. Chronology is
 // independent of plot ordering, so pass the newest record separately.
 if(dir==='photoelectric'&&after.includes('mode="scatter-line"')&&!after.includes('latestPoint=')){
  after=after.replace('mode="scatter-line"','mode="scatter-line" latestPoint={activeRecords[0] ? {x:activeRecords[0].voltageV,y:activeRecords[0].currentMa} : undefined}');
 }
 if(!after.includes('import { useSavedLabState }'))after=`import { useSavedLabState } from '../../utils/useSavedLabState';\nimport { ${dir} as draftSchemas } from '../../utils/generatedDraftSchemas';\n`+after;
 // Remove an obsolete React hook import only when no use of it remains.
 for(const hook of ['useState','useRef'])if(!new RegExp(`\\b${hook}\\s*(?:<|\\()`).test(after))after=after.replace(/import (React,\s*)?\{([^}]*)\} from 'react';/,(_m,react,items)=>{const rest=items.split(',').map(s=>s.trim()).filter(s=>s&&s!==hook).join(', ');return rest?`import ${react??''}{ ${rest} } from 'react';`:`import React from 'react';`;});
 schemaByFile[dir]=schemas;changes.push([filePath,after]);
 console.log(`${dir}: ${[...found].join(', ')}`);
}
const challenge=path.join(root,'src/labs/waves/WaveChallenge.tsx');
if(fs.existsSync(challenge)){
 let source=fs.readFileSync(challenge,'utf8');
 if(!source.includes('useScopedSavedLabState')){
  const props="{ reading, onPlaceProbe }: { reading: ProbeReading | null; onPlaceProbe: () => void }";
  if(!source.includes(props)||!source.includes('useState<Findings>({})')||!source.includes('useState<number|null>(null)'))warnings.push('wave challenge moved; review contextual observations');
  else{
   source="import { useScopedSavedLabState } from '../../utils/useSavedLabState';\nimport type { DraftSchema } from '../../utils/savedLabStorage';\nimport type { WaveParams } from './wavePhysics';\n"+source;
   source=source.replace('import { classifyReading,','import { measureInterference, classifyReading,');
   source=source.replace(props,"{ reading, onPlaceProbe, contextKey, params }: { reading: ProbeReading | null; onPlaceProbe: () => void; contextKey:string; params:WaveParams }");
   const readingSchema="{object:{point:{object:{x:{number:[0,240]},y:{number:[0,140]}}},amplitude:{number:[0,2.01]},delta:{number:[0,300]},wavelength:{number:[8,34]}}} satisfies DraftSchema";
   source=source.replace('  const [findings, setFindings] = useState<Findings>({});',`  const readingSchema=${readingSchema};\n  const [findings, setFindings] = useScopedSavedLabState<Findings>('wave-interference','findings',contextKey,{}, {object:{enhancement:readingSchema,cancellation:readingSchema},optional:['enhancement','cancellation']},saved=>{let verified:Findings={};for(const kind of ['enhancement','cancellation'] as const){const row=saved[kind];const actual=row?measureInterference(params,row.point):null;if(actual&&classifyReading(actual)===kind)verified=recordFinding(verified,actual);}return verified;});`);
   source=source.replace('useState<number|null>(null)',"useScopedSavedLabState<number|null>('wave-interference','answer',contextKey,null,{anyOf:['null',{number:[0,2],integer:true}]})");changes.push([challenge,source]);
  }
 }
}
const provider=path.join(root,'src/App.tsx');const app=fs.readFileSync(provider,'utf8');
if(app.includes('<WorkDraftProvider>'))changes.push([provider,app.replace('<WorkDraftProvider>','<WorkDraftProvider labId={id}>')]);
else if(!app.includes('<WorkDraftProvider labId={id}>'))warnings.push('App: verify WorkDraftProvider receives stable labId');
const generated='/** Generated by scripts/migrate-lab-drafts.mjs. Do not edit by hand. */\nimport type { DraftSchema } from "./savedLabStorage";\n'+Object.entries(schemaByFile).map(([dir,value])=>`export const ${dir} = ${JSON.stringify(value)} satisfies Record<string,DraftSchema>;`).join('\n')+'\n';
for(const warning of warnings)console.warn('REVIEW:',warning);
console.log(`Prepared ${changes.length} modules + schema file. ${warnings.length} review notes. ${dry?'Dry run: no files written.':''}`);
if(!dry){for(const [f,s] of changes)fs.writeFileSync(f,s);fs.writeFileSync(path.join(root,'src/utils/generatedDraftSchemas.ts'),generated);}
