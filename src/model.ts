import profilesJson from './profiles.json' with {type:'json'};

export const manual = {
  title: 'Gerdau, Ligações para Estruturas de Aço, 7ª ed. (2018)',
  url: 'https://gsn.gerdau.com/sites/gsn_gerdau/files/downloadable_files/Manual%20Liga%C3%A7%C3%B5es%20para%20Estruturas%20de%20A%C3%A7o.pdf',
  norm: 'ABNT NBR 8800:2008',
} as const;

export const library = [
  ['LCPP','Cantoneiras parafusadas','3, p. 19 ss.'],
  ['LCSP','Cantoneiras soldadas e parafusadas','3, p. 19 ss.'],
  ['LCHE','Chapa de extremidade','4, p. 65 ss.'],
  ['LCHS','Chapa simples','5, pp. 95–102'],
  ['LMPA','Chapa de cabeça assimétrica','6, p. 113 ss.'],
  ['LMSS','Ligação soldada simétrica','7, p. 143 ss.'],
  ['LT/LMTS','Perfis T laminados','8, p. 157 ss.'],
  ['EP1/EP2','Emenda de pilar','9, p. 189 ss.'],
  ['PBR/PBE','Base rotulada ou engastada','10–11, pp. 203 e 235 ss.'],
] as const;

export const template = {
  id: 'LCHS', reference: 'Gerdau, 7ª ed. (2018), cap. 5, §§ 5.1–5.5, pp. 95–102',
  norm: manual.norm, members: 'Viga W laminada horizontal a 90° da mesa de pilar W vertical',
  materials: 'Chapa ASTM A36, perfis ASTM A572 Gr. 50, ASTM A325N tipo 1, E70XX',
  loads: 'ELU estático. Apenas Vz < 0 na linha de parafusos e no plano médio da chapa',
  status: 'Comparação histórica e verificações parciais. Modelo MEF didático da chapa',
  features: ['Chapa com uma linha vertical de 2 a 6 furos padrão', 'Dois filetes de pernas iguais e extensão total',
    'Rosca no plano de corte', 'Sem recorte, enrijecedor, atrito ou pré-tensão', 'Sem verificação do pilar'],
} as const;

export type Profile = {name: string; d_mm: number; bf_mm: number; tw_mm: number; tf_mm: number};
export const profiles: readonly Profile[] = profilesJson;
export const loadKeys = ['N','Vy','Vz','Mt','My','Mz'] as const;
export type LoadKey = typeof loadKeys[number];
export type Load = Record<LoadKey,number> & {name: string; factored: boolean};
export const loadValueLimit = 1_000_000;
export const bolts = {
  '5/8': {d:16, hole:18, area:198},
  '3/4': {d:19, hole:21, area:285},
  '7/8': {d:22, hole:24, area:388},
  '1': {d:25, hole:27, area:507},
};
export type Bolt = keyof typeof bolts;
export type Project = {
  version: 1; template: 'LCHS'; norm: typeof manual.norm;
  beam: string; column: string; height: number; width: number; thickness: number;
  count: number; diameter: Bolt; pitch: number; gage: number; gap: number;
  offsetY: number; offsetZ: number; weldLeg: number; boltLength: number;
  washer: boolean; beamRoot: number | null; loads: Load[];
};

export const example: Project = {
  version:1, template:'LCHS', norm:manual.norm, beam:'W 310 x 21.0', column:'W 310 x 60.0 (H)',
  height:230, width:115, thickness:6.3, count:3, diameter:'3/4', pitch:75, gage:75,
  gap:10, offsetY:0, offsetZ:0, weldLeg:5, boltLength:50, washer:true, beamRoot:null,
  loads:[{name:'ELU: 1,4 CP + 1,5 SC', factored:true, N:0, Vy:0, Vz:-102, Mt:0, My:0, Mz:0}],
};

export const numericFieldLabels = {
  height:'Altura da chapa [mm]',width:'Largura da chapa [mm]',thickness:'Espessura da chapa [mm]',
  count:'Quantidade de parafusos',pitch:'Passo vertical [mm]',gage:'Gabarito x [mm]',
  gap:'Folga na face do pilar [mm]',offsetY:'Deslocamento transversal y [mm]',
  offsetZ:'Deslocamento vertical z [mm]',weldLeg:'Perna do filete [mm]',boltLength:'Comprimento sob cabeça [mm]',
} as const;
export type NumericField = keyof typeof numericFieldLabels;
const numericFields = Object.keys(numericFieldLabels) as NumericField[];

const inRange = (x: unknown, min: number, max: number): x is number =>
  typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max;
const object = (raw: unknown): raw is Record<string,unknown> =>
  typeof raw === 'object' && raw !== null && !Array.isArray(raw);

function loadInputIssues(load: Partial<Record<LoadKey,unknown>>) {
  return loadKeys.flatMap(field => {
    const value = load[field];
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      return [{field,message:'Informe um número finito.'}];
    }
    if (Math.abs(value) > loadValueLimit) {
      return [{field,message:`Informe um valor entre −${loadValueLimit.toLocaleString('pt-BR')} e ${loadValueLimit.toLocaleString('pt-BR')}.`}];
    }
    return [];
  });
}

