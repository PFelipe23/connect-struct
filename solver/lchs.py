"""Chapa LCHS, tensão plana elástica. N, mm, MPa. Executáveis no PATH."""
import json
import math
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile


def command(program, args, folder):
    run = subprocess.run([program, *args], cwd=folder, capture_output=True, text=True, timeout=25,
                         env={**os.environ, 'OMP_NUM_THREADS': '1'})
    if run.returncode or (program == 'ccx' and ('Job finished' not in run.stdout or '*ERROR' in run.stdout)):
        raise RuntimeError(f"{program}: operação falhou. {(run.stdout + run.stderr)[-1800:]}")
    return run.stdout + run.stderr


def read_mesh(path):
    lines = path.read_text().splitlines()
    node_start = lines.index('$Nodes') + 1
    element_start = lines.index('$Elements') + 1
    nodes = {}
    for line in lines[node_start+1:node_start+1+int(lines[node_start])]:
        node, x, z, _ = line.split()
        nodes[int(node)] = (float(x), float(z))
    elements = {}
    for line in lines[element_start+1:element_start+1+int(lines[element_start])]:
        element, kind, tags, *values = map(int, line.split())
        if kind == 2:
            elements[element] = values[tags:]
    if not elements or any(len(n) != 3 for n in elements.values()):
        raise RuntimeError('A malha não contém triângulos lineares.')
    return nodes, elements


def closest(nodes, x, z):
    node = min(nodes, key=lambda n: math.dist(nodes[n], (x,z)))
    if math.dist(nodes[node], (x,z)) > 1e-5:
        raise RuntimeError('Nó de aplicação não transferido pela malha.')
    return node


def write_input(path, nodes, elements, supports, loaded, probes, force, thickness):
    lines = ['*NODE', *(f'{n},{x},{z},0' for n,(x,z) in nodes.items()),
             '*ELEMENT, TYPE=CPS3, ELSET=PLATE', *(','.join(map(str,[e,*ids])) for e,ids in elements.items()),
             '*NSET,NSET=FIX', *map(str,supports), '*NSET,NSET=LOADED', *map(str,loaded),
             '*NSET,NSET=PROBE', *map(str,probes), '*MATERIAL,NAME=A36', '*ELASTIC', '200000,0.3',
             '*SOLID SECTION,ELSET=PLATE,MATERIAL=A36', str(thickness),
             '*BOUNDARY', 'FIX,1,2', '*STEP', '*STATIC', '*CLOAD',
             *(f'{n},2,{force/len(loaded):.12g}' for n in loaded),
             '*NODE PRINT,NSET=FIX', 'RF', '*NODE PRINT,NSET=LOADED', 'U', '*NODE PRINT,NSET=PROBE', 'U',
             '*EL PRINT,ELSET=PLATE', 'S', '*END STEP']
    path.write_text('\n'.join(lines)+'\n')


def table(text, header):
    match = re.search(header+r'[^\n]*\n\s*\n((?:[^\n]+\n)+)', text, re.I)
    if match is None:
        raise RuntimeError(f'Saída do CalculiX incompleta: {header}.')
    return [[float(field) for field in row.split()] for row in match.group(1).splitlines() if row.strip()]


def mesh_quality(points):
    a,b,c = points
    twice_area = abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))
    return 2*math.sqrt(3)*twice_area/sum(math.dist(p,q)**2 for p,q in [(a,b),(b,c),(c,a)])


