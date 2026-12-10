import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {evaluate} from '../src/checks.ts';
import {newFamilyProject} from '../src/connection-library.ts';
import {generateFamily} from '../src/geometry/families.ts';
import {example} from '../src/model.ts';
import {createProjectFile,readProjectFile} from '../src/project-file.ts';

const fixtures = ['lchs-w310-2-parafusos.json','lchs-w310-3-parafusos.json','lche-geometria.json','pbe-geometria.json'];
const sampleFamily = newFamilyProject('LCHE');

test('os exemplos dos dois formatos podem ser abertos, salvos e reabertos com os mesmos dados',async()=>{
  for(const name of fixtures){
    const resource=new URL(`../examples/${name}`,import.meta.url);
    const original=readFileSync(resource,'utf8');
    const loaded=await readProjectFile(new Blob([original]));
    assert.deepEqual(await readProjectFile(createProjectFile(loaded)),JSON.parse(original),name);
    assert.equal(readFileSync(resource,'utf8'),original);
  }
});

test('exportação e importação apontam a mesma combinação sem identificação',async()=>{
  for(const initial of [example,sampleFamily]){
    for(const name of ['', '   ']){
      const draft={...initial,loads:[initial.loads[0],{...initial.loads[0],name}]};
      const contents=JSON.stringify(draft);
      const file=new Blob([contents]);
      const diagnostic={message:'Preencha o campo Identificação da combinação 2.'};
      assert.throws(()=>createProjectFile(draft),diagnostic);
      await assert.rejects(readProjectFile(file),diagnostic);
      assert.equal(draft.loads[1].name,name);
      assert.equal(await file.text(),contents);
    }
  }
});

test('rascunhos com geometria incompatível reabrem e conservam os diagnósticos',async()=>{
  const lchs={...example,offsetZ:500};
  const family={...sampleFamily,parameters:{...sampleFamily.parameters,gage:198}};
  const lchsReopened=await readProjectFile(createProjectFile(lchs));
  const familyReopened=await readProjectFile(createProjectFile(family));
  assert.equal(lchsReopened.version,1);
  assert.equal(familyReopened.version,2);
  assert.deepEqual(lchsReopened,lchs);
  assert.deepEqual(familyReopened,family);
  const result=evaluate(lchsReopened);
  assert.ok(result.diagnostics.some(d=>d.level==='error' && /fora do trecho do pilar/.test(d.text)));
  assert.equal(result.combinations[0].checks.length,0);
  assert.equal(generateFamily(familyReopened).geometry,null);
});

test('JSON inválido, dimensão inválida e limite em bytes recebem mensagens específicas',async()=>{
  await assert.rejects(readProjectFile(new Blob(['{"version":'])),/JSON inválido/);
  assert.throws(()=>createProjectFile({...example,height:5001}),/campo Altura da chapa \[mm\]/);
  assert.throws(()=>createProjectFile({...sampleFamily,parameters:{...sampleFamily.parameters,gage:NaN}}),/campo Gabarito \[mm\]/);
  for(const initial of [example,sampleFamily]){
    const large={...initial,notes:'á'.repeat(125_000)};
    assert.throws(()=>createProjectFile(large),/excede 250 kB/);
    await assert.rejects(readProjectFile(new Blob([JSON.stringify(large)])),/excede 250 kB/);
  }
});
