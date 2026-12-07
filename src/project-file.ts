import {parseProject} from './model.ts';
import type {Project} from './model.ts';

const maxBytes = 250_000;

function checkSize(file: Blob) {
  if (file.size > maxBytes) throw new Error('O projeto excede 250 kB.');
}

export function createProjectFile(project: Project): Blob {
  parseProject(project);
  const file = new Blob([JSON.stringify(project,null,2)+'\n'],{type:'application/json'});
  checkSize(file);
  return file;
}

export async function readProjectFile(file: Blob): Promise<Project> {
  checkSize(file);
  const contents = await file.text();
  let data: unknown;
  try {
    data = JSON.parse(contents);
  } catch {
    throw new Error('O arquivo de projeto contém JSON inválido.');
  }
  return parseProject(data);
}
