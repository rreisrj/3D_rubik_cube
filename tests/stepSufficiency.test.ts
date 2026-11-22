import { describe, it, expect } from 'vitest';
import {
  parseAlgorithm,
  invertAlgorithm,
  formatAlgorithm,
  type Face,
  type Move,
} from '../src/cube/notation';
import { createSolved, applyAlgorithm, type CubeState, type Vec3 } from '../src/cube/state';
import { PREDICATES, type PredicateId } from '../src/cube/predicates';
import { METHODS } from '../src/methods';

/*
 * Suficiência por passo do método Fácil (Task 10a).
 *
 * Em vez de "seguir o método de ponta a ponta" (que exigiria um solver completo só para teste),
 * provamos, passo a passo, que os algoritmos do passo + giros de U/D bastam: para embaralhamentos
 * RESTRITOS (que mantêm os passos anteriores e quebram o passo N) existe, por busca em largura
 * com profundidade <= 6, uma sequência que torna o `verificador` do passo N verdadeiro e deixa
 * todos os verificadores anteriores verdadeiros no estado final.
 *
 * Passo 1 (cruz branca) é intuitivo e não tem algoritmos: fica de fora (não há o que provar).
 *
 * Modelo da busca ("jogadas"):
 *  - giros de camada: U, U', U2 (e D, D', D2 só no passo 2, ver abaixo). U2/D2 contam como UMA jogada
 *    (é um giro de camada para o usuário), os demais símbolos de {U,U',D,D'} contam 1 cada.
 *  - cada algoritmo do passo, aplicado `repeticoes` vezes quando é uma técnica (passos 2 e 7:
 *    R U R' U' x1..x5 no passo 2; R' D' R D x2 ou x4 no passo 7, a regra física do passo).
 *  - GIRO DO CUBO INTEIRO (quadro): nos passos 3, 5 e 6 as dicas mandam girar o cubo todo
 *    (sem mexer camadas) para levar o caso à posição do algoritmo. Isso NÃO muda o estado, só os
 *    nomes das faces, e não é emulável por U/D. Por isso o algoritmo entra na busca nos 4 quadros
 *    (rotação em torno do eixo vertical). O passo 7 e o 4 não precisam (a dica manda só girar U).
 *  - D: nos passos 3 a 7, D desmancha a 1ª camada e nenhuma dica o usa, então não entra (e a camada D
 *    só poderia entrar mid-busca, onde nada se verifica). No passo 2 o D entra: é ele que traz outro
 *    espaço da camada D para a posição do algoritmo; só o estado FINAL precisa manter a cruz.
 *  - Só o estado final precisa satisfazer os verificadores anteriores (nas técnicas dos passos 2
 *    e 7 os estados intermediários quebram camadas, e isso é esperado).
 *
 * Para ter certeza de que a busca não é vazia, os controles negativos mostram que sem algoritmos
 * (só U/D) os mesmos embaralhamentos NÃO ficam resolvidos.
 */

// ---------------------------------------------------------------- dados do método

const facil = METHODS.find((m) => m.id === 'facil')!;
const stepOf = (n: number) => facil.passos[n - 1];
const earlierIds = (n: number): PredicateId[] => facil.passos.slice(0, n - 1).map((p) => p.verificador);
const allIds = (n: number): PredicateId[] => [...earlierIds(n), stepOf(n).verificador];
const holds = (ids: PredicateId[], s: CubeState) => ids.every((id) => PREDICATES[id](s));

const alg = (n: number, id: string) => stepOf(n).algoritmos.find((a) => a.id === id)!;

// ---------------------------------------------------------------- motor rápido (tabelas por peça)
// Cada jogada age em cada peça independentemente, só em função de (posição, rotação). Enumeramos os
// pares alcançáveis, construímos a tabela de um quarto de volta pela implementação REAL (applyMove)
// e compomos macros por lookup. Estado = 26 códigos (um por peça, na ordem de createSolved()).

