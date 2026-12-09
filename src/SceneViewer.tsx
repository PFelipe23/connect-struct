import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';

function dispose(group:T.Object3D) {
  group.traverse(obj=>{
    if(obj instanceof T.Mesh || obj instanceof T.LineSegments){obj.geometry.dispose();(obj.material as T.Material).dispose();}
  });
}

type Scene = {scene:T.Scene; group?:T.Group; camera:T.PerspectiveCamera; controls:OrbitControls; renderer:T.WebGLRenderer;grid:T.GridHelper;axes:T.AxesHelper};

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

export type ScenePart<ID extends string> = {id: ID; label: string; color: number};

export function SceneViewer<ID extends string>({source,build,parts,selected,onSelect,valid,cutHeight,frameKey,floor='fixed'}:{
  source: object; build: () => T.Group; parts: readonly ScenePart<ID>[]; selected: ID; onSelect: (part: ID) => void;
  valid: boolean; cutHeight: number; frameKey: string; floor?: 'fixed'|'assembly';
}) {
  const buildGroup=useRef(build);
  buildGroup.current=build;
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
    const state:Scene={scene,camera,controls,renderer,grid,axes}; engine.current=state;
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
        const part = hit.object.userData.part as ID|undefined;
        if(part && (!renderer.clippingPlanes.length || renderer.clippingPlanes[0].distanceToPoint(hit.point)>=0)){
          select.current(part);break;
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown',down);
    renderer.domElement.addEventListener('pointerup',up);
    return ()=>{
      resize.disconnect();controls.dispose();dispose(scene);renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();engine.current=null;
    };
  },[]);
  useEffect(()=>{
    const e=engine.current;
    if(!e) return;
    if(e.group){dispose(e.group);e.scene.remove(e.group);e.group=undefined;}
    if(valid){
      e.group=buildGroup.current();e.scene.add(e.group);
      if(floor==='assembly'){
        const height=new T.Box3().setFromObject(e.group).min.y-12;
        e.grid.position.y=height;
        e.axes.position.y=height+1;
      }
    }
    e.renderer.render(e.scene,e.camera);
  },[source,valid,floor]);
  useEffect(()=>{
    if(engine.current && valid) frameAssembly(engine.current);
  },[frameKey,valid]);
  useEffect(()=>{
    const e=engine.current;
    if(!e?.group) return;
    e.renderer.clippingPlanes=cut?[new T.Plane(new T.Vector3(0,-1,0),cutHeight)]:[];
    for(const group of e.group.children){
      group.visible=!isolate || group.name===selected;
      group.position.set(0,0,exploded?(({viga:78,pilar:0,chapa:-42,parafusos:-105,soldas:-22} as Record<string,number>)[group.name]??-30):0);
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
  },[selected,isolate,glass,exploded,cut,source,cutHeight,valid]);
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
      {parts.map(({id,label,color})=><button key={id} aria-pressed={id===selected} onClick={()=>onSelect(id)}><i style={{backgroundColor:'#'+color.toString(16)}}/>{label}</button>)}
    </div>
  </div>;
}
