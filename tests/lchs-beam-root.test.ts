import assert from 'node:assert/strict';
import {test} from 'node:test';
import {example,parseProject} from '../src/model.ts';
import {evaluate} from '../src/checks.ts';

function assertInvalidRoot(project: typeof example, message: RegExp) {
  const result=evaluate(project);
  const errors=result.diagnostics.filter(d=>d.level==='error'&&message.test(d.text));
  assert.equal(errors.length,1);
  assert.throws(()=>parseProject(project),{message:errors[0].text});
  assert.equal(result.combinations[0].checks.length,0);
  assert.equal(result.combinations[0].table,null);
}

test('edição e importação rejeitam valores negativos, não finitos e superiores a 100 mm',()=>{
  for(const beamRoot of [-3,NaN,-Infinity,Infinity,100.01]){
    assertInvalidRoot({...example,beamRoot},/Raio da raiz da viga: informe um número finito entre 0 e 100 mm/);
  }
});

test('o raio físico tem limite estrito pela altura e inclusivo pelo balanço da mesa',()=>{
  // W 150 x 37.1 (H): 162/2 − 11,6 = 69,4 mm de altura disponível de cada lado.
  const shortBeam={...example,beam:'W 150 x 37.1 (H)'};
  assertInvalidRoot({...shortBeam,beamRoot:69.4},/menor que 69,4 mm.*altura livre/);
  assert.equal(parseProject({...shortBeam,beamRoot:69.399}).beamRoot,69.399);

  // W 310 x 21.0: (101 − 5,1)/2 = 47,95 mm de balanço de cada lado da alma.
  assertInvalidRoot({...example,beamRoot:47.951},/exceder 47,95 mm.*balanço da mesa/);
  const narrowPassage=parseProject({...example,beamRoot:47.95});
  assert.equal(narrowPassage.beamRoot,47.95);
  const result=evaluate(narrowPassage);
  assert.ok(result.diagnostics.some(d=>d.level==='error'&&d.text.startsWith('A chapa invade')));
  assert.ok(result.diagnostics.every(d=>!d.text.startsWith('Raio da raiz da viga incompatível')));
  assert.equal(result.combinations[0].checks.length,0);
});

test('raio ausente mantém a pendência e zero confirmado mantém o cálculo do exemplo',()=>{
  const missing=evaluate(parseProject(example));
  const zero=evaluate(parseProject({...example,beamRoot:0}));
  const hasRootPending=(result:ReturnType<typeof evaluate>)=>result.diagnostics.some(
    d=>d.level==='pending'&&d.text.startsWith('Raio da raiz da viga ausente'),
  );
  assert.equal(hasRootPending(missing),true);
  assert.equal(hasRootPending(zero),false);
  assert.equal(zero.combinations[0].table?.rd,120);
  assert.deepEqual(zero.combinations[0].checks,missing.combinations[0].checks);
});
