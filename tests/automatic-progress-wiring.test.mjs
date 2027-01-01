import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Contract regression: every standard guided panel must opt in to measured
// steps, and the custom panels must expose the same workspace progress/next
// step contract. Individual physics/reference functions have their own tests;
// this catches forgetting to wire a newly added guided work into the UI.
const labsRoot = fileURLToPath(new URL('../src/labs/', import.meta.url));
function sources(dir) {
  return readdirSync(dir,{withFileTypes:true}).flatMap(entry=>{
    const path=join(dir,entry.name);
    return entry.isDirectory()?sources(path):entry.name.endsWith('.tsx')?[path]:[];
  });
}
const text = path=>readFileSync(path,'utf8');

test('all 22 standard lab work panels derive completion automatically',()=>{
  const panels=sources(labsRoot).filter(path=>text(path).includes('<LabWorkPanel'));
  assert.equal(panels.length,22);
  for(const path of panels){
    const source=text(path);
    assert.match(source,/<LabWorkPanel[\s\S]*?automaticSteps=\{/u,path);
    // Lever's pre-answer stages already have precise measurement conditions;
    // the remaining panels include their calculation as a final answer step.
    if(!path.endsWith('LeverLab.tsx'))assert.match(source,/<LabWorkPanel[\s\S]*?automaticAnswerStep/u,path);
  }
});

test('diffraction and wave challenge expose measurement-based progress and next hint',()=>{
  for(const path of ['diffraction/DiffractionLab.tsx','waves/WaveChallenge.tsx']){
    const source=text(join(labsRoot,path));
    assert.match(source,/data-workspace-task[\s\S]*?data-workspace-next=\{/u,path);
    assert.match(source,/<progress aria-label="Выполнение работы" value=\{/u,path);
    assert.match(source,/data-automatic-step=/u,path);
  }
  const diffraction=text(join(labsRoot,'diffraction/DiffractionLab.tsx'));
  assert.match(diffraction,/completedSchoolDistances\(records\.filter\(alignedRow\)\)/u);
  assert.match(diffraction,/ready&&schoolAttemptMatches\(checkedAttempt,attempt\)\?evaluateWork\(\):null/u);
  const waves=text(join(labsRoot,'waves/WaveChallenge.tsx'));
  assert.match(waves,/completed&&answer===0/u);
});