def solve_case(root, p, size):
    root.mkdir()
    height, width, gage = (p[key] for key in ('height','width','gage'))
    bolt_heights = [(i-(p['count']-1)/2)*p['pitch'] for i in range(p['count'])]
    # OCC conserva a face média retangular e o vínculo dos pontos de carga.
    geo = ['SetFactory("OpenCASCADE");',
           f'Rectangle(1) = {{0, {-height/2}, 0, {width}, {height}}};',
           f'Mesh.MeshSizeMin = {size/2}; Mesh.MeshSizeMax = {size};',
           'Mesh.MshFileVersion = 2.2; Mesh.Binary = 0;']
    for i,z in enumerate(bolt_heights,10):
        geo.extend([f'Point({i}) = {{{gage}, {z}, 0, {size/2}}};', f'Point{{{i}}} In Surface{{1}};'])
    (root/'plate.geo').write_text('\n'.join(geo)+'\n')
    gmsh_log = command('gmsh', ['plate.geo','-2','-format','msh2','-o','plate.msh','-v','3'], root)
    nodes,elements = read_mesh(root/'plate.msh')
    supports = [n for n,(x,_) in nodes.items() if abs(x)<1e-7]
    loaded = [closest(nodes,gage,z) for z in bolt_heights]
    probes = [n for n,(x,_) in nodes.items() if abs(x-width)<1e-7]
    if len(probes)<2 or len(supports)<2 or len(loaded)!=len(set(loaded)) or set(supports)&set(loaded):
        raise RuntimeError('Condições de contorno inválidas na transferência da malha.')
    force = p['vz']*1000
    write_input(root/'plate.inp',nodes,elements,supports,loaded,probes,force,p['thickness'])
    solver_log = command('ccx',['-i','plate'],root)
    results = (root/'plate.dat').read_text()
    reactions = table(results, r'\bforces\s*\(fx,fy,fz\)')
    displacements = table(results, r'\bdisplacements\s*\(vx,vy,vz\)\s+for set LOADED')
    probe_values = table(results, r'\bdisplacements\s*\(vx,vy,vz\)\s+for set PROBE')
    stresses = table(results, r'\bstresses\s*\(elem')
    if {int(row[0]) for row in reactions} != set(supports) or {int(row[0]) for row in displacements} != set(loaded):
        raise RuntimeError('Nós de saída não correspondem aos conjuntos de apoio e carga.')
    if not stresses or any(int(row[0]) not in elements for row in stresses):
        raise RuntimeError('Tensões não referenciam a malha gerada.')
    rx = sum(row[1] for row in reactions)
    rz = sum(row[2] for row in reactions)
    moment = sum(z*row[1]-x*row[2] for row in reactions for x,z in [nodes[int(row[0])]])
    moment_error = abs(moment-gage*force)/abs(gage*force)
    force_error = math.hypot(rx, rz+force)/abs(force)
    max_vm, critical = -1, None
    for row in stresses:
        eid, ip, sx, sz, sy, txz, txy, tzy = row
        vm = math.sqrt(((sx-sz)**2+(sz-sy)**2+(sy-sx)**2)/2+3*(txz**2+txy**2+tzy**2))
        if vm>max_vm:
            max_vm,critical = vm,int(eid)
    vertices = [nodes[i] for i in elements[critical]]
    centroid = [sum(v[j] for v in vertices)/3 for j in range(2)]
    mean_displacement = sum(row[2] for row in displacements)/len(displacements)
    samples = sorted((nodes[int(row[0])][1], row[2]) for row in probe_values)
    left = max((s for s in samples if s[0]<=0), key=lambda s:s[0])
    right = min((s for s in samples if s[0]>=0), key=lambda s:s[0])
    probe = left[1] if left[0]==right[0] else left[1]+(right[1]-left[1])*(-left[0])/(right[0]-left[0])
    return dict(size=size, probe=probe, nodes=len(nodes), elements=len(elements), supports=len(supports), loaded=len(loaded),
                quality=min(mesh_quality([nodes[i] for i in e]) for e in elements.values()), rx=rx, rz=rz,
                moment=moment, forceError=force_error, momentError=moment_error,
                meanDisplacement=mean_displacement, peakStress=max_vm, peakElement=critical, centroid=centroid,
                log=(gmsh_log + '\n' + solver_log)[-4500:],
                mesh=[[nodes[i] for i in e] for e in elements.values()])


def validate_input(p):
    domain = json.loads(Path(__file__).with_name('lchs-domain.json').read_text(encoding='utf-8'))
    fields = domain['fields']
    messages = domain['messages']
    if not isinstance(p,dict) or set(p) != set(fields):
        raise ValueError(messages['shape'])
    for key,rule in fields.items():
        value = p[key]
        label = rule['label']
        if type(value) not in (int,float) or (isinstance(value,float) and not math.isfinite(value)):
            raise ValueError(f'{label}: informe um número finito para o MEF.')
        if not rule['min'] <= value <= rule['max']:
            low = str(rule['min']).replace('.',',')
            high = str(rule['max']).replace('.',',')
            unit = f" {rule['unit']}" if rule['unit'] else ''
            raise ValueError(f'{label}: o MEF aceita valores entre {low} e {high}{unit}.')
        if rule.get('integer') and value != int(value):
            raise ValueError(f'{label}: o MEF exige um número inteiro.')
    if p['gage']>=p['width']:
        raise ValueError(messages['gage'])
    if (p['count']-1)*p['pitch']>=p['height']:
        raise ValueError(messages['rows'])
    return {**p,'count':int(p['count'])}


def run(p):
    p = validate_input(p)
    for program in ('gmsh','ccx'):
        if not shutil.which(program):
            raise RuntimeError(f'{program} não encontrado no PATH. Consulte o README.')
    with tempfile.TemporaryDirectory(prefix='connect-lchs-') as temp:
        root = Path(temp)
        sizes = [24,12,6]
        cases = [solve_case(root/f'mesh-{size}',p,size) for size in sizes]
        coarse, refined = cases[-2:]
        change = abs(refined['probe']-coarse['probe'])/abs(refined['probe'])
        equilibrated = all(c['forceError']<1e-4 and c['momentError']<1e-4 for c in cases)
        version = subprocess.run(['ccx','-v'],capture_output=True,text=True,cwd=root,timeout=10)
        gmsh = command('gmsh',['--version'],root).strip()
        return dict(model='Chapa A36 em tensão plana (CPS3), E=200000 MPa, ν=0,3. Borda x=0 fixa; Vz repartido nos centros da furação idealizados como nós, sem furos, contato, parafusos, soldas ou perfis no MEF.',
                    gmsh=gmsh, ccx=(version.stdout+version.stderr).strip(), cases=cases,
                    relativeDisplacementChange=change, equilibrated=equilibrated,
                    qualified=equilibrated and change<=0.05)


if __name__ == '__main__':
    try:
        print(json.dumps(run(json.load(sys.stdin)),allow_nan=False))
    except (ValueError, RuntimeError, OSError, subprocess.SubprocessError) as error:
        print(json.dumps({'error':str(error)}))
        sys.exit(1)
