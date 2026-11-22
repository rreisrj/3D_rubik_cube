import { parseAlgorithm, type Move } from '../cube/notation';
import type { AlgorithmDef } from '../methods/types';

/** Sequência completa do algoritmo, com as repetições, para o player animar. */
export function demoSteps(alg: AlgorithmDef): Move[] {
  const once = parseAlgorithm(alg.notacao);
  const out: Move[] = [];
  for (let i = 0; i < (alg.repeticoes ?? 1); i++) out.push(...once.map((m) => ({ ...m })));
  return out;
}
