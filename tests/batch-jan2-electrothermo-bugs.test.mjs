import test from 'node:test';
import assert from 'node:assert/strict';
import { canWriteMeasurement, circuitMeasuredSeries, MEASUREMENT_JOURNAL_LIMIT, writeMeasurement, instrumentReading } from '../src/physics/electrothermoMeasurements.ts';
import { computeCircuit } from '../src/physics/circuits.ts';
import { computeCapacitor } from '../src/physics/capacitor.ts';
import { readInstrumentNumber } from '../src/labs/classical/instrumentNumber.ts';
import { encodeDraft, decodeDraft } from '../src/utils/savedLabStorage.ts';
import { circuits, capacitor } from '../src/utils/generatedDraftSchemas.ts';

const row=(rOhm,isClosed,id,sourceKey='labwork:9:1.5')=>{
 const m=computeCircuit({emfV:9,internalResistanceOhm:1.5,loadResistanceOhm:rOhm,isClosed});
 return {id,sourceKey,isClosed,rOhm,currentA:instrumentReading(m.currentA,3),voltageV:instrumentReading(m.terminalVoltageV,3),powerW:m.loadPowerW};
};
const matchesCircuit=(reading)=>(r)=>r.sourceKey===reading.sourceKey&&r.rOhm===reading.rOhm&&r.isClosed===reading.isClosed;

test('31st circuit reading does not evict the open-circuit observation or invalidate the lab answer',()=>{
 const open=row(4.5,false,0),hidden=row(3,true,999,'free:6:1');
 let records=[open,hidden];
 for(let i=1;i<=30;i++){
   const reading=row(i*3,true,i);
   records=writeMeasurement(records,reading,matchesCircuit(reading));
 }
 const current=records.filter(r=>r.sourceKey===open.sourceKey);
 assert.equal(current.length,31);assert.ok(current.includes(open));assert.ok(records.includes(hidden));
 assert.equal(circuitMeasuredSeries(current).openMeasured,true);
 assert.ok(Math.abs(circuitMeasuredSeries(current).reference-1.5)<.004);
 assert.deepEqual(decodeDraft(encodeDraft(records,circuits.allRecords),circuits.allRecords),records);
});

test('31st capacitor observation retains all earlier settings in the same and other series',()=>{
 let records=[];
 const read=(gap,voltage,id,key='free:200:1')=>{
   const m=computeCapacitor({areaCm2:200,gapMm:gap,epsilonR:1,isConnected:true,sourceVoltageV:voltage,isolatedChargeNc:0});
   return {id,key,voltage,charge:instrumentReading(m.chargeNc,3),gapMm:gap,invGap:1/gap,capPf:m.capacitancePf};
 };
 const match=(r)=>(old)=>old.key===r.key&&old.gapMm===r.gapMm&&old.voltage===r.voltage;
 const retained=read(.3,1,1);
 records=[retained,read(1,12,2,'free:300:4')];
 for(let i=1;i<=30;i++){
   const reading=read(Number((.3+((i-1)%27)*.1).toFixed(1)),i<28?2:3,i+2);
   records=writeMeasurement(records,reading,match(reading));
 }
 assert.equal(records.length,32);assert.ok(records.includes(retained));
 const redo={...retained,id:100};
 const result=writeMeasurement(records,redo,match(redo));
 assert.equal(result.length,32);assert.strictEqual(result[0],redo);assert.ok(!result.includes(retained));
 assert.deepEqual(decodeDraft(encodeDraft(result,capacitor.allRecords),capacitor.allRecords),result);
});

test('at the documented capacity new rows are rejected without erasing any previous rows; replacement and exportable persistence still work',()=>{
 const records=Array.from({length:MEASUREMENT_JOURNAL_LIMIT},(_,i)=>row(3,true,i,'free:'+i+':1'));
 const candidate=row(2,true,999999,'labwork:9:1.5');
 assert.equal(canWriteMeasurement(records,matchesCircuit(candidate)),false);
 assert.strictEqual(writeMeasurement(records,candidate,matchesCircuit(candidate)),records);
 const replace={...records[0],id:999999};
 assert.equal(canWriteMeasurement(records,matchesCircuit(replace)),true);
 const updated=writeMeasurement(records,replace,matchesCircuit(replace));
 assert.equal(updated.length,MEASUREMENT_JOURNAL_LIMIT);assert.strictEqual(updated[0],replace);assert.ok(updated.includes(records.at(-1)));
 // Use the real schema; a full valid journal survives storage and reload.
 const raw=encodeDraft(updated,circuits.allRecords);assert.ok(raw);
 assert.deepEqual(decodeDraft(raw,circuits.allRecords),updated);
});

test('the common numeric instrument accepts decimal comma, quantizes/clamps, and rejects incomplete or malformed values',()=>{
 const scale={min:.1,max:5,step:.1};
 assert.equal(readInstrumentNumber('2,3',scale),2.3);
 assert.equal(readInstrumentNumber('2,34',scale),2.3);
 assert.equal(readInstrumentNumber('0',scale),.1);
 assert.equal(readInstrumentNumber('99',scale),5);
 for(const s of ['','−','abc','2,3,4','NaN','Infinity'])assert.equal(readInstrumentNumber(s,scale),null);
});
