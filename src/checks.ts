import profilesJson from './profiles.json' with {type:'json'};
import {bolts, beamLayout, geometry, validateLoad, manual, transport, historicalMatch} from './model.ts';
import type {Load, Project, Profile} from './model.ts';

export const profiles: Profile[] = profilesJson;
export const catalogue = {
  source:'Open Structural Analysis, catálogo W Laminado (Gerdau), commit 3a504c9b',
  url:'https://github.com/ricardocorsini/open-structural-analysis/blob/3a504c9b900690427a1ee41d1005005de193f52a/osa/data/sections_steel.json',
  dimensions:'mm', pending:'Raios e propriedades tabuladas ausentes nessa fonte',
};
export const metals = {
  plate:{label:'ASTM A36', fy:250, fu:400},
  member:{label:'ASTM A572 Gr. 50', fy:345, fu:450},
  bolt:{label:'ASTM A325N tipo 1', fu:825},
  weld:{label:'E70XX', fu:485},
};
export type Check = {
  id:string; label:string; sd:number|null; rd:number|null; unit:string; ratio:number|null;
  status:'atende'|'excede'|'pendente'; reference:string; method:string;
};
const reference = (pages:string, clause:string) => `Gerdau 7ª ed. (2018), cap. 5, p. ${pages} · ${clause}`;
const gammaY = 1.1, gammaU = 1.35;
const kN = (force:number) => force/1000;

function minimumBearingLigament(p:Project, z:number, hole:number, beamClearHeight?:number) {
  const verticalHalf = (beamClearHeight ?? p.height)/2;
  const horizontal = beamClearHeight === undefined ? p.width-p.gage : p.gage-p.gap;
  return Math.min(verticalHalf-Math.abs(z)-hole/2, horizontal-hole/2, p.pitch-hole);
}

