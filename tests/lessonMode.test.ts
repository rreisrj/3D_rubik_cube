import { describe, it, expect } from 'vitest';
import { parseAlgorithm, type Move } from '../src/cube/notation';
import { applyAlgorithm, applyMove, createSolved, isSolved, statesEqual, type CubeState } from '../src/cube/state';
import { Controller, type ViewLike } from '../src/controller';

class FakeView implements ViewLike {
  state: CubeState = createSolved();
  pending: { m: Move; ms?: number }[] = [];
  enqueue(m: Move, opts?: { durationMs?: number }) {
    this.pending.push({ m: { ...m }, ms: opts?.durationMs });
  }
  setState(s: CubeState) {
    this.pending = [];
    this.state = s;
  }
  setSpeed() {}
  cameraResets = 0;
  resetCamera() {
    this.cameraResets++;
  }
  flush() {
    for (const p of this.pending) this.state = applyMove(this.state, p.m);
    this.pending = [];
  }
}

let t = 0;
const mk = () => {
  t = 0;
  const view = new FakeView();
  const c = new Controller(view, () => t);
  return { view, c };
};
const A = (x: string) => parseAlgorithm(x);
const M = (x: string) => A(x)[0];
const setup = (x: string) => applyAlgorithm(createSolved(), A(x));

