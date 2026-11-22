import { describe, it, expect } from 'vitest';
import { parseAlgorithm, invertAlgorithm, formatAlgorithm, type Move } from '../src/cube/notation';
import { createSolved, applyAlgorithm, type CubeState, type Cubie } from '../src/cube/state';
import { PREDICATES as P } from '../src/cube/predicates';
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

  it('o conjunto de casos cobre ponto, L (4 posições), linha (2) e cruz', () => {
    expect(new Set(pool.map(yellowEdges))).toEqual(new Set(['dot', 'BL', 'BR', 'FL', 'FR', 'LR', 'BF', 'BFLR']));
  });

  it('uma aplicação: L atrás-esquerda -> linha deitada; linha deitada -> cruz; ponto -> L frente-direita', () => {
    const expected: Record<string, string> = { BL: 'LR', LR: 'BFLR', dot: 'FR', FR: 'BF', BF: 'dot', BR: 'BR', FL: 'FL' };
    for (const s of pool) {
      const before = yellowEdges(s);
      if (before === 'BFLR') continue;
      expect(yellowEdges(run(s, A4)), before).toBe(expected[before]);
    }
  });

  it('seguindo a dica (linha deitada; L atrás-esquerda via camada U; ponto uma vez) chega à cruz em até 3 aplicações', () => {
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
