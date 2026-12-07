import type {Check, evaluate} from './checks.ts';

export const verificationLabels = {
  excede: 'Há verificações excedidas',
  bloqueada: 'Verificação bloqueada',
  'fora-do-dominio': 'Fora do domínio de cálculo',
  'nao-executada': 'Verificação não executada',
  pendente: 'Verificação pendente',
  parcial: 'Verificação parcial',
  atende: 'As verificações executadas atendem',
};

type VerificationStatus = keyof typeof verificationLabels;
type CombinationSummary = {
  name: string;
  status: VerificationStatus;
  reason?: string;
  exceeded: Check[];
  pending: Check[];
};

export function summarizeVerification(result: ReturnType<typeof evaluate>, executed: boolean) {
  const geometryErrors = result.diagnostics.filter(item => item.level === 'error');
  const combinations = result.combinations.map((combo): CombinationSummary => {
    const name = combo.load.name || 'Combinação sem nome';
    const checks = executed ? combo.checks : [];
    const exceeded = checks.filter(check => check.status === 'excede');
    const pending = checks.filter(check => check.status === 'pendente');
    const row = {name, exceeded, pending};

    if (combo.issue) {
      const status = combo.inputIssues.length || !combo.load.factored ? 'bloqueada' : 'fora-do-dominio';
      return {...row, status, reason: combo.issue};
    }
    if (geometryErrors.length) return {...row, status: 'bloqueada', reason: 'Geometria incompatível.'};
    if (!executed) return {...row, status: 'nao-executada'};
    if (exceeded.length) return {...row, status: 'excede'};
    if (!checks.length) return {...row, status: 'pendente', reason: 'Nenhuma verificação implementada para esta combinação.'};
    if (!pending.length) return {...row, status: 'atende'};
    return {...row, status: checks.length === pending.length ? 'pendente' : 'parcial'};
  });

  const priority: VerificationStatus[] = [
    'excede', 'bloqueada', 'fora-do-dominio', 'nao-executada', 'pendente', 'parcial',
  ];
  const highestPriority = priority.find(status => combinations.some(combo => combo.status === status));
  const status: VerificationStatus = highestPriority ??
    (geometryErrors.length ? 'bloqueada' : combinations.length === 0 ? 'pendente' :
      result.fullApproval ? 'atende' : 'parcial');
  const canApply = combinations.length > 0 &&
    combinations.every(combo => combo.status === 'parcial' || combo.status === 'atende');

  let governing: {check: Check; name: string; ratio: number} | null = null;
  if (executed && !geometryErrors.length) {
    for (const [index, combo] of result.combinations.entries()) {
      for (const check of combo.checks) {
        const ratio = check.ratio;
        if (ratio !== null && Number.isFinite(ratio) && (!governing || ratio > governing.ratio)) {
          governing = {check, name: combinations[index].name, ratio};
        }
      }
    }
  }
  return {status, combinations, geometryErrors, governing, canApply};
}
