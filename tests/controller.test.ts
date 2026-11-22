import { describe, it, expect } from 'vitest';
import { parseAlgorithm, type Move } from '../src/cube/notation';
import { applyMove, createSolved, isSolved, statesEqual, type CubeState } from '../src/cube/state';
import { Controller, type ViewLike } from '../src/controller';

// Vista falsa: anima uma jogada por vez, como a real. `flush()` termina a fila.
class FakeView implements ViewLike {
  state: CubeState = createSolved();
  pending: Move[] = [];
  speed = 0;
  enqueue(m: Move) {
    this.pending.push({ ...m });
  }
  setState(s: CubeState) {
    this.pending = [];
    this.state = s;
  }
  setSpeed(ms: number) {
    this.speed = ms;
  }
  flush() {
    for (const m of this.pending) this.state = applyMove(this.state, m);
    this.pending = [];
  }
}

let t = 0;
const clock = () => t;
const mk = () => {
  t = 0;
  const view = new FakeView();
  const c = new Controller(view, clock);
  return { view, c };
};
const A = (x: string) => parseAlgorithm(x);

describe('Controller wiring', () => {
  it('user move advances the model and animates the same move', () => {
    const { view, c } = mk();
    c.userMove(A('R')[0]);
    expect(c.session.moveCount).toBe(1);
    expect(view.pending).toEqual([{ face: 'R', turns: 1 }]);
    view.flush();
    expect(statesEqual(view.state, c.session.state)).toBe(true);
  });

  it('rapid moves and undos while animating: view equals model once the queue drains', () => {
    const { view, c } = mk();
    for (const m of A("R U F' L2 D B R' U2")) c.userMove(m);
    c.undo();
    c.undo();
    c.userMove(A('F')[0]);
    c.undo();
    expect(view.pending.length).toBe(12); // nada drenado ainda
    view.flush();
    expect(statesEqual(view.state, c.session.state)).toBe(true);
    expect(c.session.moveCount).toBe(6);
  });

  it('undo animates the inverse move (not a silent setState)', () => {
    const { view, c } = mk();
    c.userMove(A('R2')[0]);
    c.userMove(A('U')[0]);
    view.flush();
    c.undo();
    expect(view.pending).toEqual([{ face: 'U', turns: 3 }]);
    view.flush();
    expect(statesEqual(view.state, c.session.state)).toBe(true);
  });

  it('undo with empty history does nothing', () => {
    const { view, c } = mk();
    c.undo();
    expect(view.pending).toEqual([]);
  });

  it('reset mid-animation clears the queue and sets the solved state', () => {
    const { view, c } = mk();
    c.userMove(A('R')[0]);
    c.userMove(A('U')[0]);
    c.reset();
    expect(view.pending).toEqual([]);
    expect(isSolved(view.state)).toBe(true);
    expect(isSolved(c.session.state)).toBe(true);
    expect(c.session.moveCount).toBe(0);
  });

  it('scramble mid-animation sets the scrambled state instantly and clears the queue', () => {
    const { view, c } = mk();
    c.userMove(A('R')[0]);
    c.scramble();
    expect(view.pending).toEqual([]);
    expect(isSolved(view.state)).toBe(false);
    expect(statesEqual(view.state, c.session.state)).toBe(true);
    expect(c.session.moveCount).toBe(0);
  });

  it('notifies on every change', () => {
    const { c } = mk();
    let n = 0;
    c.onChange = () => n++;
    c.userMove(A('R')[0]);
    c.undo();
    c.scramble();
    c.reset();
    expect(n).toBe(4);
  });
});

describe('Controller timer', () => {
  it('does not run before a scramble, even after user moves', () => {
    const { c } = mk();
    c.userMove(A('R')[0]);
    t = 5000;
    expect(c.elapsedMs()).toBe(0);
    expect(c.timerRunning).toBe(false);
  });

  it('starts at the first user move after a scramble, not at the scramble', () => {
    const { c } = mk();
    c.scramble();
    t = 3000;
    expect(c.elapsedMs()).toBe(0);
    c.userMove(A('R')[0]);
    t = 4500;
    expect(c.timerRunning).toBe(true);
    expect(c.elapsedMs()).toBe(1500);
  });

  it('undo does not affect the timer', () => {
    const { c } = mk();
    c.scramble();
    c.userMove(A('R')[0]); // t=0
    t = 2000;
    c.undo();
    t = 3000;
    expect(c.timerRunning).toBe(true);
    expect(c.elapsedMs()).toBe(3000);
    c.userMove(A('U')[0]); // não reinicia
    t = 4000;
    expect(c.elapsedMs()).toBe(4000);
  });

  it('stops the clock when the user solves the cube', () => {
    const { c } = mk();
    c.loadScrambled(A('R U'));
    t = 1000;
    c.userMove(A("U'")[0]); // inicia em t=1000
    t = 2000;
    c.userMove(A("R'")[0]); // resolve
    expect(c.isSolved).toBe(true);
    expect(c.timerRunning).toBe(false);
    expect(c.elapsedMs()).toBe(1000);
    t = 9000;
    expect(c.elapsedMs()).toBe(1000);
  });

  it('after a solve the timer stays frozen through undo and further moves', () => {
    const { c } = mk();
    c.loadScrambled(A('R U'));
    t = 1000;
    c.userMove(A("U'")[0]);
    t = 2000;
    c.userMove(A("R'")[0]); // resolve: congela em 1000
    t = 3000;
    c.undo();
    expect(c.isSolved).toBe(false);
    t = 4000;
    c.userMove(A('U')[0]);
    t = 9000;
    expect(c.timerRunning).toBe(false);
    expect(c.elapsedMs()).toBe(1000);
    expect(c.session.moveCount).toBe(2); // contador segue contando
    c.scramble();
    expect(c.elapsedMs()).toBe(0);
    c.userMove(A('R')[0]);
    t = 9500;
    expect(c.timerRunning).toBe(true);
  });

  it('reset and scramble clear the timer', () => {
    const { c } = mk();
    c.scramble();
    c.userMove(A('R')[0]);
    t = 800;
    c.reset();
    expect(c.elapsedMs()).toBe(0);
    expect(c.timerRunning).toBe(false);
    c.scramble();
    expect(c.elapsedMs()).toBe(0);
  });
});
