import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {test} from 'node:test';
import {fileURLToPath} from 'node:url';
import {evaluate} from '../src/checks.ts';
import {lchsMefInputIssue} from '../src/lchs-mef.ts';
import {example} from '../src/model.ts';
import sample from '../examples/lchs-mef-entrada.json' with {type:'json'};

const cases = [
  {name:'exemplo',input:sample,error:null},
  {name:'largura máxima',input:{...sample,width:400},error:null},
  {name:'largura acima do limite',input:{...sample,width:410},error:/Largura da chapa.*30 e 400 mm/},
  {name:'abaixo do mínimo',input:{...sample,thickness:6.299},error:/Espessura da chapa.*6,3 e 15 mm/},
  {name:'cortante no limite superior',input:{...sample,vz:-0.001},error:null},
  {name:'cortante fora do intervalo',input:{...sample,vz:0},error:/Cortante Vz.*-2000 e -0,001 kN/},
  {name:'contagem fracionária',input:{...sample,count:2.5},error:/Quantidade de parafusos.*inteiro/},
  {name:'valor booleano',input:{...sample,width:true},error:/Largura da chapa.*finito/},
  {name:'valor não finito',input:{...sample,width:Infinity},error:/Largura da chapa.*finito/},
  {name:'parâmetro extra',input:{...sample,depth:30},error:/Parâmetros de MEF incompatíveis/},
  {name:'carga na borda lateral',input:{...sample,gage:sample.width},error:/linha de carga.*largura da chapa/},
  {name:'furo na borda horizontal',input:{...sample,height:(sample.count-1)*sample.pitch},error:/primeiro e do último furo/},
];

test('fronteiras e requisitos da malha são verificados sem limitar a análise analítica',()=>{
  for (const {name,input,error} of cases) {
    const diagnostic=lchsMefInputIssue(input);
    if (error) assert.match(diagnostic??'',error,name);
    else assert.equal(diagnostic,null,name);
  }
  assert.ok(evaluate({...example,width:410}).combinations[0].checks.length>0);
});

test('o solver Python e a interface aplicam o mesmo domínio',t=>{
  const script=`
import json, sys
from solver.lchs import run
from unittest.mock import patch

results = []
with patch('solver.lchs.shutil.which', return_value=None):
    for item in json.load(sys.stdin):
        try:
            run(item)
        except ValueError as error:
            results.append(str(error))
        except RuntimeError as error:
            if 'gmsh não encontrado no PATH' not in str(error):
                raise
            results.append(None)
print(json.dumps(results))
`;
  const run=spawnSync(process.env.CONNECT_PYTHON||'python3',['-c',script],{
    cwd:fileURLToPath(new URL('..',import.meta.url)),encoding:'utf8',timeout:10000,
    input:JSON.stringify(cases.map(item=>item.input)),
  });
  if (run.error && (run.error as NodeJS.ErrnoException).code==='ENOENT' && !process.env.CONNECT_PYTHON) {
    t.skip('Python indisponível para a comparação com o solver.');
    return;
  }
  assert.ifError(run.error);
  assert.equal(run.status,0,run.stderr);
  assert.deepEqual(JSON.parse(run.stdout),cases.map(item=>lchsMefInputIssue(item.input)));
});