describe('Controller lesson mode (Demonstrar/Praticar/Decorar)', () => {
  it('enterLesson puts the camera back in the default view (notation is absolute: green front, yellow up)', () => {
    const { view, c } = mk();
    expect(view.cameraResets).toBe(0);
    c.enterLesson(setup('R'));
    expect(view.cameraResets).toBe(1);
    c.enterLesson(setup('U')); // trocar de aula (Repetir, Próximo) também
    expect(view.cameraResets).toBe(2);
    c.exitLesson();
    c.userMove(M('R'));
    expect(view.cameraResets).toBe(2); // fora de aula a câmera é do usuário
  });

  it('enterLesson shows the given state without counting moves or arming the timer', () => {
    const { view, c } = mk();
    c.loadScrambled(A('R U F'));
    c.userMove(M('L'));
    const start = setup("R U R' U'");
    c.enterLesson(start);
    expect(c.inLesson).toBe(true);
    expect(statesEqual(view.state, start)).toBe(true);
    expect(statesEqual(c.state, start)).toBe(true);
    expect(c.moveCount).toBe(1); // contador da partida livre, intocado
    expect(view.pending).toEqual([]);
  });

  it('moves in a lesson go to the lesson cube, not to the free session counter or timer', () => {
    const { view, c } = mk();
    c.scramble(); // timer armado
    const free = c.session.state;
    c.enterLesson(setup('R'));
    t = 1000;
    c.userMove(M("R'"));
    expect(isSolved(c.state)).toBe(true);
    expect(view.pending).toEqual([{ m: M("R'"), ms: undefined }]);
    expect(c.moveCount).toBe(0);
    expect(c.timerStarted).toBe(false);
    expect(statesEqual(c.session.state, free)).toBe(true);
  });

  it('exitLesson restores the free cube (state, counter, undo) exactly', () => {
    const { view, c } = mk();
    c.loadScrambled(A('R U'));
    c.userMove(M('F'));
    const before = c.session.state;
    c.enterLesson(setup('L'));
    c.userMove(M("L'"));
    c.exitLesson();
    expect(c.inLesson).toBe(false);
    expect(statesEqual(view.state, before)).toBe(true);
    expect(statesEqual(c.state, before)).toBe(true);
    expect(c.moveCount).toBe(1);
    expect(c.canUndo).toBe(true);
    c.undo();
    expect(c.moveCount).toBe(0);
  });

  it('a running timer is frozen during the lesson and resumes after it', () => {
    const { c } = mk();
    c.scramble();
    c.userMove(M('R')); // inicia em t=0
    t = 2000;
    c.enterLesson(createSolved());
    expect(c.timerRunning).toBe(false);
    t = 10_000;
    expect(c.elapsedMs()).toBe(2000);
    c.exitLesson();
    expect(c.timerRunning).toBe(true);
    expect(c.elapsedMs()).toBe(2000);
    t = 10_500;
    expect(c.elapsedMs()).toBe(2500);
  });

  it('solving the lesson cube does not stop the free timer', () => {
    const { c } = mk();
    c.scramble();
    c.userMove(M('R'));
    c.enterLesson(setup('U'));
    c.userMove(M("U'")); // resolve o cubo da aula
    c.exitLesson();
    t = 700;
    expect(c.timerRunning).toBe(true);
    expect(c.elapsedMs()).toBe(700);
  });

  it('hooks: onMove for each user move, onUndo for each undone move', () => {
    const { c } = mk();
    const log: string[] = [];
    c.enterLesson(createSolved(), {
      onMove: (m) => log.push('move ' + m.face + m.turns),
      onUndo: (m) => log.push('undo ' + m.face + m.turns),
    });
    c.userMove(M('R'));
    c.userMove(M('U2'));
    c.undo();
    expect(log).toEqual(['move R1', 'move U2', 'undo U2']);
  });

  it('a hook may undo the move it just received (auto-revert of a wrong move)', () => {
    const { view, c } = mk();
    const undone: Move[] = [];
    c.enterLesson(createSolved(), {
      onMove: () => c.undo(),
      onUndo: (m) => undone.push(m),
    });
    c.userMove(M('F'));
    expect(undone).toEqual([M('F')]);
    expect(isSolved(c.state)).toBe(true);
    expect(view.pending.map((p) => p.m)).toEqual([M('F'), M("F'")]); // anima ida e volta
    expect(c.canUndo).toBe(false);
  });

  it('lessonMove animates with a given duration and does not call hooks', () => {
    const { view, c } = mk();
    let calls = 0;
    c.enterLesson(createSolved(), { onMove: () => calls++ });
    c.lessonMove(M('R'), 700);
    expect(view.pending).toEqual([{ m: M('R'), ms: 700 }]);
    expect(statesEqual(c.state, setup('R'))).toBe(true);
    expect(calls).toBe(0);
  });

  it('lessonMove (demo) moves are not undoable: after the demo, Desfazer has nothing to undo', () => {
    const { view, c } = mk();
    c.enterLesson(createSolved());
    c.lessonMove(M('R'), 500);
    c.lessonMove(M('U'), 500);
    expect(c.canUndo).toBe(false);
    c.undo();
    expect(view.pending.map((p) => p.m)).toEqual([M('R'), M('U')]);
    expect(statesEqual(c.state, setup('R U'))).toBe(true);
  });

  it('lessonMove outside a lesson is ignored', () => {
    const { view, c } = mk();
    c.lessonMove(M('R'), 700);
    expect(view.pending).toEqual([]);
    expect(isSolved(c.state)).toBe(true);
  });

  it('locked input ignores user moves and undo (demo playing)', () => {
    const { view, c } = mk();
    c.enterLesson(createSolved());
    c.lessonMove(M('R'), 500);
    c.inputLocked = true;
    c.userMove(M('U'));
    c.undo();
    expect(view.pending.map((p) => p.m)).toEqual([M('R')]);
    expect(c.canUndo).toBe(false);
    expect(statesEqual(c.state, setup('R'))).toBe(true);
  });

  it('exitLesson unlocks input and calls onExit once', () => {
    const { c } = mk();
    let exits = 0;
    c.enterLesson(createSolved(), { onExit: () => exits++ });
    c.inputLocked = true;
    c.exitLesson();
    c.exitLesson(); // fora da aula: nada
    expect(exits).toBe(1);
    expect(c.inputLocked).toBe(false);
    c.userMove(M('R'));
    expect(c.moveCount).toBe(1);
  });

  it('entering a new lesson while in one keeps the free cube and replaces state and hooks', () => {
    const { view, c } = mk();
    c.loadScrambled(A('B'));
    const free = c.session.state;
    let first = 0;
    c.enterLesson(setup('R'), { onMove: () => first++ });
    c.enterLesson(setup('U'));
    expect(statesEqual(view.state, setup('U'))).toBe(true);
    c.userMove(M("U'"));
    expect(first).toBe(0);
    c.exitLesson();
    expect(statesEqual(c.state, free)).toBe(true);
  });

  it('scramble or reset during a lesson leaves the lesson first (onExit) and then acts on the free cube', () => {
    const { c } = mk();
    let exits = 0;
    c.enterLesson(setup('R'), { onExit: () => exits++ });
    c.scramble();
    expect(c.inLesson).toBe(false);
    expect(exits).toBe(1);
    expect(isSolved(c.state)).toBe(false);
    c.enterLesson(setup('R'), { onExit: () => exits++ });
    c.reset();
    expect(exits).toBe(2);
    expect(isSolved(c.state)).toBe(true);
  });

  it('subscribe: several listeners are notified, and can unsubscribe', () => {
    const { c } = mk();
    let a = 0;
    let b = 0;
    const offA = c.subscribe(() => a++);
    c.subscribe(() => b++);
    c.userMove(M('R'));
    c.enterLesson(createSolved());
    c.exitLesson();
    offA();
    c.undo();
    expect(a).toBe(3);
    expect(b).toBe(4);
  });
});
