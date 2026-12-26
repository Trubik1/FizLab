import assert from 'node:assert/strict';
import test from 'node:test';
import {computeCircuit} from '../src/physics/circuits.ts';
import {computeCapacitor} from '../src/physics/capacitor.ts';
import {advanceGeneratorAngle,evaluateGeneratorAtAngle,evaluateGenerator} from '../src/physics/generator.ts';
const close = (a,b,t=1e-9)=>assert.ok(Math.abs(a-b)<=t*Math.max(1,Math.abs(a),Math.abs(b)),`${a} != ${b}`);

test('circuit terminals differ from the load when open; energy balances for all control ranges',()=>{
 for (const emfV of [1,6,9,12])for (const internalResistanceOhm of [.1,1,1.5,5])for(const loadResistanceOhm of [0,.5,1,5,30,100]){
   const params={emfV,internalResistanceOhm,loadResistanceOhm,isClosed:true};
   const c=computeCircuit(params),o=computeCircuit({...params,isClosed:false});
   close(c.currentA,emfV/(internalResistanceOhm+loadResistanceOhm));
   close(c.terminalVoltageV,c.currentA*loadResistanceOhm);
   close(c.loadVoltageV,c.terminalVoltageV);
   close(c.totalPowerW,c.loadPowerW+c.internalPowerW);
   close(c.efficiencyPct,loadResistanceOhm/(internalResistanceOhm+loadResistanceOhm)*100);
   assert.equal(c.isShortCircuit,loadResistanceOhm===0);
   assert.equal(o.currentA,0);assert.equal(o.loadVoltageV,0);assert.equal(o.terminalVoltageV,emfV);
   assert.equal(o.efficiencyPct,null);assert.equal(o.isShortCircuit,false);
 }
});

test('capacitor conserves charge when isolated, field and energy have consistent SI units',()=>{
 for(const areaCm2 of [100,125,200,400])for(const gapMm of [.3,1,2,3])for(const epsilonR of [1,4,8])for(const sourceVoltageV of [1,12]) {
   const params={areaCm2,gapMm,epsilonR,sourceVoltageV,isConnected:true,isolatedChargeNc:0};
   const c=computeCapacitor(params);
   close(c.capacitancePf,.88541878*areaCm2*epsilonR/gapMm);
   close(c.energyNj,c.chargeNc*c.voltageV/2);
   close(c.fieldStrengthVm,1000*c.voltageV/gapMm);
   const isolated=computeCapacitor({...params,isConnected:false,isolatedChargeNc:c.chargeNc,epsilonR:epsilonR*2});
   close(isolated.chargeNc,c.chargeNc);close(isolated.voltageV,c.voltageV/2);close(isolated.energyNj,c.energyNj/2);
 }
});

const gen={turns:100,magneticFieldT:.2,areaCm2:100,frequencyHz:2,resistanceOhm:10,direction:1};
test('generator reverse at a fixed rotor angle inverts emf without changing flux',()=>{
 for(const N of [10,100,200])for(const B of [.05,.2,.5])for(const f of [.5,2,5])for(const theta of [0,.2,Math.PI/2,2.1,3.2,5.4]){
   const p={...gen,turns:N,magneticFieldT:B,frequencyHz:f};
   const a=evaluateGeneratorAtAngle(p,theta),r=evaluateGeneratorAtAngle({...p,direction:-1},theta);
   close(a.emfV,-r.emfV);close(a.currentA,-r.currentA);close(a.fluxMwb,r.fluxMwb);
   close(a.peakEmfV,N*B*.01*2*Math.PI*f);close(a.rmsCurrentA,a.peakEmfV/Math.SQRT2/p.resistanceOhm);
   const next=advanceGeneratorAngle(theta,p,1e-6);
   const future=evaluateGeneratorAtAngle(p,next);
   const past=evaluateGeneratorAtAngle(p,advanceGeneratorAngle(theta,{...p,direction:-1},1e-6));
   close(a.emfV,-N*(future.fluxMwb-past.fluxMwb)/2e-6/1000,1e-7);
 }
});
test('stopping and changing generator speed do not reset angle; reset to reference starts from zero',()=>{
 const phi=advanceGeneratorAngle(0,gen,.125);
 const atStop={...gen,frequencyHz:0};
 close(phi,Math.PI/2);close(advanceGeneratorAngle(phi,atStop,7),phi);
 close(evaluateGeneratorAtAngle(atStop,phi).emfV,0);
 close(evaluateGeneratorAtAngle(atStop,phi).fluxMwb,evaluateGeneratorAtAngle(gen,phi).fluxMwb);
 close(advanceGeneratorAngle(phi,{...gen,direction:-1},.125),0);
 close(evaluateGenerator(gen,.125).emfV,evaluateGeneratorAtAngle(gen,phi).emfV);
});
