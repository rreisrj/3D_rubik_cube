import type { MethodDef } from './types';

// Método de iniciante em camadas. Orientação: branco embaixo (D), amarelo em cima (U),
// face verde na frente (F). Algoritmos da sequência padrão de iniciante (ex.: ruwix.com).
// Os `setup` são a inversa da notação a partir do resolvido (estado do passo imediatamente antes).
export const FACIL: MethodDef = {
  id: 'facil',
  nome: 'Fácil',
  nivel: 'facil',
  disponivel: true,
  passos: [
    {
      id: 'cruz-branca',
      titulo: 'Cruz branca',
      objetivo: 'Formar uma cruz branca embaixo, com cada aresta combinando com o centro da sua lateral.',
      dica:
        'Segure o cubo com o branco embaixo e o verde na frente. Leve cada aresta branca para baixo e gire a camada de baixo até a cor lateral da aresta ficar sob o centro igual. Não há algoritmo: resolva com intuição.',
      verificador: 'firstCrossSolved',
      algoritmos: [],
    },
    {
      id: 'cantos-brancos',
      titulo: 'Cantos brancos',
      objetivo: 'Completar a camada branca de baixo encaixando os quatro cantos brancos.',
      dica:
        'Gire a camada de cima até o canto branco ficar em cima do espaço onde ele deve entrar, na frente à direita. Repita o algoritmo até o canto encaixar com o branco para baixo. A camada de baixo parece bagunçada no meio, mas fecha no fim.',
      verificador: 'firstLayerSolved',
      algoritmos: [
        {
          id: 'canto-branco',
          nome: 'Encaixar canto branco',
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
      titulo: 'Camada do meio',
      objetivo: 'Encaixar as quatro arestas da camada do meio, sem amarelo, entre os centros certos.',
      dica:
        'Procure em cima uma aresta sem amarelo. Gire a camada de cima até a cor da frente dela combinar com o centro da frente. Se ela precisa ir para a direita, use o algoritmo da direita; se for para a esquerda, o da esquerda.',
      verificador: 'secondLayerSolved',
      algoritmos: [
        {
          id: 'aresta-direita',
          nome: 'Aresta para a direita',
          notacao: "U R U' R' U' F' U F",
          setup: "F' U' F U R U R' U'",
          alvo: 'secondLayerSolved',
          preserva: ['firstLayerSolved'],
        },
        {
          id: 'aresta-esquerda',
          nome: 'Aresta para a esquerda',
          notacao: "U' L' U L U F U' F'",
          setup: "F U F' U' L' U' L U",
          alvo: 'secondLayerSolved',
          preserva: ['firstLayerSolved'],
        },
      ],
    },
    {
      id: 'cruz-amarela',
      titulo: 'Cruz amarela',
      objetivo: 'Formar uma cruz amarela em cima (só o amarelo das arestas virado para cima).',
      dica:
        'Olhe o amarelo em cima: pode ser um ponto, um L ou uma linha. Com a linha, deixe-a deitada (esquerda a direita); com o L, deixe-o nas posições de trás e esquerda. Aplique o algoritmo; com o ponto, pode ser preciso aplicá-lo mais de uma vez.',
      verificador: 'lastCrossFormed',
      algoritmos: [
        {
          id: 'alg-cruz-amarela',
          nome: 'Formar a cruz amarela',
          notacao: "F R U R' U' F'",
          setup: "F U R U' R' F'",
          alvo: 'lastCrossFormed',
          preserva: ['secondLayerSolved'],
        },
      ],
    },
    {
      id: 'alinhar-cruz',
      titulo: 'Alinhar a cruz',
      objetivo: 'Girar a cruz amarela para que cada aresta combine com o centro da sua lateral.',
      dica:
        'Gire a camada de cima até pelo menos duas arestas combinarem com os centros. Com duas vizinhas certas, deixe-as atrás e à esquerda; com duas opostas, deixe uma na frente. Aplique o algoritmo e repita se faltar.',
      verificador: 'lastCrossAligned',
      algoritmos: [
        {
          id: 'alinhar-arestas',
          nome: 'Alinhar as arestas amarelas',
          notacao: "R U R' U R U2 R' U",
          setup: "U' R U2 R' U' R U' R'",
          alvo: 'lastCrossAligned',
          preserva: ['lastCrossFormed', 'secondLayerSolved'],
        },
      ],
    },
    {
      id: 'posicionar-cantos',
      titulo: 'Posicionar os cantos',
      objetivo: 'Colocar os quatro cantos amarelos nos lugares certos, mesmo que girados.',
      dica:
        'Procure um canto amarelo que já esteja no lugar certo (suas três cores combinam com os três centros vizinhos) e leve-o para cima, na frente à direita. Aplique o algoritmo até todos ficarem no lugar. Se nenhum estiver, aplique uma vez e olhe de novo.',
      verificador: 'lastCornersPositioned',
      algoritmos: [
        {
          id: 'alg-posicionar-cantos',
          nome: 'Posicionar os cantos amarelos',
          notacao: "U R U' L' U R' U' L",
          setup: "L' U R U' L U R' U'",
          alvo: 'lastCornersPositioned',
          preserva: ['lastCrossAligned', 'secondLayerSolved'],
        },
      ],
    },
    {
      id: 'orientar-cantos',
      titulo: 'Orientar os cantos',
      objetivo: 'Virar os cantos amarelos até o amarelo ficar para cima em todos, e o cubo estar resolvido.',
      dica:
        'Deixe um canto sem amarelo para cima na frente à direita. Repita o algoritmo 2 ou 4 vezes até o amarelo ficar para cima; o cubo vai parecer bagunçado no meio, é normal. Gire só a camada de cima para trazer o próximo canto e repita, sem girar o cubo todo.',
      verificador: 'solvedState',
      algoritmos: [
        {
          id: 'orientar-canto',
          nome: 'Orientar um canto',
          notacao: "R' D' R D",
          setup: "D' R' D R D' R' D R",
          repeticoes: 2,
          alvo: 'solvedState',
          preserva: ['lastCornersPositioned', 'lastCrossAligned', 'secondLayerSolved'],
        },
      ],
    },
  ],
};
