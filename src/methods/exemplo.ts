import { parseAlgorithm, type Move } from '../cube/notation';
import { demoSteps } from '../practice/demo';
import type { StepDef } from './types';

/**
 * O que fica por fazer DEPOIS de cada passo, aplicado ao cubo resolvido antes do preparo. Sem isto o
 * exemplo terminava com o cubo inteiro resolvido, e não dava para ver o que é da fase. Cada sequência
 * mantém o passo da chave (e os anteriores) e desfaz o seguinte (fixado em tests/exemplo.test.ts).
 * O último passo não tem o que bagunçar.
 */
const BAGUNCA: Record<string, string> = {
  'cruz-branca': "R U R' U' L' U' L U F' U' F U U R U' R' U' F' U F",
  'cantos-brancos': "U R U' R' U' F' U F U' L' U L U F U' F' F R U R' U' F'",
  'segunda-camada': "F R U R' U' F' R U R' U R U2 R'",
  'cruz-amarela': "R U R' U R U2 R' U",
  'alinhar-cruz': "U R U' L' U R' U' L",
  // gira dois cantos de cima, sem tirá-los do lugar
  'posicionar-cantos':
    "R' D' R D R' D' R D U R' D' R D R' D' R D R' D' R D R' D' R D U'",
};

/**
 * Dados do "Ver exemplo" de um passo: `preparo` (do cubo resolvido ao estado antes do passo, com as
 * fases seguintes bagunçadas) e
 * `solucao` (jogadas que cumprem o passo). Usa `step.exemplo` se houver; senão o primeiro algoritmo.
 * Devolve listas novas a cada chamada.
 */
export function exemploDoPasso(step: StepDef): { preparo: Move[]; solucao: Move[] } {
  const bagunca = parseAlgorithm(BAGUNCA[step.id] ?? '');
  if (step.exemplo) {
    return {
      preparo: [...bagunca, ...parseAlgorithm(step.exemplo.preparo)],
      solucao: parseAlgorithm(step.exemplo.solucao),
    };
  }
  const alg = step.algoritmos[0];
  if (!alg) throw new Error(`Passo sem exemplo nem algoritmo: ${step.id}`);
  return { preparo: [...bagunca, ...parseAlgorithm(alg.setup)], solucao: demoSteps(alg) };
}
