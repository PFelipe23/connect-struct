import {bolts, profiles, validateProjectLoads} from './model.ts';
import type {Bolt, Load} from './model.ts';
import type {Component} from './geometry/assembly.ts';

export const designStandard = 'ABNT NBR 8800:2024, Versão Corrigida 2025';
export type Field = 'width'|'length'|'thickness'|'rows'|'pitch'|'gage'|'gap'|'edge'|'leg'|'weld'|'upper'|'lower'|'teeLength'|'seat'|'blockX'|'blockY'|'blockHeight'|'grout'|'anchorX'|'anchorY'|'embedment'|'fck';
type Dimension = {label: string; unit?: string; min: number; max: number; step: number; component: Component};
const mm = (label: string, component: Component, min = .1, max = 2000, step = 1): Dimension => ({label,component,min,max,step,unit:'mm'});
export const dimensions: Record<Field, Dimension> = {
  width:mm('Largura da chapa','chapa'),length:mm('Comprimento da placa em x','chapa'),thickness:mm('Espessura','chapa',.1,200,.1),
  rows:{label:'Linhas de parafusos',component:'parafusos',min:2,max:8,step:1},
  pitch:mm('Passo vertical','parafusos'),gage:mm('Gabarito','parafusos'),gap:mm('Folga','viga',0),
  edge:mm('Borda vertical da chapa ou cantoneira','chapa'),leg:mm('Aba da cantoneira','cantoneiras'),weld:mm('Perna do filete','soldas',.1,50,.1),
  upper:mm('Extensão superior da chapa','chapa',0),lower:mm('Extensão inferior da chapa','chapa',0),
  teeLength:mm('Comprimento transversal do T','perfisT'),seat:mm('Espessura do assento temporário','cantoneiras',.1,100,.1),
  blockX:mm('Comprimento do bloco em x','concreto'),blockY:mm('Largura do bloco em y','concreto'),blockHeight:mm('Altura do bloco','concreto'),
  grout:mm('Espessura do graute','graute',0,200),anchorX:mm('Distância entre eixos em x','chumbadores'),
  anchorY:mm('Distância entre eixos em y','chumbadores'),embedment:mm('Embutimento geométrico','chumbadores'),
  fck:{label:'Resistência característica do concreto',unit:'MPa',min:1,max:150,step:.1,component:'concreto'},
};

type TemplateDefinition = {
  label: string; reference: string; note: string; issue: number;
  primary: string; secondary?: string; donor?: string; diameter?: Bolt;
  axis: 'horizontal'|'vertical'; parameters: Partial<Record<Field,number>>;
  parametersByComponent?: Partial<Record<Field,Component>>;
};
const smallBeam = 'W 250 x 28.4';
const wideColumn = 'W 310 x 117.0';
const clipAngles = {rows:2,pitch:75,gage:45,edge:40,leg:76,thickness:6.4,gap:10};
const teeDonor = 'W 460 x 68.0';
const baseDimensions = {blockX:650,blockY:620,blockHeight:550,embedment:430,grout:40,fck:20};

