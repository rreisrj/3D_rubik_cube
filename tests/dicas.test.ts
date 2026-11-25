import { describe, it, expect } from 'vitest';
import { parseAlgorithm, invertAlgorithm, formatAlgorithm, type Move } from '../src/cube/notation';
import { createSolved, applyAlgorithm, scramble, type CubeState, type Cubie } from '../src/cube/state';
import { PREDICATES as P } from '../src/cube/predicates';
import { tStep } from '../src/i18n/methods';
import { METHODS } from '../src/methods';

// Fatos de orientação citados nas `dica` dos passos 4 a 6, verificados por simulação.
// Posições nomeadas como o usuário vê: F frente, B trás, L esquerda, R direita (camada U).
const facil = METHODS.find((m) => m.id === 'facil')!;
const alg = (stepId: string) => facil.passos.find((s) => s.id === stepId)!.algoritmos[0].notacao;
const A4 = alg('cruz-amarela');
const A5 = alg('alinhar-cruz');
const A6 = alg('posicionar-cantos');

const EDGE: Record<string, string> = { '0,1,1': 'F', '0,1,-1': 'B', '-1,1,0': 'L', '1,1,0': 'R' };
const CORNER: Record<string, string> = { '1,1,1': 'FR', '-1,1,1': 'FL', '1,1,-1': 'BR', '-1,1,-1': 'BL' };
const nz = (c: Cubie) => c.home.filter((v) => v !== 0).length;
const uEdges = (s: CubeState) => s.cubies.filter((c) => c.home[1] === 1 && nz(c) === 2);
const uCorners = (s: CubeState) => s.cubies.filter((c) => c.home[1] === 1 && nz(c) === 3);
const same = (c: Cubie) => c.pos.join() === c.home.join();
// Arestas com o amarelo para cima, por posição atual ('dot' = nenhuma).
const yellowEdges = (s: CubeState) =>
  uEdges(s).filter((c) => c.rot[1][1] * c.home[1] === 1).map((c) => EDGE[c.pos.join()]).sort().join('') || 'dot';
const edgesInPlace = (s: CubeState) => uEdges(s).filter(same).map((c) => EDGE[c.pos.join()]).sort().join('');
const cornersInPlace = (s: CubeState) => uCorners(s).filter(same).map((c) => CORNER[c.pos.join()]);

const run = (s: CubeState, t: string | Move[]) => applyAlgorithm(s, typeof t === 'string' ? parseAlgorithm(t) : t);
const U = (s: CubeState, k: number) => run(s, Array(k).fill('U').join(' '));
const key = (s: CubeState) => s.cubies.map((c) => c.pos.join() + c.rot.flat().join('')).join('|');

function reachable(macros: string[], depth: number, keep: (s: CubeState) => boolean): CubeState[] {
  const start = createSolved();
  const seen = new Map([[key(start), start]]);
  let front = [start];
  for (let d = 0; d < depth; d++) {
    const next: CubeState[] = [];
    for (const s of front)
      for (const m of macros) {
        const t = run(s, m);
        if (!seen.has(key(t))) (seen.set(key(t), t), next.push(t));
      }
    front = next;
  }
  return [...seen.values()].filter(keep);
}
const inv = (a: string) => formatAlgorithm(invertAlgorithm(parseAlgorithm(a)));

// Giro do cubo inteiro: troca de nomes de face no algoritmo (U/D ficam). Chave = posição em que a
// peça "certa" está; o algoritmo vira o equivalente com essa posição no lugar de trás-direita/frente-direita.
const FRAME: Record<string, Record<string, string>> = {
  id: {},
  BL: { F: 'R', R: 'B', B: 'L', L: 'F' },
  FL: { F: 'B', B: 'F', R: 'L', L: 'R' },
  FR: { F: 'L', L: 'B', B: 'R', R: 'F' },
};
const relabel = (a: string, map: Record<string, string>): Move[] =>
  parseAlgorithm(a).map((m) => ({ ...m, face: (map[m.face] ?? m.face) as Move['face'] }));

