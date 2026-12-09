import {useEffect, useRef, useState, type ReactNode} from 'react';
import {createRoot} from 'react-dom/client';
import {Viewer,type Part,components} from './Viewer.tsx';
import {bolts,example,loadIssue,loadKeys,loadValueLimit,manual,parseProject,template} from './model.ts';
import type {Load, NumericField, Project} from './model.ts';
import {beamRootIssue,columnSegment} from './model.ts';
import {catalogue,evaluate,metals,profiles} from './checks.ts';
import './style.css';
import {lchsMefInputIssue} from './lchs-mef.ts';

import {summarizeVerification,verificationLabels} from './check-summary.ts';
import {familyIds,newFamilyProject,parseFamilyProject,templateFor} from './connection-library.ts';
import type {FamilyId,FamilyProject} from './connection-library.ts';
import {FamilyWorkspace} from './FamilyWorkspace.tsx';

const fmt=(x:number|null,digits=2)=> x===null?'—':new Intl.NumberFormat('pt-BR',{maximumFractionDigits:digits}).format(x);
const partNames:Record<Part,string>={viga:'Viga',pilar:'Pilar',chapa:'Chapa',parafusos:'Parafusos',soldas:'Soldas'};
const fields: Partial<Record<NumericField,[string,number]>>={
  height:['Altura da chapa [mm]',1],width:['Largura da chapa [mm]',1],
  thickness:['Espessura da chapa [mm]',.1],count:['Quantidade',1],gage:['Gabarito x [mm]',1],pitch:['Passo vertical [mm]',1],
  gap:['Folga na face do pilar [mm]',1],offsetY:['Deslocamento transversal y [mm]',1],
  offsetZ:['Deslocamento vertical z [mm]',1],weldLeg:['Perna do filete [mm]',.1],boltLength:['Comprimento sob cabeça [mm]',1],
};
type SolverCase = {size:number; nodes:number; elements:number; supports:number; loaded:number; quality:number;
  rx:number; rz:number; moment:number; forceError:number; momentError:number; probe:number; peakStress:number;
  peakElement:number; centroid:[number,number]; log:string; mesh:[number,number][][]};
type SolverResult = {model:string;gmsh:string;ccx:string;cases:SolverCase[];relativeDisplacementChange:number;equilibrated:boolean;qualified:boolean};
type Tab = 'componentes'|'esforços'|'verificações'|'MEF'|'memorial';
const tabNames: Record<Tab,string> = {componentes:'Componentes',esforços:'Esforços',verificações:'Verificações',MEF:'MEF',memorial:'Memorial'};

function exportJson(name:string,data:unknown) {
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)+'\n'],{type:'application/json'}));
  const anchor=document.createElement('a');
  anchor.href=url;anchor.download=name;anchor.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
}
function MeshPreview({data}:{data:SolverCase}) {
  const canvas=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const target=canvas.current!, ctx=target.getContext('2d');
    if(!ctx)return;
    const points=data.mesh.flat();
    const width=Math.max(...points.map(v=>v[0]));
    const semiHeight=Math.max(...points.map(v=>Math.abs(v[1])));
    const scale=Math.min(205/width,200/(semiHeight*2));
    ctx.clearRect(0,0,280,240);ctx.strokeStyle='#7596be';ctx.lineWidth=.55;
    const xy=(point:number[])=>[45+point[0]*scale,120-point[1]*scale] as const;
    ctx.beginPath();
    for(const triangle of data.mesh){
      ctx.moveTo(...xy(triangle[0]));for(const p of triangle.slice(1))ctx.lineTo(...xy(p));ctx.closePath();
    }
    ctx.stroke();
    ctx.beginPath();ctx.strokeStyle='#283e68';ctx.lineWidth=3;
    ctx.moveTo(...xy([0,-semiHeight]));ctx.lineTo(...xy([0,semiHeight]));ctx.stroke();
    ctx.beginPath();ctx.fillStyle='#b44034';ctx.arc(...xy(data.centroid),4,0,2*Math.PI);ctx.fill();
  },[data]);
  return <canvas className="mesh" ref={canvas} width={280} height={240} role="img" aria-label="Malha da chapa. Traço escuro é a borda fixa. Ponto vermelho indica elemento de pico de von Mises."/>;
}

