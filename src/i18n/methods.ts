/** Textos do método (passos, algoritmos, métodos, níveis) lidos dos dicionários pelo id dos dados. */
import { t, type MessageKey } from './index';
import type { AlgorithmDef, Level, MethodDef, StepDef } from '../methods/types';

export function tStep(step: StepDef, field: 'titulo' | 'objetivo' | 'dica'): string {
  return t(`step.${step.id}.${field}` as MessageKey);
}

export function tAlg(alg: AlgorithmDef): string {
  return t(`alg.${alg.id}.nome` as MessageKey);
}

export function tMethod(m: MethodDef): string {
  return t(`method.${m.id}.nome` as MessageKey);
}

export function tLevel(l: Level): string {
  return t(`level.${l}` as MessageKey);
}