function describeLoadInputIssues(name: string, issues: ReturnType<typeof loadInputIssues>) {
  if (issues.length === 0) return null;
  const fields = issues.map(({field,message}) => `${field}: ${message}`).join(' ');
  return `Combinação “${name.trim() || 'sem nome'}”. ${fields}`;
}

export function beamRootIssue(radius: unknown, beam?: Profile): string|null {
  if (radius===null) return null;
  if (typeof radius!=='number' || !inRange(radius,0,100)) {
    return 'Raio da raiz da viga: informe um número finito entre 0 e 100 mm.';
  }
  if (!beam) return null;
  const halfClearHeight=beam.d_mm/2-beam.tf_mm;
  const flangeOverhang=(beam.bf_mm-beam.tw_mm)/2;
  const format=(value:number)=>value.toLocaleString('pt-BR',{maximumFractionDigits:4});
  if (radius>=halfClearHeight) {
    return `Raio da raiz da viga incompatível com ${beam.name}. Informe um valor menor que ${format(halfClearHeight)} mm para manter altura livre entre as raízes.`;
  }
  if (radius>flangeOverhang) {
    return `Raio da raiz da viga incompatível com ${beam.name}. O raio não pode exceder ${format(flangeOverhang)} mm, o balanço da mesa em cada lado da alma.`;
  }
  return null;
}

export function parseProject(raw: unknown): Project {
  if (!object(raw)) throw new Error('O arquivo deve conter um objeto de projeto.');
  if (raw.version !== 1) throw new Error('Versão do arquivo de projeto incompatível.');
  if (raw.template !== 'LCHS') throw new Error('Template incompatível. Selecione uma ligação LCHS.');
  if (raw.norm !== manual.norm) throw new Error(`Norma incompatível. O projeto deve usar ${manual.norm}.`);
  if (typeof raw.beam !== 'string') throw new Error('Perfil da viga: informe a identificação do perfil.');
  if (typeof raw.column !== 'string') throw new Error('Perfil do pilar: informe a identificação do perfil.');
  if (typeof raw.washer !== 'boolean') throw new Error('Arruelas: indique se são usadas na ligação.');
  if (typeof raw.diameter !== 'string' || !Object.hasOwn(bolts,raw.diameter)) {
    throw new Error('Diâmetro nominal: selecione um diâmetro de parafuso disponível.');
  }
  for (const field of numericFields) {
    if (!inRange(raw[field],-5000,5000)) {
      throw new Error(`${numericFieldLabels[field]}: informe um número finito entre −5.000 e 5.000.`);
    }
  }
  const rootIssue = beamRootIssue(raw.beamRoot,profiles.find(profile=>profile.name===raw.beam));
  if (rootIssue) throw new Error(rootIssue);
  if (!Array.isArray(raw.loads) || raw.loads.length < 1 || raw.loads.length > 100) {
    throw new Error('Combinações: informe entre 1 e 100 combinações.');
  }
  for (const [index, load] of raw.loads.entries()) {
    const number = index+1;
    if (!object(load)) throw new Error(`Combinação ${number}: dados inválidos.`);
    if (typeof load.name !== 'string' || !load.name.trim()) {
      throw new Error(`Combinação ${number}: preencha o campo Identificação.`);
    }
    if (load.name.length > 120) {
      throw new Error(`Combinação ${number}: use até 120 caracteres no campo Identificação.`);
    }
    if (typeof load.factored !== 'boolean') {
      throw new Error(`Combinação ${number}: indique se os esforços já foram majorados para ELU.`);
    }
    const issue = describeLoadInputIssues(load.name, loadInputIssues(load));
    if (issue) throw new Error(issue);
  }
  return raw as Project;
}

export function beamLayout(p: Project, beam: Profile) {
  return {
    holeZ: Array.from({length: Math.min(6,Math.max(0,Math.trunc(p.count)))}, (_, i) => (i - (p.count - 1)/2)*p.pitch),
    webY: p.offsetY,
    plateY: p.offsetY + (beam.tw_mm + p.thickness)/2,
    holeRadius: bolts[p.diameter].hole/2,
    topEdge: (p.height - (p.count-1)*p.pitch)/2,
  };
}

/** Trecho do pilar centrado em z = 0; a chapa e seus filetes têm a mesma altura. */
export function columnSegment(p: Pick<Project,'height'|'offsetZ'>, beam: Profile, column: Profile) {
  const length = Math.max(beam.d_mm,column.d_mm)+270;
  const maxOffset = (length-p.height)/2;
  return {length,maxOffset,fits:Math.abs(p.offsetZ)<=maxOffset};
}

