import { describe, it, expect } from 'vitest';
import { parseAlgorithm, invertAlgorithm } from '../src/cube/notation';
import { createSolved, applyAlgorithm } from '../src/cube/state';
import { PREDICATES } from '../src/cube/predicates';
import { tStep } from '../src/i18n/methods';
import { METHODS } from '../src/methods';
import type { AlgorithmDef } from '../src/methods/types';

const facil = METHODS.find((m) => m.id === 'facil')!;
const algs = (stepId: string): AlgorithmDef[] => facil.passos.find((s) => s.id === stepId)!.algoritmos;
const run = (s: ReturnType<typeof createSolved>, t: string, n = 1) =>
  applyAlgorithm(s, parseAlgorithm(Array(n).fill(t).join(' ')));
const startOf = (a: AlgorithmDef) => run(createSolved(), a.setup);

describe('methods data', () => {
  it('every method algorithm string parses', () => {
    for (const m of METHODS)
      for (const p of m.passos)
        for (const a of p.algoritmos) {
          expect(() => parseAlgorithm(a.notacao), a.id).not.toThrow();
          expect(() => parseAlgorithm(a.setup), a.id).not.toThrow();
        }
  });

  it('Fácil has 7 steps in order and is available; Médio/Difícil are placeholders', () => {
    expect(facil.disponivel).toBe(true);
    expect(facil.nivel).toBe('facil');
    expect(facil.passos.map((p) => p.verificador)).toEqual([
      'firstCrossSolved',
      'firstLayerSolved',
      'secondLayerSolved',
      'lastCrossFormed',
      'lastCrossAligned',
      'lastCornersPositioned',
      'solvedState',
    ]);
    expect(facil.passos[0].algoritmos).toEqual([]);
    for (const nivel of ['medio', 'dificil'] as const) {
      const m = METHODS.find((x) => x.nivel === nivel)!;
      expect(m.disponivel).toBe(false);
      expect(m.passos).toEqual([]);
    }
  });

  it('every Fácil step has pt-BR text and unique ids', () => {
    const ids = new Set<string>();
    for (const p of facil.passos) {
      expect(tStep(p, 'titulo').length).toBeGreaterThan(3);
      expect(tStep(p, 'objetivo').length).toBeGreaterThan(10);
      expect(tStep(p, 'dica').length).toBeGreaterThan(10);
      ids.add(p.id);
      for (const a of p.algoritmos) ids.add(a.id);
    }
    expect(ids.size).toBe(facil.passos.length + facil.passos.flatMap((p) => p.algoritmos).length);
  });

  // Passos 3 a 6: algoritmos "limpos" — o predicado-alvo passa de falso a verdadeiro e preserva vale.
  for (const stepId of ['segunda-camada', 'cruz-amarela', 'alinhar-cruz', 'posicionar-cantos']) {
    for (const a of algs(stepId)) {
      it(`clean algorithm ${a.id}: alvo false -> true, preserva kept`, () => {
        const before = startOf(a);
        for (const id of a.preserva) expect(PREDICATES[id](before), `pre ${id}`).toBe(true);
        expect(PREDICATES[a.alvo](before), 'alvo before').toBe(false);
        const after = run(before, a.notacao, a.repeticoes ?? 1);
        expect(PREDICATES[a.alvo](after), 'alvo after').toBe(true);
        for (const id of a.preserva) expect(PREDICATES[id](after), `post ${id}`).toBe(true);
      });
    }
  }
});

describe('repeating techniques', () => {
  const corner = algs('cantos-brancos')[0];
  const twist = algs('orientar-cantos')[0];

  it("step 2 (R U R' U'): repeating k times fixes a DFR corner that needs exactly k repetitions", () => {
    const base = corner.notacao;
    expect(base).toBe("R U R' U'");
    for (let k = 1; k <= 5; k++) {
      const pre = applyAlgorithm(createSolved(), invertAlgorithm(parseAlgorithm(Array(k).fill(base).join(' '))));
      expect(PREDICATES.firstCrossSolved(pre), `k=${k} cross`).toBe(true);
      expect(PREDICATES.firstLayerSolved(pre), `k=${k} unsolved`).toBe(false);
      expect(PREDICATES.firstLayerSolved(run(pre, base, k)), `k=${k} solved`).toBe(true);
      for (let j = 1; j < k; j++) expect(PREDICATES.firstLayerSolved(run(pre, base, j)), `k=${k} j=${j}`).toBe(false);
    }
  });

  it("step 7 (R' D' R D): 2 or 4 reps per corner, with U between corners, solves twisted corners", () => {
    expect(twist.notacao).toBe("R' D' R D");
    expect(twist.repeticoes).toBe(2);
    let cases = 0;
    for (const a of [0, 2, 4])
      for (const b of [0, 2, 4])
        for (const c of [0, 2, 4])
          for (const d of [0, 2, 4]) {
            // Só combinações fisicamente possíveis: a soma das torções dos 4 cantos é múltiplo de 3
            // (2 reps = uma torção, 4 reps = a outra).
            const twists = [a, b, c, d].reduce((n, r) => n + r / 2, 0);
            if (a + b + c + d === 0 || twists % 3 !== 0) continue;
            const proc = [a, b, c, d].map((n) => [...Array(n).fill(twist.notacao), 'U'].join(' ')).join(' ');
            const pre = applyAlgorithm(createSolved(), invertAlgorithm(parseAlgorithm(proc)));
            for (const id of ['firstLayerSolved', 'secondLayerSolved', 'lastCrossAligned', 'lastCornersPositioned'] as const)
              expect(PREDICATES[id](pre), `${a}${b}${c}${d} pre ${id}`).toBe(true);
            expect(PREDICATES.solvedState(pre)).toBe(false);
            expect(PREDICATES.solvedState(run(pre, proc)), `${a}${b}${c}${d}`).toBe(true);
            cases++;
          }
    expect(cases).toBeGreaterThan(10);
  });

  it('both techniques have order 6 (six repetitions return the cube to the start)', () => {
    for (const t of [corner.notacao, twist.notacao]) {
      expect(PREDICATES.solvedState(run(createSolved(), t, 6))).toBe(true);
      expect(PREDICATES.solvedState(run(createSolved(), t, 3))).toBe(false);
    }
  });
});