function App() {
  const [project,setProject]=useState<Project>(()=>structuredClone(example));
  const [family,setFamily]=useState<FamilyProject|null>(null);
  const [familyRevision,setFamilyRevision]=useState(0);
  const [part,setPart]=useState<Part>('chapa');
  const [tab,setTab]=useState<Tab>('componentes');
  const [menu,setMenu]=useState(false);
  const [calculated,setCalculated]=useState<string|null>(null);
  const [loadIndex,setLoadIndex]=useState(0);
  const [fe,setFe]=useState<{key:string; data:SolverResult}|null>(null);
  const [meshIndex,setMeshIndex]=useState(2);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [search,setSearch]=useState<ReturnType<typeof searchCounts>|null>(null);
  const input=useRef<HTMLInputElement>(null);
  const output=evaluate(project);
  const key=JSON.stringify(project);
  const feKey=JSON.stringify([project,loadIndex]);
  const feCurrent=fe?.key===feKey;
  const fresh=calculated===key;
  const verification=summarizeVerification(output,fresh);
  const beam=profiles.find(p=>p.name===project.beam);
  const column=profiles.find(p=>p.name===project.column);
  const rootIssue=beamRootIssue(project.beamRoot,beam);
  const pillarSegment=beam&&column?columnSegment(project,beam,column):null;
  const valid=!output.diagnostics.some(d=>d.level==='error') && !!beam && !!column;
  const chosen=output.combinations[loadIndex];
  const {height,width,gage,pitch,count,thickness}=project;
  const mefInput={height,width,gage,pitch,count,thickness,vz:chosen.load.Vz};
  const mefIssue=loadIssue(chosen.load)??lchsMefInputIssue(mefInput);
  const mefRestriction=!valid?'Corrija a geometria antes de executar o MEF.':mefIssue;
  const currentFe=feCurrent?fe.data:null;
  const mesh=currentFe?.cases[meshIndex];

  const edit=<K extends keyof Project>(field:K,value:Project[K])=>{
    setProject(p=>({...p,[field]:value}));setMessage('');setSearch(null);
  };
  const editLoad=(patch:Partial<Load>)=>edit('loads',project.loads.map((load,i)=>i===loadIndex?{...load,...patch}:load));
  const nextTab=(value:Tab)=>{setTab(value);setMessage('');};
  const openPart=(value:Part)=>{setPart(value);nextTab('componentes');};
  const openFamily=(id:FamilyId)=>{
    setFamily(newFamilyProject(id));setFamilyRevision(n=>n+1);setMenu(false);setMessage('');
  };
  const loadExample=(count=3)=>{
    setFamily(null);
    setProject({...structuredClone(example),count,height:80+(count-1)*75});setLoadIndex(0);
    setCalculated(null);setFe(null);setSearch(null);setMessage('');setMenu(false);
  };
  const num=(field:NumericField)=>{
    const [label,step]=fields[field]!;
    const segment=field==='offsetZ'?pillarSegment:null;
    const limit=segment && segment.maxOffset>=0?segment.maxOffset:undefined;
    return <div key={field}>
      <label htmlFor={field}>{label}</label>
      <input id={field} type="number" value={project[field]} step={field==='offsetZ'?'any':step}
        min={limit===undefined?undefined:-limit} max={limit} aria-invalid={segment?!segment.fits:undefined}
        aria-describedby={segment?'offsetZ-range':undefined}
        onChange={e=>edit(field,e.currentTarget.value===''?0:e.currentTarget.valueAsNumber)}/>
      {segment&&<small id="offsetZ-range" className={segment.fits?'muted':'state excede'}>
        {limit===undefined?'A chapa excede a altura do trecho do pilar.':`Faixa de ±${fmt(limit,4)} mm em relação ao centro do trecho do pilar.`}
      </small>}
    </div>;
  };
  function profile(key:'beam'|'column'){
    const p=key==='beam'?beam:column;
    return <><label>Perfil W laminado<select aria-label={key==='beam'?'Perfil da viga':'Perfil do pilar'} value={project[key]} onChange={e=>edit(key,e.target.value)}>
      {!p&&<option>{project[key]}</option>}
      {profiles.map(row=><option key={row.name}>{row.name}</option>)}
    </select></label>{p&&<p className="muted">d {p.d_mm} · b {p.bf_mm} · tʷ {p.tw_mm} · tᶠ {p.tf_mm} mm. <a href={catalogue.url}>Procedência</a></p>}</>;
  }
  async function runFE(){
    if(busy||mefRestriction) return;
    setBusy(true);setMessage('');setFe(null);
    try{
      const response=await fetch('/api/lchs/mesh',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(mefInput)});
      const data=await response.json();
      if(!response.ok || data.error) throw new Error(data.error??'Falha na execução.');
      setFe({key:feKey,data:data as SolverResult});setMeshIndex(data.cases.length-1);
    }catch(error){setMessage(error instanceof Error?error.message:'Erro no MEF.');}
    finally{setBusy(false);}
  }

  const checks = fresh?chosen.checks:[];
  const table = fresh?chosen.table:null;
  return <><header className="top">
    <div className="brand"><span className="brand-mark">CS</span><div><strong>Connect-Struct</strong><small>OpenStruct · Ligações de aço</small></div></div>
    <div className="actions">
      <button onClick={()=>setMenu(!menu)} aria-expanded={menu}>Biblioteca</button>
      <button onClick={()=>input.current?.click()}>Abrir projeto</button>
      <button onClick={()=>{
        if(family){
          try {exportJson(`connect-struct-${family.template.toLowerCase()}.json`,parseFamilyProject(family));setMessage('');}
          catch(error){setMessage(error instanceof Error?error.message:'Falha ao salvar o projeto.');}
          return;
        }
        const invalidLoad=output.combinations.find(combo=>combo.inputIssues.length>0);
        if(rootIssue) setMessage(rootIssue);
        else if(invalidLoad?.issue) setMessage(invalidLoad.issue);
        else exportJson('connect-struct-lchs.json',project);
      }}>Salvar JSON</button>
      <input type="file" accept=".json,application/json" hidden ref={input} onChange={async e=>{
        const file=e.target.files?.[0];e.target.value='';if(!file)return;
        try{
          if(file.size>250_000)throw new Error('O projeto excede 250 KB.');
          const raw:unknown=JSON.parse(await file.text());
          if(raw&&typeof raw==='object'&&'version' in raw&&raw.version===2){
            setFamily(parseFamilyProject(raw));setFamilyRevision(n=>n+1);
          }else{
            setProject(parseProject(raw));setFamily(null);setLoadIndex(0);setCalculated(null);setFe(null);setSearch(null);
          }
          setMessage('');setMenu(false);
        }catch(error){setMessage(error instanceof Error?error.message:'Falha na leitura.');}
      }}/>
    </div>
  </header><main>
    {menu&&<section className="library card"><h2>Biblioteca paramétrica</h2>
      <div className="row-tools">
        <button onClick={()=>loadExample(3)}>Abrir exemplo da p. 96 · 3 parafusos</button>
        <button onClick={()=>loadExample(2)}>Abrir variante da p. 101 · 2 parafusos</button>
        {family&&<button onClick={()=>{setFamily(null);setMenu(false);setMessage('');}}>Retornar ao projeto LCHS</button>}
      </div>
      <div className="family-list">{familyIds.map(id=>{
        const item=templateFor(id);
        return <button className="family-option" key={id} onClick={()=>openFamily(id)} aria-label={`Abrir ${id}`}>
          <strong>{id}</strong><span>{item.label}</span><small>Montagem 3D · cálculo pendente</small>
        </button>;
      })}</div>
      <p><a href={manual.url}>Manual de referência das famílias</a></p>
    </section>}
    {message&&<div className="notice error" role="alert">{message}</div>}
    {family?<FamilyWorkspace key={familyRevision} project={family} onChange={value=>{setFamily(value);setMessage('');}}/>:<>
    <section className="title"><div><div className="eyebrow">CAPÍTULO 5 · GERDAU 2018</div><h1>LCHS · Chapa simples</h1>
      <p>Viga laminada conectada à mesa do pilar por chapa simples e dois filetes.</p></div>
      <div className="norm"><span>Edição de cálculo</span><strong>{manual.norm}</strong><span>Referência histórica</span></div>
    </section>
    <div className="workspace">
      <section className="card model-card">
        <div className="card-heading"><h2>Montagem</h2><span className="pill">W laminado · 90°</span></div>
        <Viewer project={project} beam={beam??profiles[0]} column={column??profiles[0]} selected={part} valid={valid} onSelect={openPart}/>
        <div className="dimensions"><span>Chapa <strong>{fmt(project.height)} × {fmt(project.width)} × {fmt(project.thickness)} mm</strong></span>
          <span>Linha de parafusos <strong>x = {fmt(project.gage)} mm</strong></span><span>Folga <strong>{fmt(project.gap)} mm</strong></span></div>
      </section>
      <section className="card details">
        <div className="card-heading"><h2>Projeto</h2><span className="pill">{fresh?'Verificações atuais':calculated?'Resultados desatualizados':'Sem verificação'}</span></div>
        <nav className="tabs" aria-label="Etapas">{(['componentes','esforços','verificações','MEF','memorial'] as Tab[]).map(t=><button key={t} aria-pressed={tab===t} onClick={()=>nextTab(t)}>{tabNames[t]}</button>)}</nav>
        <div className="panel">
        {tab==='componentes'&&<>
          <div className="part-select">{components.map(p=><button key={p} aria-pressed={part===p} onClick={()=>setPart(p)}>{partNames[p]}</button>)}</div>
          <h3>{partNames[part]}</h3>
          <div className="form-grid">
          {part==='viga'&&<>{profile('beam')}{num('gap')}{num('offsetY')}{num('offsetZ')}
            <div>
              <label htmlFor="beam-root">Raio da raiz confirmado [mm]</label>
              <input id="beam-root" type="number" step="any" min="0"
                value={project.beamRoot!==null&&Number.isFinite(project.beamRoot)?project.beamRoot:''}
                placeholder="Pendente" aria-invalid={!!rootIssue}
                aria-describedby={rootIssue?'beam-root-error':undefined}
                onChange={e=>{
                  const field=e.currentTarget;
                  edit('beamRoot',field.value===''&&!field.validity.badInput?null:field.valueAsNumber);
                }}/>
              {rootIssue&&<small id="beam-root-error" className="state excede">{rootIssue}</small>}
            </div></>}
          {part==='pilar'&&<>{profile('column')}<p className="muted">Mesa frontal no plano x = 0. Resistência do suporte pendente.</p></>}
          {part==='chapa'&&['height','width','thickness'].map(k=>num(k as NumericField))}
          {part==='parafusos'&&<>{num('count')}{num('gage')}{num('pitch')}{num('boltLength')}
            <label>Diâmetro nominal<select value={project.diameter} onChange={e=>edit('diameter',e.target.value as Project['diameter'])}>
              {Object.keys(bolts).map(d=><option key={d}>{d}</option>)}</select></label>
            <label>Furo padrão<input readOnly value={bolts[project.diameter].hole+' mm'}/></label>
            <label className="toggle"><input type="checkbox" checked={project.washer} onChange={e=>edit('washer',e.target.checked)}/> Arruelas</label>
            <p className="muted">ASTM A325N tipo 1, corte simples na rosca.</p></>}
          {part==='soldas'&&<>{num('weldLeg')}<label>Garganta efetiva<input readOnly value={fmt(project.weldLeg/Math.SQRT2)+' mm'}/></label>
            <p className="muted">Dois filetes E70XX em toda a altura da chapa. Soldas de penetração ainda indisponíveis.</p></>}
          </div>
        </>}
        {tab!=='componentes'&&tab!=='memorial'&&<label>Combinação<select value={loadIndex} onChange={e=>setLoadIndex(Number(e.target.value))}>
          {project.loads.map((load,index)=><option key={index} value={index}>{load.name||'Combinação sem nome'}</option>)}</select></label>}
        {tab==='esforços'&&<>
          <div className="row-tools"><button disabled={project.loads.length>=100} onClick={()=>{edit('loads',[...project.loads,{...example.loads[0], name:'Combinação '+(project.loads.length+1),Vz:0}]);setLoadIndex(project.loads.length);}}>Adicionar combinação</button>
          <button disabled={project.loads.length<2} onClick={()=>{edit('loads',project.loads.filter((_,i)=>i!==loadIndex));setLoadIndex(0);}}>Remover</button></div>
          <label>Identificação<input maxLength={120} value={chosen.load.name} onChange={e=>editLoad({name:e.target.value})}/></label>
          <div className="form-grid load-grid">
          {loadKeys.map((field,i)=>{
            const inputIssue=chosen.inputIssues.find(issue=>issue.field===field);
            const fieldId=`load-${field}`;
            const value=chosen.load[field];
            return <div key={field}>
              <label htmlFor={fieldId}>{field} [{i<3?'kN':'kN·m'}]</label>
              <input id={fieldId} type="number" step="any" min={-loadValueLimit} max={loadValueLimit}
                value={Number.isFinite(value)?value:''} aria-invalid={!!inputIssue}
                aria-describedby={inputIssue?fieldId+'-error':undefined}
                onChange={e=>editLoad({[field]:e.currentTarget.valueAsNumber})}/>
              {inputIssue&&<small id={fieldId+'-error'} className="state excede">{inputIssue.message}</small>}
            </div>;
          })}
          </div>
          <label className="toggle"><input type="checkbox" checked={chosen.load.factored} onChange={e=>editLoad({factored:e.target.checked})}/> Já majorados para ELU</label>
          <p>x da face do pilar em direção à viga; z para cima; y completa a base destra. Os eixos locais coincidem com os de projeto nesta disposição. Momentos pela regra da mão direita. Entrada no centro da linha de furos, no plano médio da chapa.</p>
          {chosen.atWeld&&<p>Na linha da solda: My = {fmt(chosen.atWeld.My)} kN·m. Transporte por r × F. A excentricidade transversal chapa–alma é desprezada, conforme p. 95.</p>}
          {chosen.issue&&!chosen.inputIssues.length&&<p className="notice">{chosen.issue}</p>}
        </>}
        {tab==='verificações'&&<>
          <button className="primary" disabled={!valid} onClick={()=>setCalculated(key)}>Verificar todas as combinações</button>
          <VerificationSummary data={verification}/>
          {table&&<p className="notice">Tabela histórica, p. {table.page}: Vᵣd = {fmt(table.rd)} kN, utilização {fmt(table.ratio*100,1)}%. Verifique o suporte separadamente.</p>}
          {checks.length>0&&<ChecksTable rows={checks}/>}
          <details><summary>Busca assistida por quantidade</summary><p>Avalia de 2 a 6 parafusos. Preserva passo e bordas verticais ajustando a altura. Demais parâmetros fixos. Ordena pela menor quantidade.</p>
           <button onClick={()=>setSearch(searchCounts(project))}>Comparar alternativas</button>
           {search&&<ul>{search.map(({project:candidate,verification})=><li key={candidate.count}>
             <details><summary>{candidate.count} parafusos · {verificationLabels[verification.status]}</summary>
               <VerificationSummary data={verification}/>
               {verification.canApply&&<button onClick={()=>{setProject(candidate);setSearch(null);}}>Aplicar</button>}
             </details></li>)}</ul>}
          </details>
        </>}
        {tab==='MEF'&&<>
          <p className="muted">Chapa elástica em tensão plana. Linha de solda idealizada como borda fixa. Carga repartida nos centros dos furos, como forças nodais. Sem furos físicos, contato, soldas, parafusos ou membros na malha.</p>
          <button className="primary" disabled={busy||!!mefRestriction} aria-describedby={mefRestriction?'lchs-mef-restriction':undefined}
            onClick={runFE}>{busy?'Executando Gmsh e CalculiX…':'Executar três malhas'}</button>
          {mefRestriction&&<p id="lchs-mef-restriction" className="notice" role="status">{mefRestriction}</p>}
          {fe&&!feCurrent&&<p className="notice">MEF desatualizado após alteração do projeto ou da combinação.</p>}
          {currentFe&&mesh&&<>
            <p>Gmsh {currentFe.gmsh} · CalculiX {currentFe.ccx.replace('This is Version ','')}. Equilíbrio {currentFe.equilibrated?'confirmado':'fora da tolerância'}.</p>
            <p className="notice">{currentFe.qualified?'Critério numérico da sonda atingido':'Critério numérico da sonda não atingido'}. Variação nas duas malhas mais finas: {fmt(currentFe.relativeDisplacementChange*100,2)}% (limite 5%).</p>
            <div className="table-wrap"><table><thead><tr><th>h [mm]</th><th>Triângulos</th><th>Qualidade mín.</th><th>uᶻ sonda [mm]</th><th>von Mises [MPa]</th></tr></thead><tbody>
              {currentFe.cases.map((row,i)=><tr key={row.size}><td><button aria-pressed={i===meshIndex} onClick={()=>setMeshIndex(i)}>{row.size}</button></td><td>{row.elements}</td><td>{fmt(row.quality,3)}</td><td>{fmt(row.probe,5)}</td><td>{fmt(row.peakStress)}</td></tr>)}
            </tbody></table></div>
            <MeshPreview data={mesh}/>
            <p className="muted">Reações Rₓ = {fmt(mesh.rx/1000)} kN, Rᶻ = {fmt(mesh.rz/1000)} kN, Mʸ = {fmt(mesh.moment/1e6)} kN·m. {mesh.supports} nós fixos (uₓ = uᶻ = 0) e {mesh.loaded} nós carregados em z.</p>
            <p className="muted">Pico bruto no elemento {mesh.peakElement}, coordenadas aproximadas x/z = {mesh.centroid.map(x=>fmt(x,1)).join(' / ')} mm. Picos junto a forças pontuais e apoios podem divergir com o refinamento.</p>
            <details><summary>Log dos executáveis</summary><pre>{mesh.log}</pre></details>
            <button onClick={()=>exportJson('lchs-mef.json',currentFe)}>Exportar MEF e malhas</button>
          </>}
        </>}
        {tab==='memorial'&&<>
          <button className="primary" onClick={()=>window.print()}>Imprimir / salvar PDF</button>
          <p className="muted">O memorial inclui os resultados calculados para a revisão atual do projeto.</p>
          <Memo project={project} data={output} verification={verification} segment={pillarSegment} fresh={fresh} fe={currentFe} feLoad={chosen.load.name}/>
        </>}
        </div>
      </section>
    </div>
    <section className="card diagnostics"><div className="card-heading"><h2>Validação geométrica e pendências</h2><span className="pill">{valid?'Pré-checagem geométrica concluída':'Geometria incompatível'}</span></div>
      <ul>{output.diagnostics.map(d=><li key={d.text} className={d.level}>{d.text}</li>)}</ul>
    </section>
    <footer>{manual.title} · Caso estático histórico · Verificações parciais · <a href={manual.url}>Manual de referência</a></footer>
    </>}
  </main></>;
}

