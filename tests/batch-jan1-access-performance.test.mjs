import assert from 'node:assert/strict';
import test from 'node:test';
import { workEvidence, sameWorkEvidence, workEvidenceChanged } from '../src/components/common/workEvidence.ts';
import { encodeDraft,decodeDraft } from '../src/utils/savedLabStorage.ts';

const rowA=['0.50','199.5','300','99.75'], rowB=['1.00','99.8','300','99.8'];
const table={title:'Таблица замеров',headers:['V, л','p, кПа','T, K','pV, Дж'],context:'T=300 K; ν=0.04 моль',rows:[rowA,rowB],rowIds:['101','102']};
const evidence=t=>workEvidence('gas-laws',[t],[]);
test('verification evidence is order-independent and retains unique readings, not a constant alone',()=>{
 const a=evidence(table);
 assert.equal(sameWorkEvidence(a,evidence({...table,title:'Журнал',rows:[rowB,rowA],rowIds:['102','101']})),true);
 assert.equal(sameWorkEvidence(a,evidence({...table,rowIds:['101','103']})),false);
 assert.equal(sameWorkEvidence(a,evidence({...table,context:'T=300 K; ν=0.05 моль'})),false);
 assert.equal(sameWorkEvidence(a,evidence({...table,rows:[rowA]})),false);
 assert.equal(sameWorkEvidence(undefined,a),false);
 assert.equal(sameWorkEvidence(a,null),false);
});
test('standalone recorded notes are evidence, and a missing observation cannot certify a known one',()=>{
 const a=workEvidence('humidity',[],[{label:'Сухое зеркало',value:'16,8 °C'},{label:'Первые капли',value:'16,7 °C'}]);
 assert.equal(sameWorkEvidence(a,workEvidence('humidity',[],[])),false);
 assert.equal(sameWorkEvidence(a,workEvidence('humidity',[],[{label:'Сухое зеркало',value:'16,9 °C'},{label:'Первые капли',value:'16,7 °C'}])),false);
});
test('exact evidence from a long journal round-trips through bounded local draft storage',()=>{
 const rows=Array.from({length:120},(_,i)=>[String(i),String(i*2)]);
 const signature=workEvidence('circuits',[{...table,rows,rowIds:rows.map((_,i)=>String(i+1))}],[]);
 assert.ok(signature.length>1);
 assert.ok(signature.every(part=>part.length<=1000));
 const schema={object:{answer:{object:{evidence:{array:'string'}}}}};
 const draft={answer:{evidence:signature}};
 assert.deepEqual(decodeDraft(encodeDraft(draft,schema),schema),draft);
});
test('a changing live sensor text does not trigger expensive work-evidence scans, journal rows do',()=>{
 // Minimal DOM shape reproduces MutationRecord targeting semantics.
 const original=globalThis.Element;
 class ElementStub {
  constructor(inTable=false){this.inTable=inTable;this.nodeType=1;this.textContent='';}
  closest(){return this.inTable?this:null}
  matches(){return false}
  querySelector(){return null}
  querySelectorAll(){return []}
 }
 globalThis.Element=ElementStub;
 try {
  const journal=new ElementStub(true),sensor=new ElementStub(false);
  assert.equal(workEvidenceChanged([{target:journal,addedNodes:[],removedNodes:[]}]),true);
  assert.equal(workEvidenceChanged([{target:{parentElement:sensor},addedNodes:[],removedNodes:[]}]),false);
 } finally {if(original)globalThis.Element=original;else delete globalThis.Element}
});