const SOLVED = createSolved();
const FACES: Face[] = ['U', 'D', 'L', 'R', 'F', 'B'];
const codeKey = (pos: Vec3, rot: number[][]) => pos.join() + '|' + rot.flat().join();
const infos: { pos: Vec3; rot: number[][] }[] = [];
const codeIndex = new Map<string, number>();
const intern = (pos: Vec3, rot: number[][]): number => {
  const k = codeKey(pos, rot);
  let id = codeIndex.get(k);
  if (id === undefined) {
    id = infos.length;
    infos.push({ pos: [...pos] as Vec3, rot: rot.map((r) => [...r]) });
    codeIndex.set(k, id);
  }
  return id;
};
const quarterTable: Record<string, number[]> = Object.fromEntries(FACES.map((f) => [f, [] as number[]]));
{
  const queue: number[] = SOLVED.cubies.map((c) => intern(c.pos, c.rot));
  for (let i = 0; i < queue.length; i++) {
    const code = queue[i];
    for (const face of FACES) {
      const one: CubeState = {
        cubies: [{ home: [0, 0, 0], pos: infos[code].pos, rot: infos[code].rot }],
      };
      const moved = applyAlgorithm(one, [{ face, turns: 1 }]).cubies[0];
      const before = infos.length;
      const next = intern(moved.pos, moved.rot);
      if (infos.length > before) queue.push(next);
      quarterTable[face][code] = next;
    }
  }
}

type Code = Uint16Array;
const encode = (s: CubeState): Code => Uint16Array.from(s.cubies.map((c) => codeIndex.get(codeKey(c.pos, c.rot))!));
const decode = (a: Code): CubeState => ({
  cubies: SOLVED.cubies.map((c, i) => ({ home: c.home, pos: infos[a[i]].pos, rot: infos[a[i]].rot })),
});
const keyOf = (a: Code): string => String.fromCharCode(...a);

interface Macro {
  label: string;
  moves: Move[];
  table: Uint16Array;
  /** Camada para podar giros seguidos da mesma camada (U U' etc. já estão cobertos). */
  layer: 'U' | 'D' | null;
}
function macro(notation: string | Move[], labelOverride?: string): Macro {
  const moves = typeof notation === 'string' ? parseAlgorithm(notation) : notation;
  const table = new Uint16Array(infos.length);
  for (let code = 0; code < infos.length; code++) {
    let c = code;
    for (const m of moves) for (let t = 0; t < m.turns; t++) c = quarterTable[m.face][c];
    table[code] = c;
  }
  const only = moves.length === 1 && (moves[0].face === 'U' || moves[0].face === 'D') ? moves[0].face : null;
  return { label: labelOverride ?? formatAlgorithm(moves), moves, table, layer: only as 'U' | 'D' | null };
}
const applyMacro = (a: Code, m: Macro): Code => a.map((c) => m.table[c]) as Code;

// Giros de camada: U, U', U2 (e D). Um giro de camada = uma jogada, inclusive o meia-volta.
const layerTurns = (face: 'U' | 'D'): Macro[] => [`${face}`, `${face}'`, `${face}2`].map((t) => macro(t));

// Giro do cubo inteiro em torno do eixo vertical (y): só renomeia faces laterais.
const FRAMES: Record<string, Partial<Record<Face, Face>>> = {
  id: {},
  y: { F: 'R', R: 'B', B: 'L', L: 'F' },
  y2: { F: 'B', B: 'F', R: 'L', L: 'R' },
  yi: { F: 'L', L: 'B', B: 'R', R: 'F' },
};
const relabel = (moves: Move[], map: Partial<Record<Face, Face>>): Move[] =>
  moves.map((m) => ({ ...m, face: map[m.face] ?? m.face }));
const framed = (notation: string, frames = Object.keys(FRAMES)): Macro[] =>
  frames.map((f) => macro(relabel(parseAlgorithm(notation), FRAMES[f]), `${f}:${notation}`));

const repeat = (notation: string, k: number) => Array(k).fill(notation).join(' ');

// ---------------------------------------------------------------- busca (BFS com conjunto de visitados)

interface Found {
  path: Macro[];
  nodes: number;
}
function search(start: CubeState, macros: Macro[], goal: (s: CubeState) => boolean, maxDepth: number): Found | null {
  const s0 = encode(start);
  const states: Code[] = [s0];
  const parent: number[] = [-1];
  const via: number[] = [-1];
  const seen = new Set([keyOf(s0)]);
  const pathTo = (i: number): Macro[] => {
    const out: Macro[] = [];
    for (let n = i; parent[n] >= 0; n = parent[n]) out.unshift(macros[via[n]]);
    return out;
  };
  if (goal(start)) return { path: [], nodes: 1 };
  let frontier = [0];
  for (let d = 0; d < maxDepth; d++) {
    const next: number[] = [];
    for (const i of frontier) {
      const lastLayer = via[i] >= 0 ? macros[via[i]].layer : null;
      for (let m = 0; m < macros.length; m++) {
        if (lastLayer && macros[m].layer === lastLayer) continue; // U seguido de U: redundante
        const t = applyMacro(states[i], macros[m]);
        const k = keyOf(t);
        if (seen.has(k)) continue;
        seen.add(k);
        states.push(t);
        parent.push(i);
        via.push(m);
        const idx = states.length - 1;
        if (goal(decode(t))) return { path: pathTo(idx), nodes: states.length };
        next.push(idx);
      }
    }
    frontier = next;
  }
  return null;
}

