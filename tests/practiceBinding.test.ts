import { describe, it, expect } from 'vitest';
import { parseAlgorithm, type Move } from '../src/cube/notation';
import { applyAlgorithm, applyMove, createSolved, isSolved, statesEqual, type CubeState } from '../src/cube/state';
import { Controller, type ViewLike } from '../src/controller';
import { PracticeSession } from '../src/practice/practice';
import { bindPractice, type PracticeEvent } from '../src/practice/practiceBinding';
import type { AlgorithmDef } from '../src/methods/types';

class FakeView implements ViewLike {
  state: CubeState = createSolved();
  pending: Move[] = [];
  enqueue(m: Move) {
    this.pending.push({ ...m });
  }
  setState(s: CubeState) {
    this.pending = [];
    this.state = s;
  }
  setSpeed() {}
  flush() {
    for (const m of this.pending) this.state = applyMove(this.state, m);
    this.pending = [];
  }
}

const A = (x: string) => parseAlgorithm(x);
const M = (x: string) => A(x)[0];
const alg: AlgorithmDef = { id: 'sexy', nome: 'x', notacao: "R U R' U'", setup: "U R U' R'", alvo: 'solvedState', preserva: [] };

const mk = () => {
  const view = new FakeView();
  const c = new Controller(view, () => 0);
  const start = applyAlgorithm(createSolved(), A(alg.setup));
  const practice = new PracticeSession(alg, start);
  const events: PracticeEvent[] = [];
  c.enterLesson(start, bindPractice(c, practice, (e) => events.push(e)));
  return { view, c, practice, events };
};

describe('bindPractice (Praticar ligado ao Controller)', () => {
  it('correct moves are reported ok, then done with the error count', () => {
    const { c, events } = mk();
    for (const m of A("R U R' U'")) c.userMove(m);
    expect(events.map((e) => e.kind)).toEqual(['ok', 'ok', 'ok', 'done']);
    expect(events[3].errors).toBe(0);
    expect(isSolved(c.state)).toBe(true);
  });

  it('a wrong move is undone on the cube (animated inverse), counted, and the practice stays in sync', () => {
    const { view, c, practice, events } = mk();
    c.userMove(M('R'));
    c.userMove(M('F')); // errado
    expect(events.map((e) => e.kind)).toEqual(['ok', 'wrong']);
    expect(events[1].errors).toBe(1);
    expect(view.pending).toEqual([M('R'), M('F'), M("F'")]);
    expect(practice.expected).toEqual(M('U'));
    expect(c.canUndo).toBe(true); // só o R certo ficou no histórico
    for (const m of A("U R' U'")) c.userMove(m);
    expect(events.at(-1)).toMatchObject({ kind: 'done', errors: 1 });
    view.flush();
    expect(isSolved(view.state)).toBe(true);
  });

  it('the user undoing a correct move steps the practice back too', () => {
    const { c, practice, events } = mk();
    c.userMove(M('R'));
    c.userMove(M('U'));
    c.undo();
    expect(events.at(-1)?.kind).toBe('undo');
    expect(practice.expected).toEqual(M('U'));
    c.userMove(M('U'));
    expect(practice.expected).toEqual(M("R'"));
  });

  it('after done, extra moves are free (not checked); undoing them does not touch the practice', () => {
    const { c, practice, events } = mk();
    for (const m of A("R U R' U'")) c.userMove(m);
    const n = events.length;
    c.userMove(M('F'));
    expect(events.length).toBe(n); // nada conferido
    c.undo(); // desfaz o F livre
    expect(practice.expected).toBeNull();
    expect(isSolved(c.state)).toBe(true);
    c.undo(); // desfaz o último certo: reabre a prática
    expect(practice.expected).toEqual(M("U'"));
    c.userMove(M("U'"));
    expect(events.at(-1)?.kind).toBe('done');
  });

  it('state after a session with errors equals the expected final state', () => {
    const { c, practice } = mk();
    c.userMove(M('L'));
    c.userMove(M("R'"));
    for (const m of A("R U R' U'")) c.userMove(m);
    expect(practice.errors).toBe(2);
    expect(statesEqual(c.state, practice.finalState)).toBe(true);
  });
});
