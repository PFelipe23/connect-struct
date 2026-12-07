import assert from 'node:assert/strict';
import {test} from 'node:test';
import {summarizeVerification} from '../src/check-summary.ts';
import {evaluate} from '../src/checks.ts';
import {example} from '../src/model.ts';

const pendingIds = ['weld-reference', 'support'];

test('exemplo com três parafusos expõe as pendências de metal-base e de suporte', () => {
  const summary = summarizeVerification(evaluate(example), true);
  assert.equal(summary.status, 'parcial');
  assert.equal(summary.combinations[0].status, 'parcial');
  assert.deepEqual(summary.combinations[0].pending.map(check => check.id), pendingIds);
  assert.equal(summary.canApply, true);
  assert.ok(summary.governing);
});

test('excesso tem prioridade no projeto e preserva todas as pendências e combinações', () => {
  const load = example.loads[0];
  const result = evaluate({...example, count: 2, height: 155, loads: [
    {...load, name: 'Axial', N: 10},
    {...load, name: 'Cortante baixo', Vz: -10},
    {...load, name: 'Cortante alto'},
  ]});
  const summary = summarizeVerification(result, true);
  assert.equal(summary.status, 'excede');
  assert.deepEqual(summary.combinations.map(({name, status}) => [name,status]), [
    ['Axial', 'fora-do-dominio'], ['Cortante baixo', 'parcial'], ['Cortante alto', 'excede'],
  ]);
  assert.match(summary.combinations[0].reason ?? '', /somente Vz negativo/);
  assert.ok(summary.combinations[2].exceeded.some(check => check.id === 'bolt'));
  assert.deepEqual(summary.combinations[2].pending.map(check => check.id), pendingIds);
  assert.equal(summary.governing?.name, 'Cortante alto');
  assert.equal(summary.canApply, false);
});

test('combinações vazias, fora do domínio ou com entradas inválidas impedem conclusão e aplicação', () => {
  const load = example.loads[0];
  const result = evaluate({...example, loads: [load, {...load, N: 10}]});
  const outside = summarizeVerification(result, true);
  assert.equal(outside.status, 'fora-do-dominio');
  assert.equal(outside.canApply, false);

  const missing = summarizeVerification({...result, combinations: [{...result.combinations[0], checks: []}]}, true);
  assert.equal(missing.status, 'pendente');
  assert.match(missing.combinations[0].reason ?? '', /Nenhuma verificação implementada/);
  assert.equal(missing.canApply, false);
  assert.equal(summarizeVerification({...result, combinations: []}, true).canApply, false);

  const badLoad = summarizeVerification(evaluate({...example, loads: [{...load, Vz: NaN}]}), true);
  const badGeometry = summarizeVerification(evaluate({...example, height: 400}), false);
  assert.equal(badLoad.status, 'bloqueada');
  assert.equal(badGeometry.status, 'bloqueada');
  assert.ok(badGeometry.geometryErrors.length > 0);
});

test('sem execução na revisão atual, nenhuma verificação ou utilização antiga entra no resumo', () => {
  const summary = summarizeVerification(evaluate(example), false);
  assert.equal(summary.status, 'nao-executada');
  assert.equal(summary.combinations[0].status, 'nao-executada');
  assert.deepEqual(summary.combinations[0].pending, []);
  assert.deepEqual(summary.combinations[0].exceeded, []);
  assert.equal(summary.governing, null);
  assert.equal(summary.canApply, false);
});
