import { describe, it, expect, vi } from 'vitest';
import { parseAlgorithm, type Move } from '../src/cube/notation';
import { applyAlgorithm, createSolved, statesEqual, type CubeState } from '../src/cube/state';
import { Controller, type ControllerEvent, type ViewLike } from '../src/controller';

class FakeView implements ViewLike {
  state: CubeState = createSolved();
  pending: Move[] = [];
  enqueue(m: Move) {
    this.pending.push(m);
  }
  setState(s: CubeState) {
    this.pending = [];
    this.state = s;
  }
  setSpeed() {}
}

const mk = () => {
  const clock = { t: 1000 };
  const view = new FakeView();
  const ctl = new Controller(view, () => clock.t);
  const events: ControllerEvent[] = [];
  ctl.onEvent = (e) => events.push(e);
  return { clock, view, ctl, events };
};
const saved = applyAlgorithm(createSolved(), parseAlgorithm("R U F2 L'"));
const R: Move = { face: 'R', turns: 1 };

describe('Controller.restore ("Voltar à salva")', () => {
  it('mostra o cubo salvo na hora, com o contador salvo, sem Desfazer e com o timer zerado', () => {
    const { clock, view, ctl, events } = mk();
    ctl.loadScrambled(parseAlgorithm('D B'));
    ctl.userMove(R);
    clock.t += 5000;
    ctl.restore(saved, 12);
    expect(statesEqual(ctl.state, saved)).toBe(true);
    expect(view.state).toBe(ctl.session.state);
    expect(view.pending).toEqual([]);
    expect(ctl.moveCount).toBe(12);
    expect(ctl.canUndo).toBe(false);
    expect(ctl.timerStarted).toBe(false);
    expect(ctl.elapsedMs()).toBe(0);
    expect(events.at(-1)).toBe('restore');
  });
  it('arma o timer para a próxima jogada de face ou fatia, como depois de embaralhar', () => {
    const { clock, ctl } = mk();
    ctl.restore(saved, 0);
    ctl.userMove({ face: 'y', turns: 1 });
    expect(ctl.timerStarted).toBe(false);
    ctl.userMove({ face: 'M', turns: 1 });
    clock.t += 700;
    expect(ctl.elapsedMs()).toBe(700);
    expect(ctl.moveCount).toBe(2);
    ctl.undo();
    ctl.undo();
    expect(ctl.moveCount).toBe(0);
    expect(statesEqual(ctl.state, saved)).toBe(true);
  });
  it('encerra a aula (com o onExit dela), como Resetar', () => {
    const { ctl, view } = mk();
    const onExit = vi.fn();
    ctl.enterLesson(createSolved(), { onExit });
    ctl.inputLocked = true;
    ctl.restore(saved, 1);
    expect(onExit).toHaveBeenCalledTimes(1);
    expect(ctl.inLesson).toBe(false);
    expect(ctl.inputLocked).toBe(false);
    expect(statesEqual(view.state, saved)).toBe(true);
  });
});
