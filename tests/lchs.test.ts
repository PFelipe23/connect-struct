import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {example,loadIssue,loadKeys,loadValueLimit,parseProject,transport,template} from '../src/model.ts';
import {evaluate} from '../src/checks.ts';

const checkNear=(actual:number|null, expected:number, tolerance:number)=>{
  assert.notEqual(actual,null);
  assert.ok(Math.abs(actual!-expected)<=tolerance,`${actual} should be within ${tolerance} of ${expected}`);
};

test('exemplo cap. 5 pp. 96, 101–102: reproduz a decisão e confere a resistência calculada de corte',()=>{
  const read=(file:string)=>parseProject(JSON.parse(readFileSync(new URL('../examples/'+file,import.meta.url),'utf8')));
  const two=evaluate(read('lchs-w310-2-parafusos.json')).combinations[0];
  const three=evaluate(read('lchs-w310-3-parafusos.json')).combinations[0];
  assert.equal(two.table?.rd,60);
  assert.equal(three.table?.rd,120);
  assert.ok(two.table!.ratio>1 && three.table!.ratio<1);
  checkNear(two.checks.find(row=>row.id==='bolt')!.rd,61.31,0.02);
  checkNear(three.checks.find(row=>row.id==='bolt')!.rd,121.92,0.02);
  assert.ok(Math.abs(three.checks[0].rd!-three.table!.rd)/three.table!.rd<.03);
  assert.ok(Math.abs(two.checks[0].rd!-two.table!.rd)/two.table!.rd<.03);
  checkNear(three.checks.find(row=>row.id==='plate-flex')!.rd,12.624,.002);
  checkNear(three.checks.find(row=>row.id==='plate-block')!.rd,186.20,.02);
  checkNear(three.checks.find(row=>row.id==='weld')!.sd,137.81,.02);
  assert.ok(three.checks.some(row=>row.id==='support'&&row.status==='pendente'));
});

test('transporte do torsor preserva esforços simultâneos e sinais nos três eixos',()=>{
  const force={name:'B',factored:true,N:10,Vy:25,Vz:-102,Mt:1,My:2,Mz:3};
  const result=transport(force,[75,20,-30]);
  checkNear(result.Mt,-.29,1e-9);
  checkNear(result.My,9.35,1e-9);
  checkNear(result.Mz,4.675,1e-9);
  const returned=transport(result,[-75,-20,30]);
  for(const axis of ['Mt','My','Mz'] as const)checkNear(returned[axis],force[axis],1e-9);
});

test('alterações paramétricas recalculam as verificações e retiram a resistência tabelada',()=>{
  const previous=evaluate(example).combinations[0];
  const changed=evaluate({...example,thickness:8,width:120,gage:78,weldLeg:6}).combinations[0];
  assert.equal(changed.table,null);
  assert.ok(changed.checks.find(x=>x.id==='plate-block')!.rd!>previous.checks.find(x=>x.id==='plate-block')!.rd!);
  assert.notEqual(changed.atWeld?.My,previous.atWeld?.My);
  assert.equal(evaluate({...example,height:400}).combinations[0].checks.length,0);
  assert.equal(evaluate({...example,count:2.5}).combinations[0].checks.length,0);
});

test('combinações fora do domínio e edições normativas desconhecidas não recebem resultado',()=>{
  const loads=[example.loads[0],{...example.loads[0],name:'axial simultâneo',N:15},{...example.loads[0],name:'não majorada',factored:false}];
  const result=evaluate({...example,loads});
  assert.ok(result.combinations[0].checks.length>0);
  assert.ok(result.combinations.slice(1).every(row=>row.checks.length===0 && row.issue));
  assert.equal(result.fullApproval,false);
  assert.throws(()=>parseProject({...example,norm:'ABNT NBR 8800:2024'}));
  assert.throws(()=>parseProject({...example,height:Infinity}));
  assert.equal(template.norm,'ABNT NBR 8800:2008');
});

test('cada componente inválida impede verificações, tabela e transporte; o exemplo segue elegível',()=>{
  const valid = example.loads[0];
  assert.equal(loadIssue(valid),null);
  for (const field of loadKeys) {
    for (const value of [NaN,-Infinity,Infinity,-loadValueLimit-1,loadValueLimit+1]) {
      const bad = {...valid,name:'ELU inválida',[field]:value};
      const [goodResult,badResult] = evaluate({...example,loads:[valid,bad]}).combinations;
      assert.equal(goodResult.table?.rd,120);
      checkNear(goodResult.atWeld?.My ?? null,7.65,1e-9);
      assert.match(loadIssue(bad) ?? '',new RegExp(`ELU inválida.*${field}:`));
      assert.deepEqual(badResult.inputIssues.map(issue=>issue.field),[field]);
      assert.equal(badResult.checks.length,0);
      assert.equal(badResult.table,null);
      assert.equal(badResult.atWeld,null);
      assert.throws(()=>parseProject({...example,loads:[bad]}),new RegExp(`ELU inválida.*${field}:`));
    }
  }
});

test('diagnóstico reúne campos inválidos antes de classificar o domínio e aceita os limites inclusivos',()=>{
  const load = {...example.loads[0],name:'Caso inválido',factored:false,Vz:-Infinity,My:NaN};
  const result = evaluate({...example,loads:[load]}).combinations[0];
  assert.deepEqual(result.inputIssues.map(issue=>issue.field),['Vz','My']);
  assert.match(result.issue ?? '',/Caso inválido.*Vz:.*My:/);
  assert.throws(()=>parseProject({...example,loads:[{...load,Vz:null,My:'0'}]}),/Caso inválido.*Vz:.*My:/);
  const atLimit = {...example.loads[0],Vz:-loadValueLimit};
  assert.equal(loadIssue(atLimit),null);
  assert.equal(parseProject({...example,loads:[atLimit]}).loads[0].Vz,-loadValueLimit);
});
