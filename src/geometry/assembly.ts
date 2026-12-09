import type {Profile} from '../model.ts';

export type Point = [number, number, number];
export type Pair = [number, number];
export type Axis = 0 | 1 | 2;
export type Component = 'viga' | 'pilar' | 'chapa' | 'cantoneiras' | 'perfisT' | 'parafusos' | 'soldas' | 'chumbadores' | 'concreto' | 'graute';
export type Hole = {id: string; at: Point; diameter: number};
export type Solid = {
  kind: 'solid'; id: string; component: Component; axis: Axis; center: Point;
  outline: Pair[]; depth: number; holes: Hole[];
};
export type Connector = {
  kind: 'bolt' | 'anchor'; id: string; component: 'parafusos' | 'chumbadores';
  from: Point; to: Point; diameter: number;
};
export type Weld = {
  kind: 'weld'; id: string; component: 'soldas'; from: Point; to: Point;
  size: number; type: 'filete' | 'penetração total';
};
export type AssemblyGeometry = {solids: Solid[]; connectors: Connector[]; welds: Weld[]};

export const planeAxes: Record<Axis, [Axis, Axis]> = {0: [1, 2], 1: [2, 0], 2: [0, 1]};

export function placeOnAxis(at: Point, axis: Axis, location: number): Point {
  const point: Point = [...at];
  point[axis] = location;
  return point;
}

export class AssemblyBuilder {
  readonly geometry: AssemblyGeometry = {solids: [], connectors: [], welds: []};
  readonly errors: string[] = [];

  require(value: boolean, message: string) {
    if (!value) this.errors.push(message);
  }

  rect(component: Component, id: string, axis: Axis, center: Point, a: number, b: number, depth: number, holes: Hole[] = []) {
    this.require(a > 0 && b > 0 && depth > 0, `${id} deve ter dimensões positivas.`);
    const [i,j] = planeAxes[axis];
    for (const hole of holes) {
      const r = hole.diameter / 2;
      this.require(Math.abs(hole.at[i]-center[i])+r < a/2 && Math.abs(hole.at[j]-center[j])+r < b/2,
        `O furo ${hole.id} ultrapassa o contorno de ${id}.`);
    }
    for (let iHole = 0; iHole < holes.length; iHole++) {
      const first = holes[iHole];
      for (const second of holes.slice(iHole+1)) {
        const distance = Math.hypot(first.at[i]-second.at[i],first.at[j]-second.at[j]);
        this.require(distance > (first.diameter+second.diameter)/2,
          `Os furos ${first.id} e ${second.id} se sobrepõem em ${id}.`);
      }
    }
    this.geometry.solids.push({kind:'solid',component,id,axis,center,depth,holes,
      outline:[[-a/2,-b/2],[a/2,-b/2],[a/2,b/2],[-a/2,b/2]]});
  }

  box(component: Component, id: string, center: Point, size: Point, axis: Axis = 2, holes: Hole[] = []) {
    const [u,v] = planeAxes[axis];
    this.rect(component,id,axis,center,size[u],size[v],size[axis],holes);
  }

  fasteners(holes: Hole[], axis: Axis, start: number, end: number, diameter: number, anchor = false) {
    this.require(start !== end, 'O comprimento de montagem dos fixadores deve ser positivo.');
    for (const {id,at,diameter:holeDiameter} of holes) {
      this.require(diameter <= holeDiameter, `O corpo de ${id} não cabe no furo.`);
      this.geometry.connectors.push({id,kind:anchor?'anchor':'bolt',component:anchor?'chumbadores':'parafusos',
        from:placeOnAxis(at,axis,start),to:placeOnAxis(at,axis,end),diameter});
    }
  }

  weld(id: string, from: Point, to: Point, size: number, type: Weld['type'] = 'filete') {
    this.require(size>0 && from.some((v,i) => v!==to[i]), `A solda ${id} deve ter extensão e tamanho positivos.`);
    this.geometry.welds.push({kind:'weld',id,component:'soldas',from,to,size,type});
  }

  beam(p: Profile, start: number, length: number, holes: {web?: Hole[]; top?: Hole[]; bottom?: Hole[]} = {}, webGap = 0) {
    const x = start+length/2, flange = (p.d_mm-p.tf_mm)/2;
    this.box('viga','viga-mesa-superior',[x,0,flange],[length,p.bf_mm,p.tf_mm],2,holes.top);
    this.box('viga','viga-mesa-inferior',[x,0,-flange],[length,p.bf_mm,p.tf_mm],2,holes.bottom);
    this.box('viga','viga-alma',[x+webGap/2,0,0],[length-webGap,p.tw_mm,p.d_mm-2*p.tf_mm],1,holes.web);
  }

  column(p: Profile, id: string, x: number, bottom: number, length: number, holes: {face?: Hole[]; web?: Hole[]} = {}, component: Component = 'pilar') {
    const z = bottom+length/2, flange = (p.d_mm-p.tf_mm)/2;
    this.box(component,`${id}-mesa-frontal`,[x+flange,0,z],[p.tf_mm,p.bf_mm,length],0,holes.face);
    this.box(component,`${id}-mesa-traseira`,[x-flange,0,z],[p.tf_mm,p.bf_mm,length]);
    this.box(component,`${id}-alma`,[x,0,z],[p.d_mm-2*p.tf_mm,p.tw_mm,length],1,holes.web);
  }
}