describe('passo 4: cruz amarela (F R U R\' U\' F\')', () => {
  const pool = reachable([A4, inv(A4), 'U', "U'"], 4, (s) => P.secondLayerSolved(s));

  it('o conjunto de casos cobre ponto, ângulo (4 posições), linha (2) e cruz', () => {
    expect(new Set(pool.map(yellowEdges))).toEqual(new Set(['dot', 'BL', 'BR', 'FL', 'FR', 'LR', 'BF', 'BFLR']));
  });

  it('uma aplicação: ângulo atrás-esquerda -> linha deitada; linha deitada -> cruz; ponto -> ângulo frente-direita', () => {
    const expected: Record<string, string> = { BL: 'LR', LR: 'BFLR', dot: 'FR', FR: 'BF', BF: 'dot', BR: 'BR', FL: 'FL' };
    for (const s of pool) {
      const before = yellowEdges(s);
      if (before === 'BFLR') continue;
      expect(yellowEdges(run(s, A4)), before).toBe(expected[before]);
    }
  });

  it('seguindo a dica (linha deitada; ângulo atrás-esquerda via camada U; ponto uma vez) chega à cruz em até 3 aplicações', () => {
    for (const s0 of pool) {
      let s = s0;
      let n = 0;
      while (!P.lastCrossFormed(s)) {
        const pat = yellowEdges(s);
        if (pat === 'dot') s = run(s, A4);
        else {
          let k = 0;
          const want = pat === 'BF' || pat === 'LR' ? 'LR' : 'BL';
          while (yellowEdges(U(s, k)) !== want && k < 4) k++;
          expect(k, `rotacionar ${pat}`).toBeLessThan(4);
          s = run(U(s, k), A4);
        }
        n++;
        expect(n).toBeLessThanOrEqual(3);
      }
    }
  });
});

describe('passo 5: alinhar a cruz (R U R\' U R U2 R\' U)', () => {
  const pool = reachable([A5, inv(A5), 'U', "U'"], 5, (s) => P.secondLayerSolved(s) && P.lastCrossFormed(s));

  it('duas arestas vizinhas certas atrás e à direita -> as quatro ficam certas em uma aplicação', () => {
    const cases = pool.filter((s) => edgesInPlace(s) === 'BR');
    expect(cases.length).toBeGreaterThan(5);
    for (const s of cases) expect(P.lastCrossAligned(run(s, A5))).toBe(true);
  });

  it('atrás-esquerda (e outras vizinhas sem girar o cubo) NÃO resolve, por isso a dica manda girar o cubo', () => {
    const cases = pool.filter((s) => edgesInPlace(s) === 'BL');
    expect(cases.length).toBeGreaterThan(0);
    for (const s of cases) expect(P.lastCrossAligned(run(s, A5))).toBe(false);
  });

  it('seguindo a dica (girar U até o máximo de arestas certas; vizinhas -> cubo girado; senão aplicar) termina em até 2 aplicações', () => {
    for (const s0 of pool) {
      let s = s0;
      let n = 0;
      for (;;) {
        const rots = [0, 1, 2, 3].map((k) => U(s, k));
        const done = rots.find(P.lastCrossAligned);
        if (done) break;
        const best = Math.max(...rots.map((t) => edgesInPlace(t).length));
        const pick = rots.find((t) => edgesInPlace(t).length === best)!;
        const pair = edgesInPlace(pick);
        const frame = best === 2 && !['BF', 'LR'].includes(pair) ? { BR: 'id', BL: 'BL', FL: 'FL', FR: 'FR' }[pair]! : 'id';
        s = run(pick, relabel(A5, FRAME[frame]));
        n++;
        expect(n).toBeLessThanOrEqual(2);
      }
    }
  });
});

