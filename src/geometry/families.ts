import {bolts, loadKeys, loadValueLimit, profiles, transport} from '../model.ts';
import type {Load, Profile} from '../model.ts';
import {dimensions, templateFor} from '../connection-library.ts';
import type {FamilyProject, Field} from '../connection-library.ts';
import {AssemblyBuilder} from './assembly.ts';
import type {AssemblyGeometry, Hole, Point} from './assembly.ts';

const clear = (p: Profile) => p.d_mm-2*p.tf_mm;
const stdProfile = (p: Profile) => Number(/^[A-Z]+ (\d+)/.exec(p.name)?.[1]);

type Values = (field: Field) => number;
type Fastener = {d: number; hole: number};
const centered = (n: number, pitch: number) => Array.from({length:n},(_,i)=>(i-(n-1)/2)*pitch);
const holesAt = (id: string, at: Point[], bolt: Fastener): Hole[] => at.map((p,i)=>({id:`${id}-${i+1}`,at:p,diameter:bolt.hole}));
const faceGroup = (id: string, gage: number, rows: number[], bolt: Fastener) =>
  holesAt(id,rows.flatMap(z=>[-gage/2,gage/2].map((y): Point=>[0,y,z])),bolt);

function faceSupport(g: AssemblyBuilder, p: Profile, b: Profile, holes: Hole[], extent = b.d_mm/2) {
  const height = 2*Math.max(extent+115,p.d_mm/2+115);
  const boltEnvelope = holes.length ? Math.max(...holes.map(h=>Math.abs(h.at[1])+h.diameter/2)) : 0;
  g.require(boltEnvelope < p.bf_mm/2,'Furação fora da largura da mesa do pilar.');
  for (const h of holes) {
    g.require(Math.abs(h.at[1]) > p.tw_mm/2+h.diameter/2,'Furo na mesa interfere com a alma do pilar.');
  }
  g.column(p,'pilar',-p.d_mm/2,-height/2,height,{face:holes});
}

function endPlate(g: AssemblyBuilder, b: Profile, c: Profile, v: Values, fastener: Fastener, family: FamilyProject['template']) {
  const thickness=v('thickness'), width=v('width'), gage=v('gage');
  const flexible=family==='LCHE';
  const symmetric=family==='LMPA-S';
  let bottom=-clear(b)/2, top=clear(b)/2;
  let rows = flexible ? Array.from({length:v('rows')},(_,i)=>b.d_mm/2-75-i*v('pitch')) : [];
  if (!flexible) {
    const near = fastener.d<=19 ? 30 : fastener.d===22 ? 35 : 40;
    bottom=-b.d_mm/2-(symmetric?v('upper'):v('lower'));
    top=b.d_mm/2+v('upper');
    const inside=clear(b)/2-near;
    g.require(inside>near,'A altura livre entre mesas é insuficiente para as linhas internas de parafusos.');
    rows=[-inside,inside,b.d_mm/2+near];
    if (symmetric) rows.unshift(-b.d_mm/2-near);
  }
  g.require(gage/2>b.tw_mm/2+fastener.hole/2,'O grupo de parafusos interfere com a alma da viga.');
  g.require(width <= c.bf_mm,'A placa ultrapassa a largura da mesa do pilar nesta disposição.');
  const holes=faceGroup('fixador-chapa-topo',gage,rows,fastener);
  faceSupport(g,c,b,holes,Math.max(top,-bottom));
  g.box('chapa','chapa-de-extremidade',[thickness/2,0,(top+bottom)/2],[thickness,width,top-bottom],0,holes);
  g.beam(b,thickness,Math.max(380,b.d_mm));
  g.fasteners(holes,0,-c.tf_mm,thickness,fastener.d);
  if (flexible) {
    const leg=v('weld');
    g.require(leg<=Math.min(b.tw_mm,thickness),'A perna do filete excede a menor espessura unida.');
    for (const s of [-1,1]) g.weld(`filete-alma-${s}`,[thickness,s*b.tw_mm/2,bottom],[thickness,s*b.tw_mm/2,top],leg);
  } else penetration(g,b,thickness,true);
}