export type Diagnostic = {level:'error'|'pending'|'note'; text:string};
export function geometry(p: Project, beam?: Profile, column?: Profile): Diagnostic[] {
  const issues: Diagnostic[] = [];
  const require = (condition: boolean, text: string) => {
    if (!condition) issues.push({level:'error', text});
  };
  if (!beam || !column) return [{level:'error',text:'Perfil ausente no catálogo W laminado.'}];
  require(numericFields.every(key => inRange(p[key],-5000,5000)), 'Valores geométricos devem ser finitos e estar entre -5000 e 5000.');
  const {d,hole} = bolts[p.diameter];
  const layout = beamLayout(p,beam);
  const plateEdge = Math.min(layout.topEdge, p.width-p.gage);
  const tip = p.gage-p.gap;
  const rootIssue = beamRootIssue(p.beamRoot,beam);
  if (rootIssue) issues.push({level:'error',text:rootIssue});
  require(Number.isInteger(p.count) && p.count >= 2 && p.count <= 6, 'A linha deve ter de 2 a 6 parafusos.');
  require(p.pitch >= 3*d, 'Passo inferior a 3 diâmetros nominais (limite do modelo).');
  require(p.gap >= 10 && tip >= 1.5*d && plateEdge >= 1.5*d, 'Folga < 10 mm ou distância de centro a borda < 1,5 diâmetro.');
  require(p.thickness >= Math.max(p.height/64,p.count===6?8:6.3) && p.thickness <= d/2+2,
    'Espessura fora dos limites de flexibilidade/estabilidade das pp. 95 e 99.');
  const segment = columnSegment(p,beam,column);
  require(segment.fits,segment.maxOffset < 0
    ? 'A chapa e seus filetes excedem a altura do trecho do pilar.'
    : `O deslocamento vertical deixa a chapa ou seus filetes fora do trecho do pilar. Limite em módulo: ${segment.maxOffset.toLocaleString('pt-BR')} mm.`);
  if (!rootIssue) {
    const straightHalf = beam.d_mm/2-beam.tf_mm-(p.beamRoot ?? 0);
    require(p.height/2 < straightHalf, 'A chapa invade a mesa ou a região da raiz da viga. Recortes não são suportados.');
    require((p.count-1)*p.pitch/2 + 0.9*d < straightHalf, 'Envelope preliminar da ferramenta interfere com a mesa da viga.');
  }
  require(p.gage-p.gap >= hole/2 && p.gage >= 0.9*d, 'Furo ou ferramenta interfere com a extremidade da viga ou com o pilar.');
  require(p.weldLeg > 0 && p.weldLeg <= Math.min(column.tf_mm,p.thickness), 'Perna do filete excede a menor espessura unida ou não é positiva.');
  require(Math.abs(layout.plateY) + p.thickness/2 + Math.max(p.weldLeg, 0.9*d) <= column.bf_mm/2,
    'Chapa, solda ou envelope da ferramenta excede a largura da mesa do pilar.');
  const grip = p.thickness + beam.tw_mm + (p.washer?6:0);
  require(p.boltLength >= grip+d && p.boltLength <= 4*d+grip,
    'Comprimento fora do intervalo geométrico preliminar para pega, porca e projeção.');
  if (p.height <= 2*p.gage) issues.push({level:'note',text:'Altura ≤ 2 × gabarito. A p. 95 orienta exceder esse valor sempre que possível.'});
  if (p.beamRoot === null) issues.push({level:'pending',text:'Raio da raiz da viga ausente no catálogo. Confirme folga junto à raiz com o fornecedor.'});
  issues.push({level:'pending',text:'Confirme ferramenta, arruelas, comprimento roscado, projeção e limites construtivos da solda a partir dos componentes reais.'});
  return issues;
}

export function validateLoad(load: Load) {
  const inputIssues = loadInputIssues(load);
  let issue = describeLoadInputIssues(load.name,inputIssues);
  if (!issue) {
    if (!load.factored) {
      issue = 'Informe esforços de cálculo já majorados. O programa não aplica coeficientes.';
    } else if (load.Vz >= 0 || loadKeys.some(key => key !== 'Vz' && load[key] !== 0)) {
      issue = 'Domínio: somente Vz negativo. Os demais esforços simultâneos ficam pendentes.';
    }
  }
  return {issue,inputIssues};
}

export function loadIssue(load: Load): string | null {
  return validateLoad(load).issue;
}

/** Transporta o torsor de P a O. r = O→P (mm); forças kN; momentos kN·m. */
export function transport(load: Load, [x,y,z]: readonly [number,number,number]) {
  return {
    ...load, Mt:load.Mt+(y*load.Vz-z*load.Vy)/1000,
    My:load.My+(z*load.N-x*load.Vz)/1000,
    Mz:load.Mz+(x*load.Vy-y*load.N)/1000,
  };
}

export function historicalMatch(p: Project): number | null {
  return /^W 310 x /.test(p.beam) && p.diameter === '3/4' && p.thickness === 6.3 && p.gage === 75 &&
    p.pitch === 75 && p.gap === 10 && p.width === 115 && p.weldLeg === 5 &&
    p.height === 80+(p.count-1)*75 && (p.count === 2 || p.count === 3) ? (p.count === 2 ? 60 : 120) : null;
}
