import type { MethodDef } from './types';

// Método de iniciante em camadas. Orientação: branco embaixo (D), amarelo em cima (U),
// face verde na frente (F). Algoritmos da sequência padrão de iniciante (ex.: ruwix.com).
// Os `setup` são a inversa da notação a partir do resolvido (estado do passo imediatamente antes).
export const FACIL: MethodDef = {
  id: 'facil',
  nivel: 'facil',
  disponivel: true,
  passos: [
    {
      id: 'cruz-branca',
      verificador: 'firstCrossSolved',
      algoritmos: [],
      // mostra a margarida da dica: duas arestas brancas já em cima com o branco para cima;
      // a solução é o passo 2 (girar U até a cor lateral ficar sobre o centro igual) e o passo 3 (meia-volta)
      exemplo: { preparo: 'F2 R2 U', solucao: "U' R2 F2" },
    },
    {
      id: 'cantos-brancos',
      verificador: 'firstLayerSolved',
      algoritmos: [
        {
          id: 'canto-branco',
          notacao: "R U R' U'",
          setup: "U R U' R' U R U' R' U R U' R'",
          repeticoes: 3,
          alvo: 'firstLayerSolved',
          preserva: ['firstCrossSolved'],
        },
      ],
    },
    {
      id: 'segunda-camada',
      verificador: 'secondLayerSolved',
      algoritmos: [
        {
          id: 'aresta-direita',
          notacao: "U R U' R' U' F' U F",
          setup: "F' U' F U R U R' U'",
          alvo: 'secondLayerSolved',
          preserva: ['firstLayerSolved'],
        },
        {
          id: 'aresta-esquerda',
          notacao: "U' L' U L U F U' F'",
          setup: "F U F' U' L' U' L U",
          alvo: 'secondLayerSolved',
          preserva: ['firstLayerSolved'],
        },
      ],
    },
    {
      id: 'cruz-amarela',
      verificador: 'lastCrossFormed',
      algoritmos: [
        {
          id: 'alg-cruz-amarela',
          notacao: "F R U R' U' F'",
          setup: "F U R U' R' F'",
          alvo: 'lastCrossFormed',
          preserva: ['secondLayerSolved'],
        },
      ],
    },
    {
      id: 'alinhar-cruz',
      verificador: 'lastCrossAligned',
      algoritmos: [
        {
          id: 'alinhar-arestas',
          notacao: "R U R' U R U2 R' U",
          setup: "U' R U2 R' U' R U' R'",
          alvo: 'lastCrossAligned',
          preserva: ['lastCrossFormed', 'secondLayerSolved'],
        },
      ],
    },
    {
      id: 'posicionar-cantos',
      verificador: 'lastCornersPositioned',
      algoritmos: [
        {
          id: 'alg-posicionar-cantos',
          notacao: "U R U' L' U R' U' L",
          setup: "L' U R U' L U R' U'",
          alvo: 'lastCornersPositioned',
          preserva: ['lastCrossAligned', 'secondLayerSolved'],
        },
      ],
    },
    {
      id: 'orientar-cantos',
      verificador: 'solvedState',
      algoritmos: [
        {
          id: 'orientar-canto',
          notacao: "R' D' R D",
          setup: "D' R' D R D' R' D R",
          repeticoes: 2,
          alvo: 'solvedState',
          preserva: ['lastCornersPositioned', 'lastCrossAligned', 'secondLayerSolved'],
        },
      ],
      // o setup do algoritmo deixa a camada de baixo bagunçada (estado do meio do algoritmo, não o antes do passo):
      // aqui dois cantos virados, um resolvido com 2 repetições e o outro com 4, girando só a camada de cima entre eles
      exemplo: {
        preparo: "U D' R' D R D' R' D R D' R' D R D' R' D R U' D' R' D R D' R' D R",
        solucao: "R' D' R D R' D' R D U R' D' R D R' D' R D R' D' R D R' D' R D U'",
      },
    },
  ],
};