type Verification = ReturnType<typeof summarizeVerification>;

function VerificationSummary({data}:{data:Verification}){
  const {governing}=data;
  return <section className="verification-summary" aria-label="Resumo da ligação">
    <h3>Resumo da ligação</h3>
    <p className={'state '+data.status}><strong>{verificationLabels[data.status]}</strong></p>
    {data.geometryErrors.length>0&&<ul>{data.geometryErrors.map(error=><li key={error.text}>{error.text}</li>)}</ul>}
    {data.combinations.length===0&&<p>Nenhuma combinação disponível.</p>}
    <ul className="verification-combinations">
      {data.combinations.map((combo,i)=><li key={i}>
        <p><strong>{combo.name}</strong> · <span className={'state '+combo.status}>{verificationLabels[combo.status]}</span></p>
        {combo.reason&&<p>{combo.reason}</p>}
        {combo.exceeded.length>0&&<p>Limites excedidos · {combo.exceeded.map(check=>check.label).join(', ')}.</p>}
        {combo.pending.length>0&&<p>Pendências · {combo.pending.map(check=>check.label).join(', ')}.</p>}
      </li>)}
    </ul>
    {governing&&<p className="muted">Maior utilização calculada · {governing.name} · {governing.check.label} · {fmt(governing.ratio*100,1)}%.</p>}
  </section>;
}

