import { parseAlgorithm, type Move } from '../cube/notation';
import { demoSteps } from '../practice/demo';
import type { StepDef } from './types';

/**
 * Dados do "Ver exemplo" de um passo: `preparo` (do cubo resolvido ao estado antes do passo) e
 * `solucao` (jogadas que cumprem o passo). Usa `step.exemplo` se houver; senão o primeiro algoritmo.
 * Devolve listas novas a cada chamada.
 */
export function exemploDoPasso(step: StepDef): { preparo: Move[]; solucao: Move[] } {
  if (step.exemplo) return { preparo: parseAlgorithm(step.exemplo.preparo), solucao: parseAlgorithm(step.exemplo.solucao) };
  const alg = step.algoritmos[0];
  if (!alg) throw new Error(`Passo sem exemplo nem algoritmo: ${step.id}`);
  return { preparo: parseAlgorithm(alg.setup), solucao: demoSteps(alg) };
}
