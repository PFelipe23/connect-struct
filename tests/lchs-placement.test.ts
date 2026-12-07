import assert from 'node:assert/strict';
import {test} from 'node:test';
import {columnSegment,example} from '../src/model.ts';
import {evaluate,profiles} from '../src/checks.ts';

test('chapa e filetes precisam ficar dentro do trecho vertical do pilar',()=>{
  const beam=profiles.find(profile=>profile.name===example.beam);
  const column=profiles.find(profile=>profile.name===example.column);
  assert.ok(beam && column);
  // Trecho de 573 mm centrado em z = 0 e chapa de 230 mm: (573−230)/2 = 171,5 mm.
  assert.deepEqual(columnSegment(example,beam,column),{length:573,maxOffset:171.5,fits:true});
  const baseline=evaluate(example);
  assert.equal(baseline.combinations[0].table?.rd,120);
  for(const offsetZ of [-171.5,171.5]){
    const atLimit=evaluate({...example,offsetZ});
    assert.ok(atLimit.diagnostics.every(diagnostic=>diagnostic.level!=='error'));
    assert.deepEqual(atLimit.combinations[0].checks,baseline.combinations[0].checks);
  }
  for(const offsetZ of [-171.501,171.501,500]){
    const outside=evaluate({...example,offsetZ});
    assert.ok(outside.diagnostics.some(diagnostic=>diagnostic.level==='error' && /deslocamento vertical.*171,5 mm/.test(diagnostic.text)));
    assert.equal(outside.combinations[0].checks.length,0);
    assert.equal(outside.combinations[0].table,null);
  }
});
