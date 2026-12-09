import assert from 'node:assert/strict';
import {test} from 'node:test';
import {familyIds,newFamilyProject,parseFamilyProject,zeroLoad} from '../src/connection-library.ts';
import {planeAxes} from '../src/geometry/assembly.ts';
import type {Solid} from '../src/geometry/assembly.ts';
import {basePressure,generateFamily,transferFamilyLoad} from '../src/geometry/families.ts';
import {example,parseProject} from '../src/model.ts';

const expected = {LCHE:[4,2], LCPP:[6,0], LCSP:[4,2], LMPA:[6,3], 'LMPA-S':[8,3], LMSS:[6,4],
  LT:[4,0], LMTS:[25,0], EP1:[4,3], EP2:[4,6], PBR:[2,4], PBE:[4,4]};

test('as doze novas montagens abrem, salvam e mantêm eixos de fixadores compatíveis com os furos',()=>{
  assert.deepEqual([...familyIds].sort(),Object.keys(expected).sort());
  for (const id of familyIds) {
    const p=newFamilyProject(id), reopened=parseFamilyProject(JSON.parse(JSON.stringify(p)));
    assert.deepEqual(reopened,p);
    const {geometry,errors}=generateFamily(p);
    assert.ok(geometry,`${id}: ${errors.join('; ')}`);
    assert.deepEqual([geometry.connectors.length,geometry.welds.length],expected[id],id);
    const entities=[...geometry.solids,...geometry.connectors,...geometry.welds];
    assert.equal(new Set(entities.map(e=>e.id)).size,entities.length,id);
    for (const fastener of geometry.connectors) {
      const penetrated:Solid[]=geometry.solids.filter(solid=>solid.holes.some(hole=>hole.id===fastener.id));
      assert.ok(penetrated.length>=1,fastener.id);
      for (const solid of penetrated) {
        const hole=solid.holes.find(h=>h.id===fastener.id)!;
        for (const axis of planeAxes[solid.axis]) {
          assert.equal(fastener.from[axis],hole.at[axis]);
          assert.equal(fastener.to[axis],hole.at[axis]);
        }
        const [start,end]=[fastener.from[solid.axis],fastener.to[solid.axis]].sort((a,b)=>a-b);
        assert.ok(start<=solid.center[solid.axis]-solid.depth/2+1e-8,solid.id);
        assert.ok(end>=solid.center[solid.axis]+solid.depth/2-1e-8,solid.id);
      }
    }
  }
  assert.equal(parseProject(JSON.parse(JSON.stringify(example))).version,1);
});

test('LCHE corresponde ao gabarito histórico, e edição inválida bloqueia a montagem',()=>{
  const initial=newFamilyProject('LCHE');
  const solid=generateFamily(initial).geometry!.solids.find(s=>s.component==='chapa')!;
  assert.equal(solid.depth,6.3);
  assert.deepEqual(solid.holes.map(h=>h.at),[[0,-60,55],[0,60,55],[0,-60,-20],[0,60,-20]]);
  const changed={...initial,parameters:{...initial.parameters,gage:198}};
  const invalid=generateFamily(changed);
  assert.equal(invalid.geometry,null);
  assert.ok(invalid.errors.some(error=>error.includes('ultrapassa o contorno')));
  assert.equal(generateFamily(parseFamilyProject(changed)).geometry,null);
  assert.throws(()=>parseFamilyProject({...initial,parameters:{...initial.parameters,gage:NaN}}));
  assert.throws(()=>parseFamilyProject({...initial,norm:'ABNT NBR 8800:2008'}));
});

test('EP1 e EP2 classificam a altura livre e a diferença de bitola',()=>{
  const ep1=newFamilyProject('EP1'), ep2=newFamilyProject('EP2');
  assert.match(generateFamily({...ep1,primary:ep2.primary}).errors.join(),/EP2/i);
  assert.match(generateFamily({...ep2,primary:ep2.secondary!}).errors.join(),/EP1/i);
  assert.ok(generateFamily(ep2).geometry?.solids.some(s=>s.id==='chapa-de-transição'&&s.depth===50));
});

test('o transporte preserva as componentes e as bases calculam demanda só no domínio informado',()=>{
  const ep=newFamilyProject('EP2'), moved=transferFamilyLoad({...ep,loadOffset:100},{...zeroLoad('teste'),N:10,Vy:20,Vz:-50,My:3,Mz:4});
  assert.equal(moved?.My,8);
  assert.equal(moved?.Mz,6);
  assert.equal(moved?.N,10);
  const pbr=newFamilyProject('PBR'), pbe=newFamilyProject('PBE');
  const load={...zeroLoad('ELU'),factored:true,N:-1300};
  const uniform=basePressure(pbr,load)!;
  assert.equal(uniform.max,uniform.min);
  assert.ok(Math.abs(uniform.max-9.62962963)<1e-8);
  assert.equal(basePressure(pbr,{...load,My:20}),null);
  const flexed=basePressure(pbe,{...load,My:25})!;
  assert.ok(flexed.min>0 && flexed.max>flexed.min);
  assert.equal(basePressure(pbe,{...load,My:200}),null);
  assert.equal(basePressure(pbe,{...load,factored:false}),null);
  assert.equal(transferFamilyLoad(ep,{...load,My:NaN}),null);
});