function penetration(g: AssemblyBuilder, b: Profile, x: number, web: boolean) {
  for (const s of [-1,1]) {
    const z=s*(b.d_mm-b.tf_mm)/2;
    g.weld(`penetração-mesa-${s}`,[x,-b.bf_mm/2,z],[x,b.bf_mm/2,z],b.tf_mm,'penetração total');
  }
  if (web) g.weld('penetração-alma',[x,0,-clear(b)/2],[x,0,clear(b)/2],b.tw_mm,'penetração total');
}

function anglePair(g: AssemblyBuilder, b: Profile, c: Profile, data: {leg:number; thickness:number; gage:number; rows:number[]; edge:number; weld?:number}, f: Fastener) {
  const {leg,thickness,gage,rows,edge,weld}=data;
  const y=b.tw_mm/2, a=(rows[0]+rows.at(-1)!)/2;
  const length=rows.at(-1)!-rows[0]+2*edge;
  const face: Hole[]=[];
  const web=holesAt('parafuso-alma',rows.map(z=>[gage,0,z]),f);
  g.require(length>=b.d_mm/2,'As cantoneiras têm comprimento menor que metade da altura da viga de referência.');
  g.require(Math.abs(a)+length/2<=clear(b)/2,'As cantoneiras interferem com as mesas da viga sem recortes.');
  if (weld!==undefined) g.require(weld<=Math.min(b.tw_mm,thickness),'A perna do filete excede a menor espessura unida.');
  for (const side of [-1,1]) {
    const supportHoles=holesAt(`parafuso-apoio-${side}`,rows.map(z=>[0,side*(y+gage),z]),f);
    face.push(...supportHoles);
    g.box('cantoneiras',`cantoneira-aba-suporte-${side}`,[thickness/2,side*(y+leg/2),a],[thickness,leg,length],0,supportHoles);
    g.box('cantoneiras',`cantoneira-aba-viga-${side}`,[(leg+thickness)/2,side*(y+thickness/2),a],[leg-thickness,thickness,length],1,weld===undefined?web:[]);
    if (weld!==undefined) g.weld(`filete-aba-viga-${side}`,[leg,side*y,a-length/2],[leg,side*y,a+length/2],weld);
  }
  g.fasteners(face,0,-c.tf_mm,thickness,f.d);
  if (weld===undefined) g.fasteners(web,1,-y-thickness,y+thickness,f.d);
  return {face,web:weld===undefined?web:[]};
}

function tee(g:AssemblyBuilder, p:Profile, c:Profile, centerZ:number, length:number, gage:number, id:string, f:Fastener, linked?:Profile) {
  const reach=p.d_mm/2, lateral=length/4;
  const prefix=`T-${id}`;
  const face=holesAt(`${prefix}-fixador-apoio`,[-gage/2,gage/2].flatMap(z=>[-lateral,lateral].map((y):Point=>[0,y,centerZ+z])),f);
  const ys=[-lateral,lateral];
  const stem=holesAt(`${prefix}-fixador-haste`,[p.tf_mm+(reach-p.tf_mm)*.32,p.tf_mm+(reach-p.tf_mm)*.74].flatMap(x=>ys.map((y):Point=>[x,y,centerZ])),f);
  g.require(p.bf_mm>=130 && stdProfile(p)>=310,'O T de corte centrado requer perfil de origem W 310 ou maior, com mesa de pelo menos 130 mm.');
  g.require([140,170,200,230].includes(length),'Selecione um comprimento de T do recorte geométrico do manual: 140, 170, 200 ou 230 mm.');
  g.require(gage/2>p.tw_mm/2+f.hole/2,'A furação de face do T cruza a espessura da haste.');
  g.box('perfisT',`${prefix}-mesa`,[p.tf_mm/2,0,centerZ],[p.tf_mm,length,p.bf_mm],0,face);
  g.box('perfisT',`${prefix}-haste`,[(reach+p.tf_mm)/2,0,centerZ],[reach-p.tf_mm,length,p.tw_mm],2,stem);
  g.fasteners(face,0,-c.tf_mm,p.tf_mm,f.d);
  if (linked) {
    g.require(length>=linked.bf_mm-10 && length<=linked.bf_mm+40,'Comprimento do T fora da faixa de referência em relação à largura da mesa da viga.');
    const side=Math.sign(centerZ);
    g.fasteners(stem,2,centerZ+side*p.tw_mm/2,centerZ-side*(p.tw_mm/2+linked.tf_mm),f.d);
  }
  return {face,stem};
}

