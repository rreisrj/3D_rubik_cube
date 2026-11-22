import { describe, it, expect } from 'vitest';
import { parseAlgorithm, type Face } from '../src/cube/notation';
import {
  createSolved,
  applyMove,
  applyAlgorithm,
  statesEqual,
  isSolved,
  layerOf,
} from '../src/cube/state';

const FACES: Face[] = ['U', 'D', 'L', 'R', 'F', 'B'];
const alg = (t: string) => parseAlgorithm(t);

describe('state', () => {
  it('solved cube has 26 cubies and isSolved', () => {
    const s = createSolved();
    expect(s.cubies).toHaveLength(26);
    expect(isSolved(s)).toBe(true);
  });

  it('each face move applied 4 times returns to solved', () => {
    for (const f of FACES) {
      let s = createSolved();
      for (let i = 0; i < 4; i++) s = applyMove(s, { face: f, turns: 1 });
      expect(isSolved(s)).toBe(true);
      expect(isSolved(applyMove(createSolved(), { face: f, turns: 1 }))).toBe(false);
    }
  });

  it("X then X' is identity and X2 equals X twice", () => {
    for (const f of FACES) {
      const base = applyAlgorithm(createSolved(), alg("R U F"));
      const a = applyAlgorithm(base, alg(`${f} ${f}'`));
      expect(statesEqual(a, base)).toBe(true);
      const b = applyAlgorithm(base, alg(`${f}2`));
      const c = applyAlgorithm(base, alg(`${f} ${f}`));
      expect(statesEqual(b, c)).toBe(true);
    }
  });

  it("(R U R' U') applied 6 times is solved, 1 to 5 not", () => {
    const sexy = alg("R U R' U'");
    let s = createSolved();
    for (let i = 1; i <= 6; i++) {
      s = applyAlgorithm(s, sexy);
      expect(isSolved(s)).toBe(i === 6);
    }
  });

  it('R moves only the 9 pieces with x=1', () => {
    const before = createSolved();
    const after = applyMove(before, { face: 'R', turns: 1 });
    let moved = 0;
    before.cubies.forEach((c, i) => {
      const d = after.cubies[i];
      if (c.pos[0] !== 1) {
        expect(d.pos).toEqual(c.pos);
        expect(d.rot).toEqual(c.rot);
      } else moved++;
    });
    expect(moved).toBe(9);
  });

  it("R U R' U' differs from U' R U R'", () => {
    const a = applyAlgorithm(createSolved(), alg("R U R' U'"));
    const b = applyAlgorithm(createSolved(), alg("U' R U R'"));
    expect(statesEqual(a, b)).toBe(false);
  });

  it('R sends the UFR corner to UBR', () => {
    const s = applyMove(createSolved(), { face: 'R', turns: 1 });
    const c = s.cubies.find((x) => x.home.join() === '1,1,1')!;
    expect(c.pos).toEqual([1, 1, -1]);
  });

  it('is immutable and keeps integer matrices without -0', () => {
    const s0 = createSolved();
    const s1 = applyAlgorithm(s0, alg("R U F' L2 D B"));
    expect(isSolved(s0)).toBe(true);
    for (const c of s1.cubies) {
      for (const v of [...c.pos, ...c.rot.flat()]) {
        expect(Number.isInteger(v)).toBe(true);
        expect(Object.is(v, -0)).toBe(false);
      }
    }
  });

  it('layerOf maps faces to axis/index/sign', () => {
    expect(layerOf('R')).toEqual({ axis: 0, index: 1, sign: -1 });
    expect(layerOf('L')).toEqual({ axis: 0, index: -1, sign: 1 });
    expect(layerOf('U')).toEqual({ axis: 1, index: 1, sign: -1 });
    expect(layerOf('D')).toEqual({ axis: 1, index: -1, sign: 1 });
    expect(layerOf('F')).toEqual({ axis: 2, index: 1, sign: -1 });
    expect(layerOf('B')).toEqual({ axis: 2, index: -1, sign: 1 });
  });

  it('each face turn moves a known piece in the expected direction', () => {
    const pins: [Face, number[], number[]][] = [
      ['U', [1, 1, 1], [-1, 1, 1]],
      ['F', [1, 1, 1], [1, -1, 1]],
      ['L', [-1, 1, 1], [-1, -1, 1]],
      ['D', [1, -1, 1], [1, -1, -1]],
      ['B', [1, 1, -1], [-1, 1, -1]],
    ];
    for (const [face, home, pos] of pins) {
      const s = applyMove(createSolved(), { face, turns: 1 });
      const c = s.cubies.find((x) => x.home.join() === home.join())!;
      expect(c.pos, face).toEqual(pos);
    }
  });

  it('statesEqual is false for different piece counts', () => {
    const a = createSolved();
    expect(statesEqual(a, { cubies: a.cubies.slice(0, 25) })).toBe(false);
    expect(statesEqual({ cubies: a.cubies.slice(0, 25) }, a)).toBe(false);
  });
});