export const connectionLibrary = {
  LCHE:{label:'Chapa de extremidade flexível',reference:'Cap. 4, pp. 65–68 e 70',
    note:'Chapa entre as mesas da viga, soldada à alma e parafusada à mesa do pilar. Arranjo sem recortes.',issue:51,
    primary:smallBeam,secondary:wideColumn,axis:'horizontal',parameters:{width:200,thickness:6.3,rows:2,pitch:75,gage:120,weld:5}},
  LCPP:{label:'Duas cantoneiras parafusadas',reference:'Cap. 3, §§ 3.1–3.4, pp. 19–24',
    note:'Duas abas ligadas por parafusos ao suporte e à alma da viga. Arranjo sem recortes, para perfis W 250 a W 530.',issue:52,
    primary:smallBeam,secondary:wideColumn,axis:'horizontal',parameters:clipAngles,parametersByComponent:{edge:'cantoneiras',thickness:'cantoneiras'}},
  LCSP:{label:'Duas cantoneiras soldadas e parafusadas',reference:'Cap. 3, §§ 3.1–3.4, pp. 19–24',
    note:'Cantoneiras soldadas à alma da viga e parafusadas ao suporte. Arranjo sem recortes, para perfis W 250 a W 530.',issue:52,
    primary:smallBeam,secondary:wideColumn,axis:'horizontal',parameters:{...clipAngles,weld:4},parametersByComponent:{edge:'cantoneiras',thickness:'cantoneiras'}},
  LMPA:{label:'Chapa de cabeça assimétrica',reference:'Cap. 6, §§ 6.1–6.4, pp. 113–115',
    note:'Dois parafusos por linha. A extensão superior corresponde ao arranjo com tração no lado superior.',issue:67,
    primary:'W 460 x 89.0',secondary:wideColumn,diameter:'1',axis:'horizontal',parameters:{width:220,thickness:31.5,gage:140,upper:80,lower:20}},
  'LMPA-S':{label:'Chapa de cabeça com detalhe simétrico',reference:'Cap. 6, §§ 6.1 e 6.3.2, pp. 113–114',
    note:'O detalhe superior é espelhado no lado inferior. A resistência com inversão de momento requer qualificação.',issue:69,
    primary:'W 460 x 89.0',secondary:wideColumn,diameter:'1',axis:'horizontal',parameters:{width:220,thickness:31.5,gage:140,upper:80}},
  LMSS:{label:'Mesas soldadas e alma parafusada',reference:'Cap. 7, §§ 7.1–7.4, pp. 143–144',
    note:'Chapa simples na alma e indicação de soldas de penetração nas mesas. A preparação local das juntas permanece pendente.',issue:86,
    primary:'W 610 x 155.0',secondary:'W 610 x 174.0',diameter:'1',axis:'horizontal',parameters:{width:115,thickness:12.5,rows:6,pitch:75,gage:75,gap:10,edge:40,weld:10}},
  LT:{label:'Componente T de perfil laminado',reference:'Cap. 8, §§ 8.1–8.2, pp. 157–158',
    note:'T obtido por corte centrado da alma do perfil de origem, com furação da mesa e da haste. Haste exposta para a interface do membro tracionado.',issue:86,
    primary:wideColumn,donor:teeDonor,axis:'horizontal',parameters:{teeLength:170,gage:85}},
  LMTS:{label:'Dois perfis T e cantoneiras na alma',reference:'Cap. 8, §§ 8.1–8.3, pp. 157–159',
    note:'Um T em cada mesa da viga e duas cantoneiras parafusadas na alma. Corte centrado da seção de origem do T.',issue:86,
    primary:'W 310 x 44.5',secondary:wideColumn,donor:teeDonor,axis:'horizontal',parameters:{rows:3,pitch:75,edge:40,teeLength:170,gage:85},parametersByComponent:{edge:'cantoneiras',gage:'perfisT'}},
  EP1:{label:'Emenda com alturas livres iguais',reference:'Cap. 9, §§ 9.1–9.3, pp. 189–191',
    note:'Encontro direto das seções. Cantoneira e assento auxiliares servem ao posicionamento durante a montagem.',issue:71,
    primary:wideColumn,secondary:wideColumn,axis:'vertical',parameters:{seat:12.5}},
  EP2:{label:'Emenda entre bitolas com chapa de transição',reference:'Cap. 9, §§ 9.1–9.2 e 9.4, pp. 189–190 e 194',
    note:'Perfis concêntricos com alturas livres diferentes e chapa de transição. A cantoneira é auxiliar de montagem.',issue:71,
    primary:'W 360 x 32.9',secondary:'W 410 x 75.0',axis:'vertical',parameters:{thickness:50}},
  PBR:{label:'Placa de base rotulada',reference:'Cap. 10, pp. 203–204 e 219',
    note:'Dois chumbadores entre as mesas do pilar. A pressão média é informativa para compressão centrada e contato integral assumido.',issue:81,
    primary:'W 310 x 52.0',diameter:'1',axis:'vertical',parameters:{...baseDimensions,blockY:450,width:300,length:450,thickness:31.5,anchorY:150,weld:6}},
  PBE:{label:'Placa de base engastada',reference:'Cap. 11, §§ 11.1–11.4, pp. 235–237',
    note:'Quatro chumbadores fora da projeção das mesas. Pressões lineares informativas enquanto a hipótese de contato integral for compatível.',issue:81,
    primary:'W 250 x 73.0 (H)',diameter:'1',axis:'vertical',parameters:{...baseDimensions,width:360,length:480,thickness:40,anchorX:360,anchorY:180,weld:8}},
} as const satisfies Record<string,TemplateDefinition>;