function splice(g: AssemblyBuilder, upper: Profile, lower: Profile, transition: number, seat: number, f: Fastener) {
  const unequal=Math.abs(clear(upper)-clear(lower))>.1;
  g.require((transition>0)===unequal,'Escolha EP1 para alturas livres iguais (tolerância de 0,1 mm) ou EP2 para alturas livres diferentes.');
  g.require(upper.bf_mm<=lower.bf_mm && upper.tf_mm<=lower.tf_mm,'A mesa do trecho inferior deve ter largura e espessura pelo menos iguais às do superior.');
  if (transition>0) g.require(Math.abs(stdProfile(upper)-stdProfile(lower))<=50,'Diferença nominal superior a 50 mm no recorte EP2.');
  const angle=102, thick=9.5, auxWidth=150, gage=65, centerY=upper.tw_mm/2;
  const upperHoles=holesAt('auxiliar-superior',[-40,40].map(x=>[x,0,transition+gage]),f);
  const flat=holesAt('auxiliar-assento',[-40,40].map(x=>[x,centerY+gage,transition]),f);
  g.column(lower,'trecho-inferior',0,-310,310);
  g.column(upper,'trecho-superior',0,transition,310,{web:upperHoles},'viga');
  if (transition>0) {
    g.box('chapa','chapa-de-transição',[0,Math.max(0,centerY+angle-lower.bf_mm/2)/2,transition/2],
      [Math.max(lower.d_mm,upper.d_mm),Math.max(lower.bf_mm,centerY+angle+lower.bf_mm/2),transition],2,flat);
  } else {
    g.box('cantoneiras','assento-auxiliar',[0,centerY+angle/2,-seat/2],[auxWidth,angle,seat],2,flat);
  }
  g.require(clear(lower)>auxWidth,'O assento da cantoneira auxiliar interfere com as mesas da seção inferior.');
  g.box('cantoneiras','aba-auxiliar-vertical',[0,centerY+thick/2,transition+angle/2],[auxWidth,thick,angle],1,upperHoles);
  g.box('cantoneiras','aba-auxiliar-horizontal',[0,centerY+(thick+angle)/2,transition+thick/2],[auxWidth,angle-thick,thick],2,flat);
  g.fasteners(upperHoles,1,-centerY,centerY+thick,f.d);
  g.fasteners(flat,2,transition-(transition||seat),transition+thick,f.d);
  const interfaces=transition>0 ? [{profile:lower,z:0},{profile:upper,z:transition}] : [{profile:upper,z:0}];
  for (const [i,{profile,z}] of interfaces.entries()) {
    for (const side of [-1,1]) {
      const x=side*(profile.d_mm-profile.tf_mm)/2;
      g.weld(`emenda-mesa-${i}-${side}`,[x,-profile.bf_mm/2,z],[x,profile.bf_mm/2,z],profile.tf_mm,'penetração total');
    }
    g.weld(`emenda-alma-${i}`,[-clear(profile)/2,0,z],[clear(profile)/2,0,z],profile.tw_mm,'penetração total');
  }
}

