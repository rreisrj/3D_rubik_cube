import { describe, it, expect } from 'vitest';
import { parseAlgorithm, type Move } from '../src/cube/notation';
import { applyMove, createSolved, isSolved, statesEqual, type CubeState } from '../src/cube/state';
import { Controller, scrambleMoveMs, type ViewLike } from '../src/controller';

// Vista falsa: anima uma jogada por vez, como a real. `flush()` termina a fila.
class FakeView implements ViewLike {
  state: CubeState = createSolved();
  pending: Move[] = [];
  durations: (number | undefined)[] = [];
  setStates: CubeState[] = [];
  speed = 0;
  enqueue(m: Move, opts?: { durationMs?: number }) {
    this.pending.push({ ...m });
    this.durations.push(opts?.durationMs);
  }
  setState(s: CubeState) {
    this.setStates.push(s);
    this.pending = [];
    this.durations = [];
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

describe('Controller speed', () => {
  it('guarda a velocidade escolhida (padrão 280) e repassa à view', () => {
    const { view, c } = mk();
    expect(c.speedMs).toBe(280);
    c.setSpeed(600);
    expect(c.speedMs).toBe(600);
    expect(view.speed).toBe(600);
  });
});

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

  it('scramble mid-animation shows the solved cube and queues the scramble moves', () => {
    const { view, c } = mk();
    c.userMove(A('R')[0]);
    c.scramble();
    expect(view.setStates.length).toBe(1);
    expect(isSolved(view.setStates[0])).toBe(true);
    expect(view.pending.length).toBe(20);
    expect(isSolved(c.session.state)).toBe(false);
    expect(c.session.moveCount).toBe(0);
    view.flush();
    expect(statesEqual(view.state, c.session.state)).toBe(true);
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

describe('Controller animated scramble', () => {
  it('scrambleMoveMs scales with length and is clamped', () => {
    expect(scrambleMoveMs(1)).toBe(140);
    expect(scrambleMoveMs(100)).toBe(60);
    expect(scrambleMoveMs(20)).toBe(120);
    expect(scrambleMoveMs(0)).toBe(140);
  });

  it('setState(solved) once, then n enqueues with the scramble duration; model is final', () => {
    const { view, c } = mk();
    c.scramble(20);
    expect(view.setStates.length).toBe(1);
    expect(isSolved(view.setStates[0])).toBe(true);
    expect(view.pending.length).toBe(20);
    expect(view.durations.every((d) => d === scrambleMoveMs(20))).toBe(true);
    const applied = view.pending.reduce(applyMove, createSolved());
    expect(statesEqual(applied, c.state)).toBe(true);
    expect(c.session.history).toEqual([]);
  });

  it('a user move right after lands after the 20 scramble moves', () => {
    const { view, c } = mk();
    c.scramble(20);
    const before = c.state;
    c.userMove(A('R')[0]);
    expect(view.pending.length).toBe(21);
    expect(view.pending[20]).toEqual({ face: 'R', turns: 1 });
    expect(view.durations[20]).toBeUndefined();
    expect(statesEqual(c.state, applyMove(before, A('R')[0]))).toBe(true);
    view.flush();
    expect(statesEqual(view.state, c.state)).toBe(true);
  });

  it('reset during the scramble snaps the view to solved', () => {
    const { view, c } = mk();
    c.scramble(20);
    c.reset();
    expect(view.pending).toEqual([]);
    expect(isSolved(view.state)).toBe(true);
    expect(isSolved(c.state)).toBe(true);
  });

  it('timer stays armed through the scramble and starts at the first user move', () => {
    const { c } = mk();
    c.scramble(20);
    t = 5000;
    expect(c.timerStarted).toBe(false);
    expect(c.elapsedMs()).toBe(0);
    c.userMove(A('R')[0]);
    t = 5700;
    expect(c.timerRunning).toBe(true);
    expect(c.elapsedMs()).toBe(700);
  });

  it('whole-cube rotations after a scramble do not start the timer, but count as moves', () => {
    const { c } = mk();
    c.scramble(20);
    t = 5000;
    c.userMove(A('x')[0]);
    c.userMove(A('y')[0]);
    t = 6000;
    expect(c.timerStarted).toBe(false);
    expect(c.moveCount).toBe(2);
    c.userMove(A('R')[0]);
    expect(c.timerStarted).toBe(true);
  });

  it('loadScrambled stays instant', () => {
    const { view, c } = mk();
    c.loadScrambled(A('R U F'));
    expect(view.pending).toEqual([]);
    expect(view.setStates.length).toBe(1);
    expect(statesEqual(view.state, c.state)).toBe(true);
  });
});

describe('Controller undo animation', () => {
  it.each([['R'], ['M'], ['x'], ["M'"], ['y2']])('undo of %s enqueues the inverse', (alg) => {
    const { view, c } = mk();
    const m = A(alg)[0];
    c.userMove(m);
    view.flush();
    c.undo();
    expect(view.pending).toEqual([{ face: m.face, turns: m.turns === 2 ? 2 : m.turns === 1 ? 3 : 1 }]);
    view.flush();
    expect(isSolved(view.state)).toBe(true);
    expect(statesEqual(view.state, c.state)).toBe(true);
  });
});

describe('Controller events', () => {
  const collect = (c: Controller) => {
    const ev: string[] = [];
    c.onEvent = (e) => ev.push(e);
    return ev;
  };

  it('emits scramble, undo and reset', () => {
    const { c } = mk();
    const ev = collect(c);
    c.scramble();
    c.userMove(A('R')[0]);
    c.undo();
    c.reset();
    expect(ev).toEqual(['scramble', 'undo', 'reset']);
  });

  it('undo with empty history emits nothing', () => {
    const { c } = mk();
    const ev = collect(c);
    c.undo();
    expect(ev).toEqual([]);
  });

  it('emits solved when undoing a loadScrambled cube back to solved', () => {
    const { c } = mk();
    c.loadScrambled(A('R U'));
    c.userMove(A('F')[0]);
    c.userMove(A('B')[0]);
    const ev = collect(c);
    c.undo();
    c.undo();
    expect(ev).toEqual(['undo', 'undo']);
    c.userMove(A("U'")[0]);
    c.userMove(A("R'")[0]);
    expect(ev).toEqual(['undo', 'undo', 'solved']);
    c.undo();
    expect(ev).toEqual(['undo', 'undo', 'solved', 'undo']);
    c.userMove(A("R'")[0]);
    expect(ev.filter((e) => e === 'solved').length).toBe(2);
  });

  it('whole-cube rotation of a solved cube does not emit solved', () => {
    const { c } = mk();
    const ev = collect(c);
    c.userMove(A('x')[0]);
    c.userMove(A("y'")[0]);
    c.userMove(A('z2')[0]);
    expect(ev).toEqual([]);
  });
});

describe('Controller rotated cube: solved and timer', () => {
  it('solve by undoing, then x and M M\' keep isSolved; rotation does not touch the frozen timer', () => {
    const { c } = mk();
    c.loadScrambled(A("R U F' L2"));
    t = 1000;
    c.userMove(A('D')[0]); // inicia o timer em t=1000
    c.undo();
    t = 3000;
    for (const m of A("L2 F U' R'")) c.userMove(m); // resolve por jogadas inversas
    expect(c.isSolved).toBe(true);
    expect(c.timerRunning).toBe(false);
    const frozen = c.elapsedMs();
    expect(frozen).toBe(2000);
    c.userMove(A('x')[0]);
    expect(c.isSolved).toBe(true);
    c.userMove(A('M')[0]);
    c.userMove(A("M'")[0]);
    expect(c.isSolved).toBe(true);
    t = 9000;
    expect(c.timerRunning).toBe(false);
    expect(c.elapsedMs()).toBe(frozen);
  });

  it('solved by undoing: x then M M\' on the solved cube stay solved', () => {
    const { view, c } = mk();
    c.loadScrambled(A('R U'));
    c.userMove(A('F')[0]);
    c.undo();
    c.userMove(A("U'")[0]);
    c.userMove(A("R'")[0]);
    expect(c.isSolved).toBe(true);
    c.userMove(A('x')[0]);
    expect(c.isSolved).toBe(true);
    c.userMove(A('M')[0]);
    c.userMove(A("M'")[0]);
    expect(c.isSolved).toBe(true);
    view.flush();
    expect(statesEqual(view.state, c.state)).toBe(true);
  });

  it('solved but rotated by y: isSolved is true (HUD getter agrees with the model)', () => {
    const { c } = mk();
    c.userMove(A('y')[0]);
    expect(isSolved(c.session.state)).toBe(true);
    expect(c.isSolved).toBe(true);
  });
});