describe('passo 6: posicionar os cantos (U R U\' L\' U R\' U\' L)', () => {
  const pool = reachable([A6, inv(A6), 'U', "U'", "R U R' U' R U R' U'"], 6, (s) => P.secondLayerSolved(s) && P.lastCrossAligned(s));

  it('um canto certo na frente à direita continua certo: uma aplicação termina ou deixa-o no lugar', () => {
    const cases = pool.filter((s) => cornersInPlace(s).length === 1 && cornersInPlace(s)[0] === 'FR');
    expect(cases.length).toBeGreaterThan(5);
    for (const s of cases) {
      const a = run(s, A6);
      expect(cornersInPlace(a)).toContain('FR');
    }
  });

  it('seguindo a dica (girar o cubo para um canto certo ficar na frente à direita; senão aplicar) termina em até 3 aplicações', () => {
    // canto certo em BR/BL/FL -> quadro (giro do cubo) que o leva para FR
    const frameOf: Record<string, string> = { FR: 'id', BR: 'BL', BL: 'FL', FL: 'FR' };
    for (const s0 of pool) {
      let s = s0;
      let n = 0;
      while (!P.lastCornersPositioned(s)) {
        const pc = ['FR', 'BR', 'BL', 'FL'].find((c) => cornersInPlace(s).includes(c)) ?? 'FR';
        s = run(s, relabel(A6, FRAME[frameOf[pc]]));
        n++;
        expect(n).toBeLessThanOrEqual(3);
      }
    }
  });
});

describe('passo 3: camada do meio (aresta para a direita / para a esquerda)', () => {
  const step3 = facil.passos.find((s) => s.id === 'segunda-camada')!;
  const A3R = step3.algoritmos.find((a) => a.id === 'aresta-direita')!.notacao;
  const A3L = step3.algoritmos.find((a) => a.id === 'aresta-esquerda')!.notacao;

  type V = [number, number, number];
  const FACE_OF: Record<string, string> = { '1,0,0': 'R', '-1,0,0': 'L', '0,1,0': 'U', '0,-1,0': 'D', '0,0,1': 'F', '0,0,-1': 'B' };
  const faceOf = (v: V) => FACE_OF[v.map((x) => x + 0).join()];
  const neg = (v: V): V => [-v[0], -v[1], -v[2]];
  const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  // Giro do cubo inteiro com o branco embaixo: f = frente, r = direita (vistos pelo aluno).
  const FRAMES = ([
    [[0, 0, 1], [1, 0, 0]],
    [[1, 0, 0], [0, 0, -1]],
    [[0, 0, -1], [-1, 0, 0]],
    [[-1, 0, 0], [0, 0, 1]],
  ] as [V, V][]).map(([f, r]) => ({ f, r, map: { F: faceOf(f), R: faceOf(r), B: faceOf(neg(f)), L: faceOf(neg(r)) } }));
  /** Face de origem (cor) do adesivo da peça que aponta para `dir` no mundo. */
  const colorFacing = (c: Cubie, dir: V): string | undefined => {
    for (let a = 0; a < 3; a++) {
      if (c.home[a] === 0) continue;
      const local: V = [0, 0, 0];
      local[a] = c.home[a];
      const world: V = [0, 1, 2].map((i) => c.rot[i][a] * c.home[a]) as V;
      if (world.every((v, i) => v === dir[i])) return faceOf(local);
    }
    return undefined;
  };
  const at = (s: CubeState, p: V) => s.cubies.find((c) => c.pos.join() === p.join());
  const UP: V = [0, 1, 0];
  const isMiddleEdge = (c: Cubie) => nz(c) === 2 && c.home[1] === 0; // aresta sem amarelo nem branco
  const slotOk = (c: Cubie) => same(c) && c.rot.every((row, i) => row.every((v, j) => v === (i === j ? 1 : 0)));

  /** Segue a dica do passo 3. Devolve o número de aplicações e de solturas (ou null se travar). */
  function followDica(s0: CubeState): { s: CubeState; apps: number; releases: number } | null {
    let s = s0;
    let apps = 0;
    let releases = 0;
    while (!P.secondLayerSolved(s)) {
      if (apps >= 12) return null;
      let next: CubeState | null = null;
      // aresta sem amarelo em cima: gira a camada de cima até a cor lateral ficar sobre o centro igual,
      // gira o cubo inteiro até esse centro ficar na frente; a cor de cima diz direita ou esquerda
      search: for (let k = 0; k < 4; k++) {
        const t = U(s, k);
        for (const fr of FRAMES) {
          const c = at(t, add(fr.f, UP));
          if (!c || !isMiddleEdge(c) || colorFacing(c, fr.f) !== faceOf(fr.f)) continue;
          const top = colorFacing(c, UP);
          const a = top === faceOf(fr.r) ? A3R : top === faceOf(neg(fr.r)) ? A3L : null;
          if (!a) return null;
          next = run(t, relabel(a, fr.map));
          break search;
        }
      }
      if (!next) {
        // nenhuma aresta sem amarelo em cima: solta uma do meio errada/virada (espaço na frente à direita)
        const fr = FRAMES.find((x) => !slotOk(at(s, add(x.f, x.r))!));
        if (!fr) return null;
        next = run(s, relabel(A3R, fr.map));
        releases++;
      }
      s = next;
      apps++;
    }
    return { s, apps, releases };
  }

  const macros = [...FRAMES.flatMap((fr) => [A3R, A3L, inv(A3R), inv(A3L)].map((a) => formatAlgorithm(relabel(a, fr.map)))), 'U'];
  const pool = reachable(macros, 3, (s) => P.firstLayerSolved(s) && !P.secondLayerSolved(s));
  const noFreeTopEdge = (s: CubeState) => !uEdgesAll(s).some(isMiddleEdge);
  const uEdgesAll = (s: CubeState) => s.cubies.filter((c) => c.pos[1] === 1 && nz(c) === 2);

  it('o conjunto de casos inclui o caso travado (nenhuma aresta sem amarelo em cima, alguma do meio errada ou virada)', () => {
    expect(pool.length).toBeGreaterThan(50);
    const stuck = pool.filter(noFreeTopEdge);
    expect(stuck.length).toBeGreaterThan(5);
    // inclui aresta no espaço certo mas virada
    expect(stuck.some((s) => s.cubies.some((c) => isMiddleEdge(c) && same(c) && !slotOk(c)))).toBe(true);
  });

  it('a dica cita o giro do cubo inteiro e o caso travado', () => {
    expect(tStep(step3, 'dica')).toMatch(/gire o cubo inteiro \(y\)/);
    expect(tStep(step3, 'dica')).toMatch(/Nenhuma aresta sem amarelo em cima/);
  });

  it('seguindo a dica (camada de cima, giro do cubo, direita/esquerda pela cor de cima; travado -> soltar) fecha a camada do meio', () => {
    let usedRelease = false;
    for (const s0 of pool) {
      const r = followDica(s0);
      expect(r).not.toBeNull();
      expect(P.firstLayerSolved(r!.s)).toBe(true);
      expect(r!.apps).toBeLessThanOrEqual(8);
      if (r!.releases > 0) usedRelease = true;
    }
    expect(usedRelease).toBe(true);
  });
});

