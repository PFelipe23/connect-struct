import * as T from 'three';
import type {AssemblyGeometry, Axis, Component, Point} from './assembly.ts';
import {planeAxes} from './assembly.ts';

export const componentAppearance: Record<Component,{label:string;color:number}> = {
  viga:{label:'Viga',color:0x769ab7},pilar:{label:'Pilar',color:0x5c7188},chapa:{label:'Chapa',color:0x2966e6},
  cantoneiras:{label:'Cantoneiras',color:0x3959a7},perfisT:{label:'Perfis T',color:0x5377a6},parafusos:{label:'Parafusos',color:0xefb85b},
  soldas:{label:'Soldas',color:0xdc854a},chumbadores:{label:'Chumbadores',color:0xefb85b},
  concreto:{label:'Bloco de concreto',color:0x9da4a4},graute:{label:'Graute',color:0xd2d3c4},
};

const toThree = ([x,y,z]:Point) => new T.Vector3(x,z,-y);
function direction(axis: Axis) {
  const unit:Point=[0,0,0]; unit[axis]=1; return toThree(unit);
}

export function renderAssembly(model: AssemblyGeometry) {
  const root=new T.Group(), groups=new Map<Component,T.Group>();
  const add=(component:Component,id:string,geometry:T.BufferGeometry)=>{
    let group=groups.get(component);
    if (!group) {
      group=new T.Group(); group.name=component; root.add(group); groups.set(component,group);
    }
    const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({color:componentAppearance[component].color,metalness:.2,roughness:.55}));
    mesh.userData.part=component;
    mesh.userData.entity=id;
    mesh.add(new T.LineSegments(new T.EdgesGeometry(geometry,25),new T.LineBasicMaterial({color:0x152f4b,transparent:true,opacity:.25})));
    group.add(mesh);
    return mesh;
  };
  const up=new T.Vector3(0,1,0);
  function cylinder(component:Component,id:string,from:T.Vector3,to:T.Vector3,r:number,segments:number) {
    const mesh=add(component,id,new T.CylinderGeometry(r,r,from.distanceTo(to),segments));
    mesh.position.copy(from).lerp(to,.5);
    mesh.quaternion.setFromUnitVectors(up,to.clone().sub(from).normalize());
  }
  for (const s of model.solids) {
    const shape=new T.Shape(s.outline.map(([u,v])=>new T.Vector2(u,v)));
    const [u,v]=planeAxes[s.axis];
    for (const h of s.holes) {
      const path=new T.Path();
      path.absarc(h.at[u]-s.center[u],h.at[v]-s.center[v],h.diameter/2,0,Math.PI*2,true);
      shape.holes.push(path);
    }
    const normal=direction(s.axis);
    const mesh=add(s.component,s.id,new T.ExtrudeGeometry(shape,{depth:s.depth,bevelEnabled:false,curveSegments:16}));
    mesh.setRotationFromMatrix(new T.Matrix4().makeBasis(direction(u),direction(v),normal));
    mesh.position.copy(toThree(s.center)).addScaledVector(normal,-s.depth/2);
  }
  for (const fastener of model.connectors) {
    const start=toThree(fastener.from), end=toThree(fastener.to), axis=end.clone().sub(start).normalize();
    const at=(origin:T.Vector3,distance:number)=>origin.clone().addScaledVector(axis,distance);
    const r=fastener.diameter/2, component=fastener.component, id=fastener.id;
    cylinder(component,id,at(start,-1.3*r),at(end,fastener.kind==='bolt'?.9*r:0),r,18);
    cylinder(component,id,start,at(start,-.25*r),1.9*r,20);
    cylinder(component,id,at(start,-.25*r),at(start,-1.3*r),1.62*r,6);
    if (fastener.kind==='bolt') {
      cylinder(component,id,end,at(end,.25*r),1.9*r,20);
      cylinder(component,id,at(end,.25*r),at(end,1.35*r),1.62*r,6);
    }
  }
  for (const w of model.welds) {
    cylinder(w.component,w.id,toThree(w.from),toThree(w.to),w.type==='filete'?w.size*.38:Math.max(2,w.size*.13),8);
  }
  return root;
}