// ---------------------------------------------------------------- gerador determinístico

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = <T>(rng: () => number, xs: T[]): T => xs[Math.min(xs.length - 1, Math.floor(rng() * xs.length))];
const U_TURNS = ['', 'U', 'U2', "U'"];
const D_TURNS = ['', 'D', 'D2', "D'"];
const inverseNotation = (n: string) => formatAlgorithm(invertAlgorithm(parseAlgorithm(n)));

const SAMPLES = 5;
const DEPTH = 6;
const onlyTurns = [...layerTurns('U'), ...layerTurns('D')];
interface Case {
  text: string;
  state: CubeState;
}

/**
 * Gera SAMPLES embaralhamentos de uma família: `family(rng)` devolve uma notação a partir do cubo
 * resolvido; aceita só se `accept` (passos anteriores valem e o passo N falha). Rejeição determinística
 * (rng com semente fixa); o teste afirma também as pré-condições de novo.
 */
function makeCases(n: number, family: (rng: () => number) => string): Case[] {
  const rng = mulberry32(1000 + n);
  const out: Case[] = [];
  const seen = new Set<string>();
  for (let attempt = 0; attempt < 20000 && out.length < SAMPLES; attempt++) {
    const text = family(rng);
    const state = applyAlgorithm(createSolved(), parseAlgorithm(text));
    if (!holds(earlierIds(n), state) || PREDICATES[stepOf(n).verificador](state)) continue;
    // não trivial: giros de U/D sozinhos (profundidade 6) não podem resolver o passo
    if (search(state, onlyTurns, (s) => holds(allIds(n), s), DEPTH)) continue;
    const k = keyOf(encode(state));
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ text, state });
  }
  return out;
}

// ---------------------------------------------------------------- famílias de embaralhamento por passo
//
// Passo 2 (cantos brancos): parte do cubo resolvido (cruz resolvida) e aplica 1 ou 2 blocos
//   [U^a D^j (R U R' U')^k D^-j], k em 1..5, a camada D girada para levar outro espaço da camada D à
//   posição do algoritmo. Um bloco isolado quebra a cruz; por rejeição ficam só os que a mantêm
//   (cruz resolvida) e deixam algum canto branco fora do lugar.
// Passo 3 (camada do meio): 2 ou 3 aplicações dos algoritmos do passo (ou das suas inversas), nos 4
//   quadros, entremeadas de giros de U. Cada algoritmo tem `preserva: firstLayerSolved` e U só mexe
//   na camada de cima, então a 1ª camada (e a cruz) fica intacta; algumas arestas ficam trocadas ou
//   viradas no meio.
// Passo 4 (cruz amarela): giros de U e (F R U R' U' F')^k, k em 1..5: preserva as duas camadas
//   (`preserva: secondLayerSolved`), quebrando só a orientação das arestas de cima.
// Passo 5 (alinhar a cruz): giros de U e 1 ou 2 aplicações de R U R' U R U2 R' U (ou inversa) nos 4
//   quadros: preserva a cruz amarela formada e as duas camadas, quebrando o alinhamento.
// Passo 6 (posicionar cantos): 1 ou 2 aplicações de U R U' L' U R' U' L (ou inversa) nos 4 quadros,
//   SEM giros de U soltos (U desalinharia a cruz): o algoritmo preserva a cruz alinhada, só embaralha
//   os cantos da camada de cima.
// Passo 7 (orientar cantos): reproduz a regra física. Para cada um dos 4 cantos, em ordem:
//   (R' D' R D)^e com e em {0, 2, 4}, depois U. Os 4 U fecham uma volta, então as posições voltam.
//   Aqui 2 ou 3 cantos têm e != 0 (cabe em 6 jogadas); o caso dos 4 torcidos tem teste próprio, com
//   profundidade 8. Se a soma das torções não for múltipla de 3 o estado final deixa camadas
//   quebradas e a rejeição de `makeCases` o descarta (exige 1ª/2ª camadas, cruz alinhada e cantos
//   posicionados válidos). Entre os cantos as camadas ficam quebradas, só o estado final conta.
//
// Todas as famílias descartam casos triviais: se só giros de U/D (profundidade 6) já resolvem o passo,
// o embaralhamento não serve (e a regra evita que algoritmo e inversa se cancelem).