function ChecksTable({rows}:{rows:ReturnType<typeof evaluate>['combinations'][number]['checks']}){
  return <div className="table-wrap"><table><thead><tr><th>Verificação</th><th>Sd</th><th>Rd</th><th>Uso</th><th>Estado</th></tr></thead>
  <tbody>{rows.map(row=><tr key={row.id}><td><details><summary>{row.label}</summary><p>{row.method} {row.reference}.</p></details></td>
    <td>{fmt(row.sd)} {row.unit}</td><td>{fmt(row.rd)}</td><td>{row.ratio===null?'—':fmt(row.ratio*100,1)+'%'}</td>
    <td className={'state '+row.status}>{row.status}</td></tr>)}</tbody></table></div>;
}
function Memo({project,data,verification,segment,fresh,fe,feLoad}:{project:Project;data:ReturnType<typeof evaluate>;verification:Verification;segment:ReturnType<typeof columnSegment>|null;fresh:boolean;fe:SolverResult|null;feLoad:string}){
  const line=(title:string,value:ReactNode)=><li><strong>{title} </strong>{value}</li>;
  return <article className="memo"><h2>Memorial · LCHS</h2>
    <ul>
    {line('Referência',<a href={manual.url}>{template.reference}</a>)}
    {line('Edição normativa',project.norm)}
    {line('Perfis',project.beam+' / '+project.column+' · '+catalogue.source)}
    {line('Chapa',project.height+' × '+project.width+' × '+project.thickness+' mm')}
    {line('Parafusos',project.count+' × '+project.diameter+'″, furo '+bolts[project.diameter].hole+' mm, comprimento '+project.boltLength+' mm, '+(project.washer?'com':'sem')+' arruelas')}
    {line('Soldas',`Dois filetes de ${fmt(project.weldLeg)} mm, garganta ${fmt(project.weldLeg/Math.SQRT2)} mm e extensão ${fmt(project.height)} mm por linha.`)}
    {line('Disposição',`Passo ${project.pitch}; gabarito ${project.gage}; folga ${project.gap}; offsets y/z ${project.offsetY}/${project.offsetZ} mm. Raio da raiz da viga: ${project.beamRoot??'pendente'}.`)}
    {segment&&line('Posição vertical',`Trecho do pilar de ${fmt(segment.length,4)} mm centrado em z = 0. ${segment.maxOffset>=0?`Faixa de ±${fmt(segment.maxOffset,4)} mm para o centro da chapa e dos filetes. `:''}${segment.fits?'Chapa e filetes contidos no trecho.':'Chapa ou filetes fora do trecho.'} A faixa expressa apenas a compatibilidade geométrica.`)}
    {line('Materiais',Object.values(metals).map(m=>m.label+' fu='+m.fu+' MPa'+('fy' in m?' fy='+m.fy+' MPa':'')).join(' · '))}
    {line('Hipóteses',template.features.join(' · ')+'. x para a viga, z para cima, y completa a base destra. Esforços no centro do grupo e no plano da chapa. r = (gabarito, 0, 0) mm até a linha de ação a partir da solda.')}
    </ul>
    <VerificationSummary data={verification}/>
    {data.combinations.map((combo,i)=><section key={i}><h3>{combo.load.name||'Combinação sem nome'}</h3>
      <p>{loadKeys.map((field,i)=>`${field} ${combo.inputIssues.some(issue=>issue.field===field)?'inválido':fmt(combo.load[field])+(i<3?' kN':' kN·m')}`).join(' · ')}. {combo.load.factored?'Esforços já majorados.':'Esforços não majorados.'}
        {combo.atWeld&&<> My transportado à solda = {fmt(combo.atWeld.My)} kN·m.</>}</p>
      {fresh&&combo.table&&<p>Resistência histórica p. {combo.table.page} · {combo.table.rd} kN · {fmt(combo.table.ratio*100)}%.</p>}
      {fresh&&combo.checks.length>0&&<>{<ChecksTable rows={combo.checks}/>}<ol className="print-references">{combo.checks.map(row=><li key={row.id}>{row.label}. {row.method} {row.reference}.</li>)}</ol></>}
    </section>)}
    <h3>MEF</h3>
    {fe?<><p>{feLoad} · Gmsh {fe.gmsh} · {fe.ccx} · {fe.model}</p>
      <p>Equilíbrio {fe.equilibrated?'confirmado':'fora da tolerância'}. Variação da sonda {fmt(fe.relativeDisplacementChange*100)}%. Critério numérico {fe.qualified?'atingido':'não atingido'}.</p>
      <ul>{fe.cases.map(c=><li key={c.size}>h {c.size} mm · {c.elements} elementos · qualidade mín. {fmt(c.quality,3)} · Rz {fmt(c.rz/1000)} kN · My {fmt(c.moment/1e6)} kN·m · uᶻ {fmt(c.probe,5)} mm · pico bruto {fmt(c.peakStress)} MPa no elemento {c.peakElement}, x/z {c.centroid.map(x=>fmt(x,1)).join('/')} mm.</li>)}</ul>
    </>:<p>Sem MEF atual da combinação selecionada.</p>}
    <h3>Pendências</h3><ul><li>Suporte, validação profissional e verificações fora de domínio.</li>{data.diagnostics.map(d=><li key={d.text}>{d.text}</li>)}</ul>
  </article>;
}
function searchCounts(input:Project) {
  const edge=(input.height-(input.count-1)*input.pitch)/2;
  return [2,3,4,5,6].map(count=>{
    const project={...input,count,height:2*edge+(count-1)*input.pitch};
    return {project,verification:summarizeVerification(evaluate(project),true)};
  });
}

createRoot(document.getElementById('root')!).render(<App/>);
