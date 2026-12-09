import * as T from 'three';
import {SceneViewer} from './SceneViewer.tsx';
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
const parts=components.map(id=>({id,label:id,color:colors[id]}));

export function Viewer({project,beam,column,selected,onSelect,valid}:{
  project:Project;beam:Profile;column:Profile;selected:Part;onSelect:(p:Part)=>void;valid:boolean;
}) {
  return <SceneViewer source={project} build={()=>build(project,beam,column)} parts={parts} selected={selected}
    onSelect={onSelect} valid={valid} cutHeight={project.offsetZ+project.height/4}
    frameKey={`${project.offsetZ}-${beam.d_mm}-${column.d_mm}`}/>;
}