function checkCombination(p:Project, load:Load, beam:Profile) {
  const checks: Check[] = [];
  const add = (id:string, label:string, sd:number, rd:number, unit:string, pages:string, clause:string, method:string) => {
    const ratio = rd > 0 && Number.isFinite(rd) ? sd/rd : null;
    checks.push({id,label,sd,rd:ratio===null?null:rd,unit,ratio,status:ratio===null?'pendente':ratio <= 1 ? 'atende':'excede',reference:reference(pages,clause),method});
  };
  const {hole,d,area} = bolts[p.diameter];
  const V = -load.Vz, e = p.gage, t = p.thickness, L = p.height;
  const H = beam.d_mm - 2 * (beam.tf_mm+(p.beamRoot ?? 0));
  const tw = beam.tw_mm, nd = hole+2;
  const {holeZ,topEdge} = beamLayout(p,beam);
  const W = t*L*L/6;
  const netInertia = t*(L**3/12-holeZ.reduce((sum,z)=>sum+nd**3/12+nd*z*z,0));
  const Wnet = netInertia/(L/2);
  const plate = metals.plate, web = metals.member;
  const M = V*e/1000;
  const sumZ2 = holeZ.reduce((sum,z)=>sum+z*z,0);
  const groupLoads = holeZ.map(z=>Math.hypot(V/p.count,1000*M*z/sumZ2));
  const maxBolt = Math.max(...groupLoads);
  const nominalBolt = kN(0.4*area*metals.bolt.fu/gammaU);
  const c = historicalMatch(p) !== null ? (p.count === 2 ? 0.88 : 1.75) : null;
  if (c !== null) add('bolt','Parafusos · corte do grupo',V,c*nominalBolt,'kN','96','§5.4.1 · 6.3.3.2 / AISC 13ª, Tab. 7-7',`0,40 Ab fub c / 1,35; c=${c}`);
  else add('bolt','Parafuso extremo · corte',maxBolt,nominalBolt,'kN','96','§5.4.1 · 6.3.3.2', 'Resistência unitária 0,40 Ab fub / 1,35; demanda vetorial elástica com V/n e Mzi/Σzi². Alternativa ao c tabelado.');
  const bearing = (id:string,label:string,thickness:number,fu:number,h?:number) => {
    const cap = (z:number)=>kN(1.2*minimumBearingLigament(p,z,hole,h)*thickness*fu/gammaU);
    const governing = holeZ.reduce((critical,z,i)=>groupLoads[i]/cap(z)>groupLoads[critical]/cap(holeZ[critical])?i:critical,0);
    add(id+'-bearing',label+' · pressão de contato',maxBolt,kN(2.4*d*thickness*fu/gammaU),'kN','97','§5.4.1 · 6.3.3.3','2,4 db t fu / 1,35. Demanda vetorial elástica no furo crítico.');
    add(id+'-tear',label+' · rasgamento no furo',groupLoads[governing],cap(holeZ[governing]),'kN','97','§5.4.1 · 6.3.3.3',`1,2 lf t fu / 1,35. lf conservador pela menor folga plana entre bordas; furo ${governing+1} de baixo para cima.`);
  };
  bearing('plate','Chapa',t,plate.fu);
  bearing('web','Alma',tw,web.fu,H);
  const block = (id:string,label:string,agv:number,anv:number,ant:number,fy:number,fu:number,pages:string) => {
    add(id,label+' · cisalhamento em bloco',V,Math.min(kN((0.6*anv+ant)*fu/gammaU),kN((0.6*agv*fy+ant*fu)/gammaU)),'kN',pages,'§5.4.1 · 6.5.6','Mínimo entre ruptura no cisalhamento e escoamento no cisalhamento, com ruptura no plano tracionado. Excentricidade desprezada nesta verificação.');
  };
  const rows = (p.count-1)*p.pitch;
  block('plate-block','Chapa',(rows+topEdge)*t,(rows+topEdge-(p.count-0.5)*nd)*t,(p.width-p.gage-nd/2)*t,plate.fy,plate.fu,'97');
  block('web-block','Alma',rows*tw,(rows-(p.count-1)*nd)*tw,(2*(p.gage-p.gap)-nd)*tw,web.fy,web.fu,'98');
  for (const [id,label,length,thickness,metal] of [
    ['plate','Chapa',L,t,plate],['web','Alma',H,tw,web],
  ] as const) {
    add(id+'-yield',label+' · escoamento ao corte',V,kN(0.6*length*thickness*metal.fy/gammaY),'kN','98','§5.4.1 · 6.5.5','0,60 Ag fy / 1,10. Para a alma, H é a altura livre adotada no modelo.');
    add(id+'-net',label+' · ruptura ao corte',V,kN(0.6*(length-p.count*nd)*thickness*metal.fu/gammaU),'kN','98','§5.4.1 · 6.5.5','0,60 An fu / 1,35; dedução de dh + 2 mm por furo.');
  }
  add('plate-flex','Chapa · flexão na seção bruta',M,plate.fy*W/gammaY/1e6,'kN·m','98','§5.4.1 · tensão normal','My = V × e; W = t L²/6.');
  add('plate-flex-net','Chapa · flexão na seção líquida',M,plate.fu*Wnet/gammaU/1e6,'kN·m','98','§5.4.1 · tensão normal / p. 375 (Wef)','I líquido com deduções retangulares (dh + 2 mm) simétricas no eixo da furação. Momento V × e também aplicado à seção líquida como envoltória.');
  const throat = p.weldLeg/Math.sqrt(2);
  const shear = 1000*V/(2*throat*L);
  const bend = 1e6*M/(2*throat*L*L/6);
  add('weld','Filetes duplos · metal de solda',Math.hypot(shear,bend),0.60*metals.weld.fu/gammaU,'MPa','99','modelo elástico alternativo; referência 6.2.5.1 / Tab. 8','Resultante de tensões na garganta, perna/√2. V/(2 a L); M/(2 a L²/6). Comprimento efetivo igual a L, sem bônus direcional. Não reproduz c da tabela AISC 8-4.');
  checks.push(
    {id:'weld-reference',label:'Metal-base junto às soldas · expressão tabelada',unit:'kN',sd:V,rd:null,ratio:null,status:'pendente',reference:reference('99','§5.4.1 · AISC 13ª, Tab. 8-4'),method:'Coeficiente c dessa tabela não reproduzido. As linhas de chapa, flexão e metal de solda não substituem a verificação.'},
    {id:'support',label:'Suporte · mesa, alma e enrijecedores do pilar',unit:'kN',sd:V,rd:null,ratio:null,status:'pendente',reference:'Gerdau 7ª ed. (2018), p. 9 e notas das pp. 101–102',method:'Verificações locais do elemento-suporte indispensáveis. O modelo local da chapa não as cobre.'},
  );
  return checks;
}

export function evaluate(p:Project) {
  const beam = profiles.find(profile => profile.name === p.beam);
  const column = profiles.find(profile => profile.name === p.column);
  const diagnostics = geometry(p,beam,column);
  const eligible = beam && !diagnostics.some(item => item.level==='error');
  const historical = eligible ? historicalMatch(p) : null;
  return {
    diagnostics,
    combinations:p.loads.map(load => {
      const {issue,inputIssues} = validateLoad(load);
      const checks = eligible && !issue ? checkCombination(p,load,beam) : [];
      return {load,issue,inputIssues,atWeld:inputIssues.length ? null : transport(load,[p.gage,0,0]),checks,
        table:historical!==null && !issue ? {rd:historical,ratio:-load.Vz/historical,page:p.count===2?101:102} : null};
    }),
    norm:manual.norm, fullApproval:false as const,
  };
}
