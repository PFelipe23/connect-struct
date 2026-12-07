import {useMemo,useState} from 'react';
import * as T from 'three';
import {bolts,loadKeys,loadValueLimit,manual,profiles} from './model.ts';
import type {Load} from './model.ts';
import {dimensions,templateFor,zeroLoad} from './connection-library.ts';
import type {FamilyProject,Field} from './connection-library.ts';
import {SceneViewer} from './SceneViewer.tsx';
import {componentAppearance,renderAssembly} from './geometry/three-assembly.ts';
import {basePressure,generateFamily,transferFamilyLoad} from './geometry/families.ts';
import type {Component} from './geometry/assembly.ts';

const number = new Intl.NumberFormat('pt-BR',{maximumFractionDigits:3});
const tabs=['Componentes','Esforços','Verificações','MEF','Memorial'] as const;
const boltParts:Component[]=['parafusos','chumbadores'];
const unitFor=(i:number)=>i<3?'kN':'kN·m';
const fmt=(value:number)=>Number.isFinite(value)?number.format(value):'indisponível';
const describeLoad=(load:Load)=>loadKeys.map((key,i)=>`${key} ${fmt(load[key])} ${unitFor(i)}`).join(' · ');

function rolesFor(project:FamilyProject) {
  const splice=project.template==='EP1'||project.template==='EP2';
  const base=project.template==='PBR'||project.template==='PBE';
  const primary: Component=base||project.template==='LT'?'pilar':'viga';
  return [
    {field:'primary',component:primary,label:splice?'Perfil superior':primary==='pilar'?'Perfil do pilar':'Perfil da viga'},
    {field:'secondary',component:'pilar',label:splice?'Perfil inferior':'Perfil do pilar'},
    {field:'donor',component:'perfisT',label:'Perfil de origem do T'},
  ] as const;
}