const A2 = alg(2, 'canto-branco').notacao;
const A3R = alg(3, 'aresta-direita').notacao;
const A3L = alg(3, 'aresta-esquerda').notacao;
const A4 = alg(4, 'alg-cruz-amarela').notacao;
const A5 = alg(5, 'alinhar-arestas').notacao;
const A6 = alg(6, 'alg-posicionar-cantos').notacao;
const A7 = alg(7, 'orientar-canto').notacao;

const frameText = (notation: string, frame: string) => formatAlgorithm(relabel(parseAlgorithm(notation), FRAMES[frame]));
const randomFramed = (rng: () => number, algs: string[]) => {
  const a = pick(rng, algs);
  const text = frameText(a, pick(rng, Object.keys(FRAMES)));
  return rng() < 0.5 ? text : inverseNotation(text);
};

const FAMILIES: Record<number, (rng: () => number) => string> = {
  2: (rng) => {
    const blocks = 2 + Math.floor(rng() * 2);
    const parts: string[] = [];
    for (let b = 0; b < blocks; b++) {
      const j = pick(rng, D_TURNS);
      parts.push(pick(rng, U_TURNS), j, repeat(A2, 1 + Math.floor(rng() * 5)), j ? inverseNotation(j) : '');
    }
    return parts.filter(Boolean).join(' ');
  },
  3: (rng) => {
    const n = 3;
    const parts: string[] = [];
    for (let i = 0; i < n; i++) parts.push(pick(rng, U_TURNS), randomFramed(rng, [A3R, A3L]));
    return parts.filter(Boolean).join(' ');
  },
  4: (rng) => {
    const n = 2 + Math.floor(rng() * 2);
    const parts: string[] = [];
    for (let i = 0; i < n; i++) parts.push(pick(rng, U_TURNS), repeat(A4, 1 + Math.floor(rng() * 5)));
    return parts.filter(Boolean).join(' ');
  },
  5: (rng) => {
    const n = 2 + Math.floor(rng() * 2);
    const parts: string[] = [];
    for (let i = 0; i < n; i++) parts.push(pick(rng, U_TURNS), randomFramed(rng, [A5]));
    return parts.filter(Boolean).join(' ');
  },
  6: (rng) => {
    const n = 2 + Math.floor(rng() * 2);
    const parts: string[] = [];
    for (let i = 0; i < n; i++) parts.push(randomFramed(rng, [A6]));
    return parts.join(' ');
  },
  7: (rng) => {
    const parts: string[] = [];
    // exatamente 2 ou 3 cantos torcidos (cabem em 6 jogadas); os outros ficam com e = 0
    const twisted = new Set<number>();
    const howMany = 2 + Math.floor(rng() * 2);
    while (twisted.size < howMany) twisted.add(Math.floor(rng() * 4));
    for (let corner = 0; corner < 4; corner++) {
      const e = twisted.has(corner) ? pick(rng, [2, 4]) : 0;
      if (e) parts.push(repeat(A7, e));
      parts.push('U');
    }
    return parts.join(' ');
  },
};

// ---------------------------------------------------------------- jogadas permitidas por passo

const MACROS: Record<number, () => Macro[]> = {
  2: () => [
    ...layerTurns('U'),
    ...layerTurns('D'),
    ...[1, 2, 3, 4, 5].map((k) => macro(repeat(A2, k), `(${A2}) x${k}`)),
  ],
  3: () => [...layerTurns('U'), ...framed(A3R), ...framed(A3L)],
  4: () => [...layerTurns('U'), macro(A4)],
  5: () => [...layerTurns('U'), ...framed(A5)],
  6: () => [...layerTurns('U'), ...framed(A6)],
  7: () => [...layerTurns('U'), ...[2, 4].map((k) => macro(repeat(A7, k), `(${A7}) x${k}`))],
};