function base(g: AssemblyBuilder, b: Profile, v: Values, f: Fastener, fixed: boolean) {
  const x=v('length'), y=v('width'), t=v('thickness'), grout=v('grout'), leg=v('weld');
  const halfX=fixed?v('anchorX')/2:0, halfY=v('anchorY')/2;
  const centers: Point[] = (fixed?[-halfX,halfX]:[0]).flatMap(ax=>[-halfY,halfY].map((ay): Point=>[ax,ay,0]));
  const holes=holesAt('chumbador',centers,f);
  g.require(x>=b.d_mm+2*leg && y>=b.bf_mm+2*leg,'Placa sem projeção suficiente para a seção e os filetes indicados.');
  g.require(v('blockX')>=x && v('blockY')>=y,'A placa excede o contorno do bloco em planta.');
  g.require(v('embedment')<v('blockHeight'),'Embutimento indicado excede a altura útil geométrica do bloco.');
  g.require(fixed?halfX-f.hole/2>b.d_mm/2+leg:halfY-f.hole/2>b.tw_mm/2+leg,
    'Os chumbadores interferem com o pilar ou com o espaço da solda.');
  g.require(leg<=Math.min(t,b.tf_mm,b.tw_mm),'A perna do filete excede a menor espessura unida da base.');
  g.column(b,'pilar',0,t,Math.max(380,b.d_mm));
  g.box('chapa','placa-de-base',[0,0,t/2],[x,y,t],2,holes);
  if (grout>0) g.box('graute','camada-de-graute',[0,0,-grout/2],[x,y,grout],2,holes);
  g.box('concreto','bloco-de-concreto',[0,0,-grout-v('blockHeight')/2],[v('blockX'),v('blockY'),v('blockHeight')]);
  g.fasteners(holes,2,t,-grout-v('embedment'),f.d,true);
  for (const s of [-1,1]) {
    g.weld(`filete-mesa-base-${s}`,[s*b.d_mm/2,-b.bf_mm/2,t],[s*b.d_mm/2,b.bf_mm/2,t],leg);
    g.weld(`filete-alma-base-${s}`,[-clear(b)/2,s*b.tw_mm/2,t],[clear(b)/2,s*b.tw_mm/2,t],leg);
  }
}

export type FamilyGeometryInput = Pick<FamilyProject,'template'|'primary'|'secondary'|'donor'|'diameter'|'parameters'>;