export function FamilyWorkspace({project,onChange}:{project:FamilyProject;onChange:(project:FamilyProject)=>void}) {
  const def=templateFor(project.template);
  const {template,primary,secondary,donor,diameter,parameters}=project;
  const {geometry,errors}=useMemo(()=>generateFamily({template,primary,secondary,donor,diameter,parameters}),
    [template,primary,secondary,donor,diameter,parameters]);
  const [tab,setTab]=useState<typeof tabs[number]>('Componentes');
  const [selected,setSelected]=useState<Component>(project.template==='LT'||project.template==='LMTS'?'perfisT':
    ['LCPP','LCSP','EP1'].includes(project.template)?'cantoneiras':'chapa');
  const [index,setIndex]=useState(0);
  const [checked,setChecked]=useState<string|null>(null);
  const roles=rolesFor(project).filter(role=>project[role.field]!==null);
  const fields=Object.keys(def.parameters) as Field[];
  const groupOf=(field:Field)=>def.parametersByComponent?.[field]??dimensions[field].component;
  const boltPart:Component=project.template==='PBR'||project.template==='PBE'?'chumbadores':'parafusos';
  const layoutParts=new Set<Component>([...roles.map(role=>role.component),...fields.map(groupOf),boltPart,'soldas']);
  if (geometry) for (const s of geometry.solids) layoutParts.add(s.component);
  if (def.axis==='vertical' && project.secondary) layoutParts.add('cantoneiras');
  if (!geometry?.welds.length && ['LT','LMTS','LCPP'].includes(project.template)) layoutParts.delete('soldas');
  if (project.template==='LMSS') layoutParts.add('chapa');
  const allParts=[...layoutParts].map(id=>({id,...componentAppearance[id],label:
    def.axis==='vertical'&&project.secondary&&id==='viga'?'Trecho superior':
    def.axis==='vertical'&&project.secondary&&id==='pilar'?'Trecho inferior':componentAppearance[id].label}));
  const active=project.loads[index]??project.loads[0];
  const result=transferFamilyLoad(project,active);
  const pressure=geometry&&result?basePressure(project,result):null;
  const momentReversal=project.template==='LMPA'&&result!==null&&result.My<0;
  const revision=JSON.stringify(project);
  const verification=checked===revision?'Geometria conferida':checked?'Verificação desatualizada':'Geometria em edição';
  const axes=def.axis==='horizontal'?'xℓ = +X, yℓ = +Y e zℓ = +Z.':'xℓ = +Z, yℓ = +Y e zℓ = −X.';
  const changeLoad=(patch:Partial<Load>)=>onChange({...project,loads:project.loads.map((load,i)=>i===index?{...load,...patch}:load)});
  const choosePart=(part:Component)=>{setSelected(part);setTab('Componentes');};
  return <>
    <section className="title"><div><div className="eyebrow">GERDAU · 7ª EDIÇÃO · {def.reference.split(',')[0]}</div>
      <h1>{project.template} · {def.label}</h1><p>{def.note}</p></div>
      <div className="norm"><span>Base normativa prevista</span><strong>{project.norm}</strong><span>Dimensionamento pendente</span></div>
    </section>
    <div className="workspace">
      <section className="card model-card">
        <div className="card-heading"><h2>Montagem</h2><span className="pill">Perfis laminados</span></div>
        <SceneViewer source={geometry??project} build={()=>geometry?renderAssembly(geometry):new T.Group()} parts={allParts}
          selected={selected} onSelect={choosePart} valid={!!geometry} floor="assembly" cutHeight={def.axis==='vertical'?40:0} frameKey={JSON.stringify([template,primary,secondary,donor,parameters])}/>
        {geometry&&<div className="dimensions">
          <span>Fixadores<strong>{geometry.connectors.length}</strong></span><span>Trechos de solda<strong>{geometry.welds.length}</strong></span>
          <span>Referência<strong>{def.reference}</strong></span>
        </div>}
      </section>
      <section className="card details">
        <div className="card-heading"><h2>Projeto</h2><span className="pill">{geometry?verification:'Geometria incompatível'}</span></div>
        <nav className="tabs" aria-label="Etapas">{tabs.map(item=><button key={item} aria-pressed={tab===item} onClick={()=>setTab(item)}>{item}</button>)}</nav>
        <div className="panel">
          {tab==='Componentes'&&<>
            <div className="part-select">{allParts.map(({id,label})=><button key={id} aria-pressed={id===selected} onClick={()=>choosePart(id)}>{label}</button>)}</div>
            <h3>{allParts.find(item=>item.id===selected)?.label}</h3>
            {roles.filter(role=>role.component===selected).map(({field,label})=><label key={field}>{label}
              <select value={project[field]??''} onChange={e=>onChange({...project,[field]:e.target.value})}>
                {profiles.map(p=><option key={p.name}>{p.name}</option>)}
              </select>
            </label>)}
            <div className="form-grid">
              {fields.filter(field=>groupOf(field)===selected).map(field=>{
                const dimension=dimensions[field], value=parameters[field]!;
                return <label key={field}>{dimension.label}{dimension.unit?` [${dimension.unit}]`:''}
                  <input type="number" min={dimension.min} max={dimension.max} step={dimension.step}
                    value={Number.isFinite(value)?value:''} onChange={e=>onChange({...project,parameters:{...parameters,[field]:e.currentTarget.valueAsNumber}})}/>
                </label>;
              })}
              {boltParts.includes(selected)&&<>
                <label>Diâmetro nominal<select value={diameter} onChange={e=>onChange({...project,diameter:e.target.value as FamilyProject['diameter']})}>
                  {Object.keys(bolts).map(d=><option key={d} value={d}>{d}″</option>)}
                </select></label>
                <label>Furo geométrico [mm]<input readOnly value={bolts[diameter].hole}/></label>
              </>}
            </div>
            {selected==='soldas'&&<p className="muted">Os traços indicam o tipo e a extensão dos cordões. A preparação de junta e o acesso para soldar precisam de detalhamento.</p>}
          </>}
          {tab==='Esforços'&&<>
            <label>Combinação<select value={index} onChange={e=>setIndex(Number(e.target.value))}>
              {project.loads.map((load,i)=><option key={i} value={i}>{load.name||'Combinação sem nome'}</option>)}
            </select></label>
            <div className="row-tools">
              <button disabled={project.loads.length>=100} onClick={()=>{setIndex(project.loads.length);onChange({...project,loads:[...project.loads,zeroLoad(`Combinação ${project.loads.length+1}`)]});}}>Adicionar combinação</button>
              <button disabled={project.loads.length<2} onClick={()=>{setIndex(0);onChange({...project,loads:project.loads.filter((_,i)=>i!==index)});}}>Remover</button>
            </div>
            <label>Identificação<input value={active.name} maxLength={120} onChange={e=>changeLoad({name:e.target.value})}/></label>
            <div className="form-grid load-grid">{loadKeys.map((field,i)=><label key={field}>{field} [{unitFor(i)}]
              <input type="number" step="any" min={-loadValueLimit} max={loadValueLimit} value={Number.isFinite(active[field])?active[field]:''}
                onChange={e=>changeLoad({[field]:e.currentTarget.valueAsNumber})}/>
            </label>)}</div>
            <label className="toggle"><input type="checkbox" checked={active.factored} onChange={e=>changeLoad({factored:e.target.checked})}/> Esforços de cálculo já majorados</label>
            <label>Distância da interface à seção de entrada ao longo de xℓ [mm]<input type="number" step="any" min={-5000} max={5000}
              value={Number.isFinite(project.loadOffset)?project.loadOffset:''} onChange={e=>onChange({...project,loadOffset:e.currentTarget.valueAsNumber})}/></label>
            <p>{axes} N positivo em tração. Momentos seguem a regra da mão direita.</p>
            {momentReversal&&<p className="notice">My negativo na interface indica tração inferior nesta convenção. A chapa assimétrica descreve o detalhe para tração superior.</p>}
            {result?<p>Na interface após transporte por r × F · {describeLoad(result)}.</p>:<p className="notice">Informe esforços finitos e uma distância de referência válida.</p>}
          </>}
          {tab==='Verificações'&&<>
            <button className="primary" disabled={!geometry} onClick={()=>setChecked(revision)}>Conferir geometria</button>
            {checked===revision&&geometry&&<p>A geometria passa pelas verificações de contorno, alinhamento e compatibilidade implementadas para este arranjo.</p>}
            <p className="notice">Resistências, rigidez e verificações do suporte aguardam qualificação para esta família.</p>
            {pressure&&<p>Sob contato integral elástico assumido, a combinação selecionada produz pressão de {number.format(pressure.min)} a {number.format(pressure.max)} MPa.</p>}
            {!pressure&&boltPart==='chumbadores'&&<p className="muted">Para obter a pressão informativa, selecione uma combinação majorada em compressão dentro do recorte de contato integral.</p>}
          </>}
          {tab==='MEF'&&<p className="notice">A análise por elementos finitos desta família aguarda um modelo próprio e uma validação de referência.</p>}
          {tab==='Memorial'&&<>
            <button className="primary" onClick={()=>window.print()}>Imprimir / salvar PDF</button>
            <article className="memo"><h2>{project.template} · {def.label}</h2>
              <p>{project.norm} · Base prevista. Dimensionamento e MEF pendentes.</p>
              <p>{def.note}</p><p><a href={manual.url}>{def.reference} · Manual Gerdau</a></p>
              <ul>{roles.map(({field,label})=><li key={field}>{label} · {project[field]}</li>)}
                {fields.map(field=><li key={field}>{dimensions[field].label} · {fmt(parameters[field]!)} {dimensions[field].unit}</li>)}
                <li>{verification}</li>
                {errors.map((error,i)=><li key={i}>{error}</li>)}
              </ul>
              <p>{axes} Distância da seção de entrada à interface de {fmt(project.loadOffset)} mm ao longo de xℓ.</p>
              {project.loads.map((load,i)=>{
                const moved=transferFamilyLoad(project,load), p=geometry&&moved?basePressure(project,moved):null;
                return <section key={i}><h3>{load.name||'Combinação sem nome'}</h3>
                  <p>{describeLoad(load)}. {load.factored?'Esforços majorados.':'Esforços sem indicação de majoração.'}</p>
                  {moved&&<p>Na interface · {describeLoad(moved)}.</p>}
                  {p&&<p>Pressão informativa em contato integral de {number.format(p.min)} a {number.format(p.max)} MPa.</p>}
                </section>;
              })}
            </article>
          </>}
        </div>
      </section>
    </div>
    <section className="card diagnostics"><div className="card-heading"><h2>Validação geométrica e pendências</h2></div>
      <ul>{errors.map((error,i)=><li key={i} className="error">{error}</li>)}
        <li>Confirme raios de laminação, tolerâncias, roscas, ferramenta e preparação das soldas conforme os componentes adotados.</li>
      </ul>
    </section>
    <footer><a href={manual.url}>{manual.title}</a> · {def.reference}</footer>
  </>;
}
