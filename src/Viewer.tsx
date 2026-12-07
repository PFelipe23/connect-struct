import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {beamLayout, bolts, columnSegment} from './model.ts';
import type {Profile,Project} from './model.ts';

export const components = ['viga','pilar','chapa','parafusos','soldas'] as const;
export type Part = typeof components[number];
export const colors:Record<Part,number>={viga:0x769ab7,pilar:0x5c7188,chapa:0x2966e6,parafusos:0xefb85b,soldas:0xdc854a};

function build(p:Project,b:Profile,c:Profile) {
  const root=new T.Group();
  const groups=Object.fromEntries(components.map(id=>{
    const group=new T.Group();
    group.name=id;
    root.add(group);
    return [id,group];
  })) as Record<Part,T.Group>;
  const material=(id:Part)=>new T.MeshStandardMaterial({color:colors[id],metalness:.28,roughness:.42,side:T.DoubleSide});
  const add=(id:Part,g:T.BufferGeometry,x:number,y:number,z:number)=>{
    const m=new T.Mesh(g,material(id));
    m.position.set(x,y,z);
    m.userData.part=id;
    groups[id].add(m);
    const edges=new T.LineSegments(new T.EdgesGeometry(g,25),new T.LineBasicMaterial({color:0x152f4b,transparent:true,opacity:.25}));
    m.add(edges);
    return m;
  };
  const box=(id:Part,x:number,y:number,z:number,dx:number,dy:number,dz:number)=>add(id,new T.BoxGeometry(dx,dy,dz),x,y,z);
  const {length:height}=columnSegment(p,b,c);
  const beamLength=Math.max(p.width+110,380);
  box('pilar',-c.tf_mm/2,0,0,c.tf_mm,height,c.bf_mm);
  box('pilar',-c.d_mm+c.tf_mm/2,0,0,c.tf_mm,height,c.bf_mm);
  box('pilar',-c.d_mm/2,0,0,c.d_mm-2*c.tf_mm,height,c.tw_mm);
  const layout=beamLayout(p,b);
  const holes=(left:number,right:number,half:number,depth:number)=>{
    const s=new T.Shape();
    s.moveTo(left,-half); s.lineTo(right,-half); s.lineTo(right,half); s.lineTo(left,half); s.closePath();
    for(const z of layout.holeZ){
      const h=new T.Path();
      h.absarc(p.gage,z,layout.holeRadius,0,Math.PI*2,true);
      s.holes.push(h);
    }
    return new T.ExtrudeGeometry(s,{depth,bevelEnabled:false,curveSegments:20});
  };
  box('viga',p.gap+beamLength/2,p.offsetZ+(b.d_mm-b.tf_mm)/2,-p.offsetY,beamLength,b.tf_mm,b.bf_mm);
  box('viga',p.gap+beamLength/2,p.offsetZ-(b.d_mm-b.tf_mm)/2,-p.offsetY,beamLength,b.tf_mm,b.bf_mm);
  add('viga',holes(p.gap,p.gap+beamLength,b.d_mm/2-b.tf_mm,b.tw_mm),0,p.offsetZ,-p.offsetY-b.tw_mm/2);
  add('chapa',holes(0,p.width,p.height/2,p.thickness),0,p.offsetZ,-layout.plateY-p.thickness/2);
  const d=bolts[p.diameter].d;
  const plateSide=layout.plateY+p.thickness/2;
  const webSide=p.offsetY-b.tw_mm/2;
  const cylinder=(z:number,y:number,radius:number,length:number,segments:number)=>{
    const m=add('parafusos',new T.CylinderGeometry(radius,radius,length,segments),p.gage,y,-z);
    m.rotation.x=Math.PI/2;
  };
  for(const z of layout.holeZ){
    const y=z+p.offsetZ;
    const start=plateSide+(p.washer?3:0);
    cylinder(start-p.boltLength/2,y,d/2,p.boltLength,20);
    cylinder(start+.29*d,y,.87*d,.58*d,6);
    cylinder(webSide-(p.washer?3:0)-.4*d,y,.87*d,.8*d,6);
    if(p.washer){
      cylinder(plateSide+1.5,y,.95*d,3,24);
      cylinder(webSide-1.5,y,.95*d,3,24);
    }
  }
  for(const sign of [-1,1]){
    const section=new T.Shape();
    const edge=-layout.plateY+sign*p.thickness/2;
    section.moveTo(0,edge);section.lineTo(p.weldLeg,edge);section.lineTo(0,edge+sign*p.weldLeg);section.closePath();
    const weld=add('soldas',new T.ExtrudeGeometry(section,{depth:p.height,bevelEnabled:false}),0,p.offsetZ+p.height/2,0);
    weld.rotation.x=Math.PI/2;
  }
  return root;
}
function dispose(group:T.Object3D) {
  group.traverse(obj=>{
    if(obj instanceof T.Mesh || obj instanceof T.LineSegments){obj.geometry.dispose();(obj.material as T.Material).dispose();}
  });
}

