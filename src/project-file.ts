import {parseProject} from './model.ts';
import type {Project} from './model.ts';
import {parseFamilyProject} from './connection-library.ts';
import type {FamilyProject} from './connection-library.ts';

type StoredProject = Project | FamilyProject;
const maxBytes = 250_000;

function checkSize(file: Blob) {
  if (file.size > maxBytes) throw new Error('O projeto excede 250 kB.');
}

function parseStoredProject(raw: unknown): StoredProject {
  if (raw && typeof raw==='object' && 'version' in raw && raw.version===2) {
    return parseFamilyProject(raw);
  }
  return parseProject(raw);
}

export function createProjectFile(project: StoredProject): Blob {
  const data = parseStoredProject(project);
  const file = new Blob([JSON.stringify(data,null,2)+'\n'],{type:'application/json'});
  checkSize(file);
  return file;
}

export async function readProjectFile(file: Blob): Promise<StoredProject> {
  checkSize(file);
  const contents = await file.text();
  let data: unknown;
  try {
    data = JSON.parse(contents);
  } catch {
    throw new Error('O arquivo de projeto contém JSON inválido.');
  }
  return parseStoredProject(data);
}