export function generateFamily(project: FamilyGeometryInput): {geometry: AssemblyGeometry|null; errors: string[]} {
  const g=new AssemblyBuilder(), def=templateFor(project.template);
  const b=profiles.find(p=>p.name===project.primary), c=profiles.find(p=>p.name===project.secondary), donor=profiles.find(p=>p.name===project.donor);
  const f=bolts[project.diameter], v=(field:Field)=>project.parameters[field]??NaN;
  g.require(!!b&&(!def.secondary||!!c)&&(!def.donor||!!donor),'Confira os perfis requeridos pelo template.');
  g.require(!!f,'Diâmetro de parafuso desconhecido.');
  for (const field of Object.keys(def.parameters) as Field[]) {
    const rule=dimensions[field], x=v(field);
    g.require(Number.isFinite(x)&&x>=rule.min&&x<=rule.max&&(field!=='rows'||Number.isInteger(x)),
      `${rule.label} deve estar entre ${rule.min} e ${rule.max}${rule.unit?' '+rule.unit:''}${field==='rows'?' em valor inteiro':''}.`);
  }
  if (!b||g.errors.length) return {geometry:null,errors:g.errors};
  switch (project.template) {
    case 'LCHE': case 'LMPA': case 'LMPA-S': endPlate(g,b,c!,v,f,project.template); break;
    case 'LCPP': case 'LCSP': {
      const top=b.d_mm/2-75;
      const rows=Array.from({length:v('rows')},(_,i)=>top-(v('rows')-1-i)*v('pitch'));
      g.require(stdProfile(b)>=250 && stdProfile(b)<=530,'O recorte de cantoneiras sem recortes abrange vigas W 250 a W 530.');
      g.require(v('gap')<v('leg') && (project.template==='LCSP'||v('gage')>v('gap')),'A folga impede o encontro da cantoneira com a viga.');
      const boltHoles=anglePair(g,b,c!,{leg:v('leg'),thickness:v('thickness'),gage:v('gage'),rows,edge:v('edge'),
        weld:project.template==='LCSP'?v('weld'):undefined},f);
      g.beam(b,v('gap'),380,{web:boltHoles.web}); faceSupport(g,c!,b,boltHoles.face); break;
    }
    case 'LMSS': {
      const pitch=v('pitch'), h=(v('rows')-1)*pitch+2*v('edge'), t=v('thickness'), leg=v('weld');
      const web=holesAt('parafuso-chapa-alma',centered(v('rows'),pitch).map(z=>[v('gage'),0,z]),f);
      g.require(h<clear(b),'Chapa interfere com as mesas da viga.');
      g.require(b.bf_mm<=c!.bf_mm,'A mesa da viga excede a largura da mesa do suporte.');
      g.require(leg<=Math.min(t,c!.tf_mm),'A perna do filete excede a menor espessura unida.');
      g.beam(b,0,Math.max(380,v('width')+120),{web},v('gap')); faceSupport(g,c!,b,[]);
      g.box('chapa','chapa-simples-na-alma',[v('width')/2,(b.tw_mm+t)/2,0],[v('width'),t,h],1,web);
      g.fasteners(web,1,-b.tw_mm/2,b.tw_mm/2+t,f.d);
      for (const [i,y] of [b.tw_mm/2,b.tw_mm/2+t].entries()) g.weld(`filete-chapa-${i}`,[0,y,-h/2],[0,y,h/2],leg);
      penetration(g,b,0,false); break;
    }
    case 'LT': {
      const connection=tee(g,donor!,b,0,v('teeLength'),v('gage'),'único',f);
      faceSupport(g,b,donor!,connection.face); break;
    }
    case 'LMTS': {
      const offset=(b.d_mm+donor!.tw_mm)/2;
      const top=tee(g,donor!,c!,offset,v('teeLength'),v('gage'),'superior',f,b);
      const bottom=tee(g,donor!,c!,-offset,v('teeLength'),v('gage'),'inferior',f,b);
      const angles=anglePair(g,b,c!,{leg:102,thickness:8,gage:65,rows:centered(v('rows'),v('pitch')),edge:v('edge')},f);
      g.beam(b,Math.max(10,donor!.tf_mm),400,{top:top.stem,bottom:bottom.stem,web:angles.web});
      faceSupport(g,c!,b,[...top.face,...bottom.face,...angles.face],offset+donor!.bf_mm/2); break;
    }
    case 'EP1': case 'EP2': splice(g,b,c!,project.template==='EP1'?0:v('thickness'),project.template==='EP1'?v('seat'):0,f); break;
    case 'PBR': case 'PBE': base(g,b,v,f,project.template==='PBE'); break;
  }
  return {geometry:g.errors.length?null:g.geometry,errors:g.errors};
}

export function transferFamilyLoad(project: FamilyProject, load: Load) {
  if (!loadKeys.every(field=>Number.isFinite(load[field])&&Math.abs(load[field])<=loadValueLimit)||
      !Number.isFinite(project.loadOffset)||Math.abs(project.loadOffset)>5000) return null;
  return transport(load,[project.loadOffset,0,0]);
}

export function basePressure(project: FamilyProject, atInterface: Load) {
  const {N,Vy,Vz,Mt,My,Mz,factored}=atInterface;
  if ((project.template!=='PBR'&&project.template!=='PBE')|| !factored || N>=0 || Vy!==0 || Vz!==0 || Mt!==0 ||
      (project.template==='PBR'&&(My!==0||Mz!==0))) return null;
  const {width,length}=project.parameters;
  if (!width||!length) return null;
  // Eixos locais da base xℓ=+Z, yℓ=+Y, zℓ=−X. Pressões em N/mm².
  const mean=-1000*N/(width*length);
  const variation=6e6*(Math.abs(My)/length+Math.abs(Mz)/width)/(width*length);
  if (mean<variation) return null;
  return {min:mean-variation,max:mean+variation};
}