export type FamilyId = keyof typeof connectionLibrary;
export const familyIds = Object.keys(connectionLibrary) as FamilyId[];
export const templateFor = (id: FamilyId): TemplateDefinition => connectionLibrary[id];
export type FamilyProject = {
  version: 2; template: FamilyId; norm: typeof designStandard;
  primary: string; secondary: string|null; donor: string|null; diameter: Bolt;
  parameters: Partial<Record<Field,number>>;
  loadOffset: number; loads: Load[];
};
export const zeroLoad = (name: string): Load => ({name,factored:false,N:0,Vy:0,Vz:0,Mt:0,My:0,Mz:0});

export function newFamilyProject(id: FamilyId): FamilyProject {
  const def = templateFor(id);
  return {version:2,template:id,norm:designStandard,primary:def.primary,secondary:def.secondary??null,
    donor:def.donor??null,diameter:def.diameter??'3/4',
    parameters:{...def.parameters},loadOffset:0,loads:[zeroLoad('Combinação 1')]};
}

const isObject = (x: unknown): x is Record<string,unknown> => typeof x==='object' && x!==null && !Array.isArray(x);
const bounded = (x: unknown, limit: number): x is number => typeof x==='number' && Number.isFinite(x) && Math.abs(x)<=limit;
const knownProfile = (name: unknown) => profiles.some(profile => profile.name===name);
export function parseFamilyProject(raw: unknown): FamilyProject {
  if (!isObject(raw)||raw.version!==2||typeof raw.template!=='string'||!Object.hasOwn(connectionLibrary,raw.template)||raw.norm!==designStandard) {
    throw new Error('Versão, família ou referência normativa incompatível.');
  }
  const id = raw.template as FamilyId, def = templateFor(id);
  if (!knownProfile(raw.primary) || (def.secondary?!knownProfile(raw.secondary):raw.secondary!==null) ||
      (def.donor?!knownProfile(raw.donor):raw.donor!==null)) throw new Error('Perfil incompatível com as funções do template.');
  if (typeof raw.diameter!=='string'||!Object.hasOwn(bolts,raw.diameter)) throw new Error('Diâmetro não pertence ao catálogo.');
  if (!bounded(raw.loadOffset,5000)) throw new Error('Informe uma distância de referência dos esforços entre −5.000 e 5.000 mm.');
  if (!isObject(raw.parameters)) throw new Error('O projeto deve incluir os parâmetros do template.');
  const parameters = raw.parameters;
  for (const field of Object.keys(def.parameters) as Field[]) {
    if (!bounded(parameters[field],5000)) {
      const {label,unit} = dimensions[field];
      throw new Error(`Informe um número finito entre −5.000 e 5.000 no campo ${label}${unit?` [${unit}]`:''}.`);
    }
  }
  if (Object.keys(parameters).some(field=>!Object.hasOwn(def.parameters,field))) {
    throw new Error('O arquivo inclui parâmetros desconhecidos para este template.');
  }
  validateProjectLoads(raw.loads);
  return raw as FamilyProject;
}
