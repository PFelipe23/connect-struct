import domain from '../solver/lchs-domain.json' with {type:'json'};

type Field = keyof typeof domain.fields;
type LchsMefInput = Record<Field,number>;
const fields = Object.keys(domain.fields) as Field[];
const decimal = (value:number)=>String(value).replace('.',',');

export function lchsMefInputIssue(input: unknown): string|null {
  if (typeof input!=='object' || input===null || Array.isArray(input) ||
    Object.keys(input).length!==fields.length || fields.some(field=>!Object.hasOwn(input,field))) {
    return domain.messages.shape;
  }
  const values = input as Record<Field,unknown>;
  for (const field of fields) {
    const rule = domain.fields[field];
    const value = values[field];
    if (typeof value!=='number' || !Number.isFinite(value)) {
      return `${rule.label}: informe um número finito para o MEF.`;
    }
    if (value<rule.min || value>rule.max) {
      const unit = rule.unit ? ` ${rule.unit}` : '';
      return `${rule.label}: o MEF aceita valores entre ${decimal(rule.min)} e ${decimal(rule.max)}${unit}.`;
    }
    if ('integer' in rule && rule.integer && !Number.isInteger(value)) {
      return `${rule.label}: o MEF exige um número inteiro.`;
    }
  }
  const {gage,width,count,pitch,height}=values as LchsMefInput;
  if (gage>=width) return domain.messages.gage;
  if ((count-1)*pitch>=height) return domain.messages.rows;
  return null;
}
