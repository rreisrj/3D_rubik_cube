import { parseAlgorithm, type Move } from '../cube/notation';
import type { AlgorithmDef } from '../methods/types';

/** Sequência completa do algoritmo, com as repetições, para o player animar. */
export function demoSteps(alg: AlgorithmDef): Move[] {
  const once = parseAlgorithm(alg.notacao);
  const out: Move[] = [];
  for (let i = 0; i < (alg.repeticoes ?? 1); i++) out.push(...once.map((m) => ({ ...m })));
  return out;
}

/**
 * Onde o movimento `index` da sequência expandida (`demoSteps`) cai na notação mostrada:
 * repetição (1-based), total de repetições e índice do token na notação. Fora da sequência: null.
 */
export function notationCursor(alg: AlgorithmDef, index: number): { rep: number; reps: number; token: number } | null {
  const len = parseAlgorithm(alg.notacao).length;
  const reps = alg.repeticoes ?? 1;
  if (!Number.isInteger(index) || index < 0 || index >= len * reps) return null;
  return { rep: Math.floor(index / len) + 1, reps, token: index % len };
}
