import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {example} from '../src/model.ts';
import {evaluate} from '../src/checks.ts';
import {createProjectFile,readProjectFile} from '../src/project-file.ts';

test('os exemplos publicados podem ser abertos, salvos e reabertos sem alterar os dados',async()=>{
  for(const count of [2,3]){
    const resource=new URL(`../examples/lchs-w310-${count}-parafusos.json`,import.meta.url);
    const original=readFileSync(resource,'utf8');
    const loaded=await readProjectFile(new Blob([original]));
    assert.deepEqual(await readProjectFile(createProjectFile(loaded)),JSON.parse(original));
    assert.equal(readFileSync(resource,'utf8'),original);
  }
});

test('exportação e importação de projetos sem identificação apontam a mesma combinação',async()=>{
  for(const name of ['', '   ']){
    const draft={...example,loads:[example.loads[0],{...example.loads[0],name}]};
    const contents=JSON.stringify(draft);
    const file=new Blob([contents]);
    const diagnostic={message:'Combinação 2: preencha o campo Identificação.'};
    assert.throws(()=>createProjectFile(draft),diagnostic);
    await assert.rejects(readProjectFile(file),diagnostic);
    assert.equal(draft.loads[1].name,name);
    assert.equal(await file.text(),contents);
  }
});

test('rascunho com geometria incompatível reabre e conserva o diagnóstico de cálculo',async()=>{
  const draft={...example,offsetZ:500};
  const reopened=await readProjectFile(createProjectFile(draft));
  assert.deepEqual(reopened,draft);
  const result=evaluate(reopened);
  assert.ok(result.diagnostics.some(d=>d.level==='error' && /fora do trecho do pilar/.test(d.text)));
  assert.equal(result.combinations[0].checks.length,0);
});

test('arquivo malformado, dimensão inválida e limite em bytes recebem mensagens específicas',async()=>{
  await assert.rejects(readProjectFile(new Blob(['{"version":'])),/JSON inválido/);
  assert.throws(()=>createProjectFile({...example,height:5001}),/Altura da chapa \[mm\]:/);
  const tooLarge={...example,notes:'á'.repeat(125_000)};
  assert.throws(()=>createProjectFile(tooLarge),/excede 250 kB/);
  await assert.rejects(readProjectFile(new Blob([JSON.stringify(tooLarge)])),/excede 250 kB/);
});