type Scene = {scene:T.Scene; group?:T.Group; camera:T.PerspectiveCamera; controls:OrbitControls; renderer:T.WebGLRenderer};

function frameAssembly(e:Scene, reset=false) {
  if(!e.group) return;
  const bounds=new T.Box3().setFromObject(e.group);
  const center=bounds.getCenter(new T.Vector3());
  const offset=reset?new T.Vector3(614,365,-650):e.camera.position.clone().sub(e.controls.target);
  let distance=offset.length();
  const direction=offset.normalize();
  const right=new T.Vector3().crossVectors(e.camera.up,direction).normalize();
  const up=new T.Vector3().crossVectors(direction,right);
  const tanY=Math.tan(T.MathUtils.degToRad(e.camera.fov)/2);
  // Cada canto precisa caber nos dois eixos da projeção, considerando sua profundidade.
  for(const x of [bounds.min.x,bounds.max.x]) for(const y of [bounds.min.y,bounds.max.y]) for(const z of [bounds.min.z,bounds.max.z]){
    const corner=new T.Vector3(x,y,z).sub(center);
    const required=Math.max(Math.abs(corner.dot(right))/(tanY*e.camera.aspect),Math.abs(corner.dot(up))/tanY);
    distance=Math.max(distance,corner.dot(direction)+required*1.1);
  }
  e.controls.maxDistance=Math.max(2400,distance);
  e.controls.target.copy(center);
  e.camera.position.copy(center).addScaledVector(direction,distance);
  e.controls.update();
  e.renderer.render(e.scene,e.camera);
}