describe('passo 1: cruz branca (intuitiva), seguindo a dica', () => {
  // A dica: (1) margarida: leve as 4 arestas brancas para cima, em volta do centro amarelo, com o
  // branco para cima; para subir uma, gire uma lateral em que ela está; antes, gire a camada de cima
  // (U) para não derrubar uma branca que já subiu. (2) gire U até a outra cor de uma aresta da
  // margarida ficar sobre o centro igual; (3) gire essa lateral meia-volta: ela desce. Repita.
  // A simulação usa SÓ essas ações: giros de U e giros das laterais que contêm a aresta escolhida,
  // sem nunca tirar de cima uma aresta da margarida.
  type V = [number, number, number];
  const FACE_OF: Record<string, Move['face']> = { '1,0,0': 'R', '-1,0,0': 'L', '0,0,1': 'F', '0,0,-1': 'B' };
  const SIDES: V[] = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]];
  const isWhiteEdge = (c: Cubie) => c.home[1] === -1 && nz(c) === 2;
  /** Direção (no mundo) do adesivo branco da aresta. */
  const whiteDir = (c: Cubie): V => [0, 1, 2].map((i) => c.rot[i][1] * c.home[1] + 0) as V;
  /** Direção (no mundo) do outro adesivo, o lateral. */
  const sideDir = (c: Cubie): V => {
    const a = c.home[0] !== 0 ? 0 : 2;
    return [0, 1, 2].map((i) => c.rot[i][a] * c.home[a] + 0) as V;
  };
  /** Cor (face de origem) do adesivo lateral. */
  const sideColor = (c: Cubie) => FACE_OF[(c.home[0] !== 0 ? [c.home[0], 0, 0] : [0, 0, c.home[2]]).join()];
  const isPetal = (c: Cubie) => c.pos[1] === 1 && whiteDir(c).join() === '0,1,0';
  const petals = (s: CubeState) => s.cubies.filter((c) => isWhiteEdge(c) && isPetal(c)).map((c) => c.home.join());
  const find = (s: CubeState, home: string) => s.cubies.find((c) => c.home.join() === home)!;
  const mv = (s: CubeState, face: Move['face'], turns: 1 | 2 | 3) => applyAlgorithm(s, [{ face, turns }]);

  /** Sobe a aresta `home` para a margarida só com as ações da dica; devolve o estado e o nº de ações. */
  function lift(s0: CubeState, home: string, maxDepth: number): { s: CubeState; n: number } | null {
    const keep = petals(s0);
    let front: { s: CubeState; n: number }[] = [{ s: s0, n: 0 }];
    const seen = new Set([key(s0)]);
    for (let d = 0; d < maxDepth; d++) {
      const next: typeof front = [];
      for (const { s } of front) {
        const c = find(s, home);
        const faces: Move['face'][] = ['U', ...SIDES.filter((v) => v.some((x, i) => x !== 0 && c.pos[i] === x)).map((v) => FACE_OF[v.join()])];
        for (const f of faces)
          for (const turns of [1, 2, 3] as const) {
            const t = mv(s, f, turns);
            const p = petals(t);
            if (!keep.every((h) => p.includes(h))) continue; // derrubou uma branca que já subiu
            if (seen.has(key(t))) continue;
            seen.add(key(t));
            if (isPetal(find(t, home))) return { s: t, n: d + 1 };
            next.push({ s: t, n: d + 1 });
          }
      }
      front = next;
    }
    return null;
  }

  /** Desce uma aresta da margarida: U até a cor lateral ficar sobre o centro igual, depois meia-volta da lateral. */
  function drop(s0: CubeState, home: string): CubeState {
    for (let k = 0; k < 4; k++) {
      const s = U(s0, k);
      const c = find(s, home);
      const face = FACE_OF[sideDir(c).join()];
      if (face === sideColor(c)) return mv(s, face, 2);
    }
    throw new Error('a cor lateral nunca ficou sobre o centro igual');
  }

  function followDica(s0: CubeState): CubeState {
    let s = s0;
    const homes = s.cubies.filter(isWhiteEdge).map((c) => c.home.join());
    for (let guard = 0; guard < 4 && petals(s).length < 4; guard++) {
      const target = homes.find((h) => !isPetal(find(s, h)))!;
      const r = lift(s, target, 4);
      expect(r, `subir ${target}`).not.toBeNull();
      s = r!.s;
    }
    expect(petals(s).length).toBe(4);
    for (const h of homes) {
      const before = petals(s);
      s = drop(s, h);
      // a meia-volta não tira as outras arestas da margarida
      expect(petals(s).sort()).toEqual(before.filter((x) => x !== h).sort());
    }
    return s;
  }

  // gerador determinístico (mulberry32): os mesmos embaralhamentos a cada execução
  const rng = (seed: number) => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };

  it('cada giro de uma jogada a partir do resolvido: a regra fecha a cruz', () => {
    for (const face of ['U', 'D', 'L', 'R', 'F', 'B'] as const)
      for (const turns of [1, 2, 3] as const) expect(P.firstCrossSolved(followDica(mv(createSolved(), face, turns))), `${face}${turns}`).toBe(true);
  });

  it('embaralhamentos completos (60 × 25 jogadas): margarida + descida fecham a cruz branca', () => {
    const r = rng(2026);
    for (let i = 0; i < 60; i++) {
      const s0 = applyAlgorithm(createSolved(), scramble(25, r));
      expect(P.firstCrossSolved(followDica(s0)), `embaralhamento ${i}`).toBe(true);
    }
  });
});