function expectSolvableBySearch(n: number, cases: Case[], macros: Macro[], depth = DEPTH, expected = SAMPLES) {
  const goal = (s: CubeState) => holds(allIds(n), s);
  expect(cases.length).toBe(expected);
  for (const c of cases) {
    // pré-condições do embaralhamento restrito: passos anteriores valem, o passo N falha
    expect(holds(earlierIds(n), c.state), `anteriores valem: ${c.text}`).toBe(true);
    expect(PREDICATES[stepOf(n).verificador](c.state), `passo ${n} falha: ${c.text}`).toBe(false);
    const found = search(c.state, macros, goal, depth);
    expect(found, `sem solução em ${depth} jogadas para: ${c.text}`).not.toBeNull();
    // conferência independente com o motor real: repete a solução e checa todos os verificadores
    const moves = found!.path.flatMap((m) => m.moves);
    const end = applyAlgorithm(c.state, moves);
    expect(holds(allIds(n), end), `estado final (${found!.path.map((m) => m.label).join(' | ')})`).toBe(true);
    expect(encode(end)).toEqual(encode(decode(encode(end))));
  }
}

// ---------------------------------------------------------------- testes

describe('motor da busca', () => {
  it('as tabelas por peça reproduzem applyAlgorithm', () => {
    const rng = mulberry32(7);
    const text = Array.from({ length: 40 }, () => pick(rng, FACES) + pick(rng, ['', '2', "'"])).join(' ');
    const m = macro(text);
    const viaTable = decode(applyMacro(encode(createSolved()), m));
    expect(viaTable).toEqual(applyAlgorithm(createSolved(), parseAlgorithm(text)));
  });
});

describe('suficiência dos passos 2 a 7 do método Fácil (o passo 1 é intuitivo e não tem algoritmos)', () => {
  const cases: Record<number, Case[]> = {};
  const casesOf = (n: number) => (cases[n] ??= makeCases(n, FAMILIES[n]));

  for (let n = 2; n <= 7; n++) {
    it(`step ${n} is solvable using only its algorithms plus U/D turns`, () => {
      expectSolvableBySearch(n, casesOf(n), MACROS[n]());
    }, 30_000);
  }

  // Controles negativos: a busca não é vazia. Sem os algoritmos, só U/D (profundidade 6) não resolve.
  for (let n = 2; n <= 7; n++) {
    it(`control: step ${n} is NOT solved by U/D turns alone (no algorithms)`, () => {
      const goal = (s: CubeState) => holds(allIds(n), s);
      // (a família já descarta casos que U/D resolvem; aqui o teste confere o resultado final)
      for (const c of casesOf(n)) expect(search(c.state, onlyTurns, goal, DEPTH), c.text).toBeNull();
    }, 30_000);
  }

  // Controle: um algoritmo de outro passo não serve (passo 4 só com o algoritmo do passo 5).
  it('control: step 4 is not solved with the step 5 algorithm instead of its own', () => {
    const wrong = [...layerTurns('U'), ...framed(A5)];
    const goal = (s: CubeState) => holds(allIds(4), s);
    const failures = casesOf(4).filter((c) => search(c.state, wrong, goal, DEPTH) === null);
    expect(failures.length).toBeGreaterThan(0);
  }, 30_000);

  // Passo 7 com os quatro cantos torcidos: 4 blocos + 4 U = 8 jogadas, acima do limite 6 do passo;
  // por isso é um teste à parte com profundidade 8 (o espaço é pequeno: 5 jogadas por nível).
  it('step 7 with all four corners twisted is solvable within 8 moves (depth raised for this case only)', () => {
    const rng = mulberry32(77);
    const cases: Case[] = [];
    while (cases.length < 3) {
      const text = [0, 1, 2, 3].map(() => repeat(A7, pick(rng, [2, 4])) + ' U').join(' ');
      const state = applyAlgorithm(createSolved(), parseAlgorithm(text));
      if (holds(earlierIds(7), state) && !PREDICATES.solvedState(state)) cases.push({ text, state });
    }
    expectSolvableBySearch(7, cases, MACROS[7](), 8, 3);
  }, 30_000);

  // Controle: no passo 3 o giro do cubo inteiro faz diferença (sem ele, nem todo caso fecha em 6 jogadas).
  // Nos passos 5 e 6 não: conjugar o algoritmo por U emula o giro dentro do limite de profundidade.
  it('control: step 3 without the whole-cube rotation does not solve every case within the depth bound', () => {
    const noRotation = [...layerTurns('U'), ...framed(A3R, ['id']), ...framed(A3L, ['id'])];
    const goal = (s: CubeState) => holds(allIds(3), s);
    const failures = casesOf(3).filter((c) => search(c.state, noRotation, goal, DEPTH) === null);
    expect(failures.length).toBeGreaterThan(0);
  }, 30_000);
});