export function Viewer({project,beam,column,selected,onSelect,valid}:{
    project:Project;beam:Profile;column:Profile;selected:Part;onSelect:(p:Part)=>void;valid:boolean
}) {
  const mount=useRef<HTMLDivElement>(null);
  const engine=useRef<Scene>(null);
  const [error,setError]=useState(false);
  const [isolate,setIsolate]=useState(false);
  const [glass,setGlass]=useState(false);
  const [exploded,setExploded]=useState(false);
  const [cut,setCut]=useState(false);
  const select=useRef(onSelect);
  select.current=onSelect;
  useLayoutEffect(()=>{
    const host=mount.current!;
    let renderer:T.WebGLRenderer;
    try {renderer=new T.WebGLRenderer({antialias:true,alpha:true});}
    catch {setError(true);return;}
    const scene=new T.Scene();
    const camera=new T.PerspectiveCamera(40,1,5,5000);
    camera.position.set(640,365,-650);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));
    renderer.localClippingEnabled=true;
    const controls=new OrbitControls(camera,renderer.domElement);
    controls.target.set(26,0,0);controls.update();
    controls.minDistance=130;controls.maxDistance=2400;
    scene.add(new T.HemisphereLight(0xffffff,0x677b92,2.1));
    const sun=new T.DirectionalLight(0xffffff,2.3);sun.position.set(320,640,-190);scene.add(sun);
    const grid=new T.GridHelper(1050,21,0x9aacc0,0xc8d4e0);grid.position.y=-320;scene.add(grid);
    const axes=new T.AxesHelper(48);axes.position.set(220,-319,90);scene.add(axes);
    host.appendChild(renderer.domElement);
    renderer.domElement.setAttribute('aria-label','Montagem 3D da ligação. Use também os botões de peças para selecionar.');
    const state:Scene={scene,camera,controls,renderer}; engine.current=state;
    const render=()=>renderer.render(scene,camera);
    const resizeViewport=()=>{
      const {clientWidth,clientHeight}=host;
      if(!clientWidth || !clientHeight)return;
      camera.aspect=clientWidth/clientHeight;camera.updateProjectionMatrix();
      renderer.setSize(clientWidth,clientHeight);
      if(state.group) frameAssembly(state);else render();
    };
    resizeViewport();
    const resize=new ResizeObserver(resizeViewport);
    resize.observe(host);
    controls.addEventListener('change',render);
    let pointer=[0,0];
    const down=(e:PointerEvent)=>{pointer=[e.clientX,e.clientY];};
    const up=(e:PointerEvent)=>{
      if (!state.group || Math.hypot(e.clientX-pointer[0],e.clientY-pointer[1])>5) return;
      const rect=renderer.domElement.getBoundingClientRect();
      const ray=new T.Raycaster();
      ray.setFromCamera(new T.Vector2((e.clientX-rect.left)/rect.width*2-1,1-(e.clientY-rect.top)/rect.height*2),camera);
      const hits=ray.intersectObjects(state.group.children.filter(item=>item.visible));
      for(const hit of hits){
        const part = hit.object.userData.part as Part|undefined;
        if(part && (!renderer.clippingPlanes.length || renderer.clippingPlanes[0].distanceToPoint(hit.point)>=0)){
          select.current(part);break;
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown',down);
    renderer.domElement.addEventListener('pointerup',up);
    return ()=>{
      resize.disconnect();controls.dispose();dispose(scene);renderer.dispose();renderer.domElement.remove();engine.current=null;
    };
  },[]);
  useEffect(()=>{
    const e=engine.current;
    if(!e) return;
    if(e.group){dispose(e.group);e.scene.remove(e.group);e.group=undefined;}
    if(valid){e.group=build(project,beam,column);e.scene.add(e.group);}
    e.renderer.render(e.scene,e.camera);
  },[project,beam,column,valid]);
  useEffect(()=>{
    if(engine.current && valid) frameAssembly(engine.current);
  },[project.offsetZ,beam.d_mm,column.d_mm,valid]);
  useEffect(()=>{
    const e=engine.current;
    if(!e?.group) return;
    e.renderer.clippingPlanes=cut?[new T.Plane(new T.Vector3(0,-1,0),project.offsetZ+project.height/4)]:[];
    for(const group of e.group.children){
      group.visible=!isolate || group.name===selected;
      group.position.set(0,0,exploded?({viga:78,pilar:0,chapa:-42,parafusos:-105,soldas:-22}[group.name]??0):0);
      group.traverse(obj=>{
        if(obj instanceof T.Mesh){
          const m=obj.material as T.MeshStandardMaterial;
          m.transparent=glass && obj.userData.part!==selected;
          m.opacity=m.transparent?.23:1;
          m.depthWrite=!m.transparent;
          m.emissive.setHex(obj.userData.part===selected?0x1d3352:0);
        }
      });
    }
    e.renderer.render(e.scene,e.camera);
  },[selected,isolate,glass,exploded,cut,project,beam,column,valid]);
  return <div className="viewer">
    <div className="view-tools" aria-label="Controles 3D">
      <button type="button" aria-pressed={glass} onClick={()=>setGlass(!glass)}>Transparência</button>
      <button type="button" aria-pressed={isolate} onClick={()=>setIsolate(!isolate)}>Isolar</button>
      <button type="button" aria-pressed={cut} onClick={()=>setCut(!cut)}>Corte</button>
      <button type="button" aria-pressed={exploded} onClick={()=>setExploded(!exploded)}>Explodir</button>
      <button type="button" onClick={()=>{if(engine.current) frameAssembly(engine.current,true);}}>Restaurar vista</button>
    </div>
    <div className="viewport" ref={mount}/>
    {(error||!valid)&&<p className="view-error">{error?'Visualização indisponível sem WebGL.':'Corrija os campos geométricos para montar a ligação.'}</p>}
    <div className="view-key">
      {components.map(id=><button key={id} aria-pressed={id===selected} onClick={()=>onSelect(id)}><i style={{backgroundColor:'#'+colors[id].toString(16)}}/>{id}</button>)}
    </div>
  </div>;
}
