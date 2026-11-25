import { describe, it, expect } from 'vitest';
import { parseAlgorithm } from '../src/cube/notation';
import { createSolved, applyAlgorithm, applyMove, scramble } from '../src/cube/state';
import { PREDICATES, type PredicateId } from '../src/cube/predicates';

const after = (t: string) => applyAlgorithm(createSolved(), parseAlgorithm(t));
const IDS = Object.keys(PREDICATES) as PredicateId[];

describe('predicates', () => {
  it('has exactly the seven predicate ids', () => {
    expect(IDS.sort()).toEqual(
      ['firstCrossSolved', 'firstLayerSolved', 'lastCornersPositioned', 'lastCrossAligned', 'lastCrossFormed', 'secondLayerSolved', 'solvedState'].sort(),
    );
  });

  it('all true on the solved cube', () => {
    for (const id of IDS) expect(PREDICATES[id](createSolved()), id).toBe(true);
  });

  it('after U: lower layers stay solved, last cross is formed but not aligned', () => {
    const s = after('U');
    expect(PREDICATES.firstCrossSolved(s)).toBe(true);
    expect(PREDICATES.firstLayerSolved(s)).toBe(true);
    expect(PREDICATES.secondLayerSolved(s)).toBe(true);
    expect(PREDICATES.lastCrossFormed(s)).toBe(true);
    expect(PREDICATES.lastCrossAligned(s)).toBe(false);
    expect(PREDICATES.lastCornersPositioned(s)).toBe(false);
    expect(PREDICATES.solvedState(s)).toBe(false);
  });

  it('after U2: edges and corners both swapped away from home', () => {
    const s = after('U2');
    expect(PREDICATES.lastCrossAligned(s)).toBe(false);
    expect(PREDICATES.lastCornersPositioned(s)).toBe(false);
  });

  it('after D: first cross is no longer solved', () => {
    const s = after('D');
    expect(PREDICATES.firstCrossSolved(s)).toBe(false);
    expect(PREDICATES.firstLayerSolved(s)).toBe(false);
    expect(PREDICATES.secondLayerSolved(s)).toBe(false);
    expect(PREDICATES.lastCrossFormed(s)).toBe(true);
  });

  it('after R: lower-layer predicates are false', () => {
    const s = after('R');
    expect(PREDICATES.firstCrossSolved(s)).toBe(false);
    expect(PREDICATES.firstLayerSolved(s)).toBe(false);
    expect(PREDICATES.secondLayerSolved(s)).toBe(false);
  });

  it('after F: last cross is no longer formed', () => {
    // F moves a U edge to the R side with its U sticker facing R
    expect(PREDICATES.lastCrossFormed(after('F'))).toBe(false);
  });

  it('second layer needs the middle edges: first layer intact, a middle edge moved', () => {
    // F2L-style insertion alg: leaves the D layer solved but moves middle-layer edges
    const s = after("U R U' R' U' F' U F");
    expect(PREDICATES.firstLayerSolved(s)).toBe(true);
    expect(PREDICATES.secondLayerSolved(s)).toBe(false);
  });

  it('first layer needs the D corners: first cross intact, a D corner moved', () => {
    // the sexy move restores the D edges but takes the DFR corner out of its slot
    const s = after("R U R' U'");
    expect(PREDICATES.firstCrossSolved(s)).toBe(true);
    expect(PREDICATES.firstLayerSolved(s)).toBe(false);
  });

  it('after D: U-layer pieces are untouched', () => {
    const s = after('D');
    expect(PREDICATES.lastCrossAligned(s)).toBe(true);
    expect(PREDICATES.lastCornersPositioned(s)).toBe(true);
  });

  it('last corners positioned ignores corner orientation', () => {
    const s = createSolved();
    // twist the UFR corner 120 degrees in place (cyclic permutation of axes)
    const c = s.cubies.find((x) => x.home.join() === '1,1,1')!;
    c.rot = [
      [0, 0, 1],
      [1, 0, 0],
      [0, 1, 0],
    ];
    expect(PREDICATES.lastCornersPositioned(s)).toBe(true);
    expect(PREDICATES.solvedState(s)).toBe(false);
  });

  it('later steps imply earlier ones on reachable states', () => {
    for (const t of ['', 'U', 'U2', "U'", 'D', 'R', "R U R' U'", "F R U R' U' F'"]) {
      const s = after(t);
      if (PREDICATES.solvedState(s)) for (const id of IDS) expect(PREDICATES[id](s), id).toBe(true);
      if (PREDICATES.secondLayerSolved(s)) expect(PREDICATES.firstLayerSolved(s)).toBe(true);
      if (PREDICATES.firstLayerSolved(s)) expect(PREDICATES.firstCrossSolved(s)).toBe(true);
      if (PREDICATES.lastCrossAligned(s)) expect(PREDICATES.lastCrossFormed(s)).toBe(true);
    }
  });
});

describe('predicates invariantes ao giro do cubo', () => {
  it('giros x y z x2 e combinação mantêm todos verdadeiros', () => {
    for (const t of ['x', 'y', 'z', 'x2', "x' y z2"]) {
      for (const id of IDS) expect(PREDICATES[id](after(t)), `${id} ${t}`).toBe(true);
    }
  });

  it('propriedade: embaralhamentos de 20 jogadas, giro do cubo não muda nenhum predicado', () => {
    for (let seed = 1; seed <= 25; seed++) {
      let st = seed * 2654435761 % 4294967296;
      const rng = () => ((st = (st * 1664525 + 1013904223) % 4294967296) / 4294967296);
      const s = applyAlgorithm(createSolved(), scramble(20, rng));
      // também parcialmente resolvido: desfaz o embaralhamento só em parte via prefixos
      for (const id of IDS)
        for (const g of ['x', 'y', 'z'] as const)
          expect(PREDICATES[id](s), `${id} ${g} seed ${seed}`).toBe(
            PREDICATES[id](applyMove(s, { face: g, turns: 1 })),
          );
    }
  });

  it('propriedade em estados semi-resolvidos (prefixo de embaralhamento + giro)', () => {
    for (const t of ['U', 'R U', "F R U R' U' F'", 'D', "R U R' U'"]) {
      const s = after(t);
      for (const id of IDS)
        for (const g of ['x', 'y', 'z'] as const)
          expect(PREDICATES[id](s), `${id} ${g} ${t}`).toBe(PREDICATES[id](applyMove(s, { face: g, turns: 1 })));
    }
  });
});
