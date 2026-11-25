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
      // achado por uma busca curta: o U da bagunça não mexe na cruz, então 3 jogadas bastam
      exemplo: { preparo: "R U F' L", solucao: "L' F R'" },
    },
    {
      id: 'cantos-brancos',
      titulo: 'Cantos brancos',
      objetivo: 'Completar a camada branca de baixo encaixando os quatro cantos brancos.',
      dica:
        'Trabalhe um canto por vez, sempre no espaço da frente à direita da camada de baixo. Para outro espaço, gire o cubo inteiro em torno do eixo vertical (o branco continua embaixo) até esse espaço ficar na frente à direita. Procure em cima um canto com branco e gire só a camada de cima até ele ficar logo acima do espaço onde deve entrar, com as cores laterais combinando com os centros. Repita o algoritmo até o canto encaixar com o branco para baixo (leva de 1 a 5 repetições). Se um canto branco já estiver embaixo, no espaço errado ou virado, aplique o algoritmo uma vez nesse espaço para soltá-lo: ele sobe para a camada de cima, e você segue como acima. A camada de baixo parece bagunçada no meio, mas fecha no fim.',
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
        'Procure em cima uma aresta sem amarelo. Gire a camada de cima até a cor lateral dela ficar sobre o centro da mesma cor e gire o cubo inteiro (branco embaixo) até esse centro ficar na frente. Se a cor de cima da aresta for a do centro da direita, use o algoritmo da direita; se for a do centro da esquerda, o da esquerda. Se não houver aresta sem amarelo em cima mas alguma do meio estiver errada ou virada, aplique um dos algoritmos nesse espaço (por exemplo, com ele na frente à direita, o da direita) para soltá-la; ela sobe e você segue como acima.',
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
      objetivo: 'Formar uma cruz amarela em cima (só o amarelo das quatro arestas virado para cima).',
      dica:
        'Olhe só as arestas amarelas de cima: pode ser um ponto (nenhuma), um L, uma linha ou a cruz. Linha: deixe-a deitada (da esquerda para a direita) e aplique o algoritmo: a cruz se forma. L: gire a camada de cima até o amarelo ficar nas arestas de trás e da esquerda e aplique o algoritmo: vira uma linha deitada; aplique de novo para formar a cruz. Ponto: aplique o algoritmo uma vez para virar um L e siga como no L. Em nenhum caso passa de três aplicações.',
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
      objetivo: 'Colocar cada aresta amarela ao lado do centro da sua cor, nas quatro laterais.',
      dica:
        'Gire a camada de cima até o maior número possível de arestas combinar com o centro da lateral (se as quatro combinarem, está pronto). Se duas vizinhas combinarem, gire o cubo inteiro (sem mexer em camadas) até elas ficarem atrás e à direita e aplique o algoritmo: as quatro ficam certas. Se duas opostas combinarem (frente e trás, ou esquerda e direita), ou se só uma combinar, aplique o algoritmo uma vez e confira de novo. Não passa de duas aplicações; sempre termine conferindo se as quatro combinam.',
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
        'Procure um canto amarelo que já esteja no lugar certo: as três cores dele combinam com os três centros em volta, mesmo que o amarelo não esteja para cima. Gire o cubo inteiro (sem mexer em camadas) até esse canto ficar em cima, na frente à direita, e aplique o algoritmo. Se ainda faltar, procure de novo um canto certo e repita. Se nenhum canto estiver no lugar, aplique o algoritmo uma vez em qualquer posição e procure outra vez. Em poucas aplicações os quatro ficam no lugar.',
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
        'Deixe um canto sem amarelo para cima na frente à direita. Repita o algoritmo 2 ou 4 vezes até o amarelo ficar para cima; o cubo vai parecer bagunçado no meio, é normal. Gire só a camada de cima para trazer o próximo canto e repita, sem girar o cubo todo. No fim, gire a camada de cima para alinhar.',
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
      // o setup do algoritmo deixa a camada de baixo bagunçada (estado do meio do algoritmo, não o antes do passo):
      // aqui dois cantos virados, um resolvido com 2 repetições e o outro com 4, girando só a camada de cima entre eles
      exemplo: {
        preparo: "U D' R' D R D' R' D R D' R' D R D' R' D R U' D' R' D R D' R' D R",
        solucao: "R' D' R D R' D' R D U R' D' R D R' D' R D R' D' R D R' D' R D U'",
      },
    },
  ],
};
