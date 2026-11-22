import { describe, it, expect } from 'vitest';
import { parseAlgorithm, invertAlgorithm, type Face } from '../src/cube/notation';
import { createSolved, applyAlgorithm, applyMove, isSolved, scramble } from '../src/cube/state';
import { faceStickers, FACE_COLOR } from '../src/cube/net';

const FACES: Face[] = ['U', 'D', 'L', 'R', 'F', 'B'];
const alg = (t: string) => parseAlgorithm(t);

describe('net', () => {
  it('solved cube: each face is 9 stickers of its color', () => {
    const st = faceStickers(createSolved());
    expect(FACE_COLOR).toEqual({ U: 'Y', D: 'W', F: 'G', R: 'R', B: 'B', L: 'O' });
    for (const f of FACES) expect(st[f]).toEqual(Array(9).fill(FACE_COLOR[f]));
  });

  it('after R, the right column of face F is white', () => {
    const st = faceStickers(applyMove(createSolved(), { face: 'R', turns: 1 }));
    expect([st.F[2], st.F[5], st.F[8]]).toEqual(['W', 'W', 'W']);
    expect([st.F[0], st.F[3], st.F[6]]).toEqual(['G', 'G', 'G']);
    expect(st.R).toEqual(Array(9).fill('R'));
  });

  it('layout pins: row by row as seen from outside, top-left first', () => {
    // U: back row first (F at the bottom)
    const u = faceStickers(applyMove(createSolved(), { face: 'R', turns: 1 }));
    // R sends F's right column to U; U's right column becomes green, bottom-right first row index 2,5,8
    expect([u.U[2], u.U[5], u.U[8]]).toEqual(['G', 'G', 'G']);
    // R sends U's right column to B; B seen from behind has its left column at x=+1
    expect([u.B[0], u.B[3], u.B[6]]).toEqual(['Y', 'Y', 'Y']);
    // R sends B to D; D seen from below (F at top): x=+1 is the right column
    expect([u.D[2], u.D[5], u.D[8]]).toEqual(['B', 'B', 'B']);
    // L' mirrors R: L' sends F's left column to U's left column
    const l = faceStickers(applyMove(createSolved(), { face: 'L', turns: 3 }));
    expect([l.U[0], l.U[3], l.U[6]]).toEqual(['G', 'G', 'G']);
    // U moves F's top row to L's top row (F top row <- R's); face F top row becomes red
    const uu = faceStickers(applyMove(createSolved(), { face: 'U', turns: 1 }));
    expect([uu.F[0], uu.F[1], uu.F[2]]).toEqual(['R', 'R', 'R']);
    expect([uu.R[0], uu.R[1], uu.R[2]]).toEqual(['B', 'B', 'B']);
    // F: U's bottom row (next to F) goes to R's left column (nearest F)
    const f = faceStickers(applyMove(createSolved(), { face: 'F', turns: 1 }));
    expect([f.R[0], f.R[3], f.R[6]]).toEqual(['Y', 'Y', 'Y']);
    expect([f.U[6], f.U[7], f.U[8]]).toEqual(['O', 'O', 'O']);
    // D: F's bottom row goes to R's bottom row
    const d = faceStickers(applyMove(createSolved(), { face: 'D', turns: 1 }));
    expect([d.F[6], d.F[7], d.F[8]]).toEqual(['O', 'O', 'O']);
    // B: U's top row (next to B) goes to L's left column
    const b = faceStickers(applyMove(createSolved(), { face: 'B', turns: 1 }));
    expect([b.L[0], b.L[3], b.L[6]]).toEqual(['Y', 'Y', 'Y']);
  });

  it("R U R' U' end to end: exact stickers on all six faces (hand-derived)", () => {
    // Derived by tracing pieces on a physical cube (R: F->U->B->D, U: F->L->B->R):
    // corners UFR<->DFR and UBR<->UBL swap, edges FR->UR->UB->FR cycle. Sticker orientations traced by hand.
    const st = faceStickers(applyAlgorithm(createSolved(), alg("R U R' U'")));
    expect(st.U).toEqual(['Y', 'Y', 'O', 'Y', 'Y', 'G', 'Y', 'Y', 'G']);
    expect(st.D).toEqual(['W', 'W', 'R', 'W', 'W', 'W', 'W', 'W', 'W']);
    expect(st.F).toEqual(['G', 'G', 'W', 'G', 'G', 'Y', 'G', 'G', 'G']);
    expect(st.R).toEqual(['R', 'R', 'Y', 'B', 'R', 'R', 'Y', 'R', 'R']);
    expect(st.B).toEqual(['B', 'R', 'R', 'B', 'B', 'B', 'B', 'B', 'B']);
    expect(st.L).toEqual(['B', 'O', 'O', 'O', 'O', 'O', 'O', 'O', 'O']);
  });

  it('every state has 9 stickers per face and 9 of each color', () => {
    const st = faceStickers(applyAlgorithm(createSolved(), alg("R U F' L2 D B' U2")));
    const all = FACES.flatMap((f) => st[f]);
    for (const f of FACES) expect(st[f]).toHaveLength(9);
    for (const c of ['W', 'Y', 'G', 'B', 'R', 'O']) expect(all.filter((x) => x === c)).toHaveLength(9);
  });

  it('scramble(25) has no consecutive same-face moves', () => {
    for (let k = 0; k < 20; k++) {
      const s = scramble(25);
      expect(s).toHaveLength(25);
      for (let i = 1; i < s.length; i++) expect(s[i].face).not.toBe(s[i - 1].face);
    }
  });

  it('scramble(0) is empty', () => {
    expect(scramble(0)).toEqual([]);
  });

  it('scramble then invert returns to solved', () => {
    const s = scramble(25);
    const scrambled = applyAlgorithm(createSolved(), s);
    expect(isSolved(scrambled)).toBe(false);
    expect(isSolved(applyAlgorithm(scrambled, invertAlgorithm(s)))).toBe(true);
  });

  it('scramble is deterministic for a given rng', () => {
    let i = 0;
    const rng = () => ((i++ * 0.37) % 1);
    let j = 0;
    const rng2 = () => ((j++ * 0.37) % 1);
    expect(scramble(10, rng)).toEqual(scramble(10, rng2));
  });
});
