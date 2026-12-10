import { describe, it, expect, vi } from 'vitest';
import { parseAlgorithm, type Move } from '../src/cube/notation';
import { applyAlgorithm, applyMove, createSolved, statesEqual, type CubeState } from '../src/cube/state';
import { Controller, type ViewLike } from '../src/controller';
import { FACIL } from '../src/methods/facil';
import { exemploDoPasso } from '../src/methods/exemplo';
import { ExampleRunner } from '../src/practice/exampleRunner';
import type { DemoStatus } from '../src/practice/demoPlayer';

/** Vista falsa: guarda o estado mostrado e a fila; `finishOne()` termina a jogada em curso e avisa os ouvintes. */
class FakeView implements ViewLike {
  state: CubeState = createSolved();
  pending: { m: Move; ms?: number }[] = [];
  enqueued: { m: Move; ms?: number }[] = [];
  setStates: CubeState[] = [];
  readonly listeners = new Set<(m: Move) => void>();
  enqueue(m: Move, opts?: { durationMs?: number }) {
    const p = { m: { ...m }, ms: opts?.durationMs };
    this.pending.push(p);
    this.enqueued.push(p);
  }
  setState(s: CubeState) {
    this.pending = [];
    this.state = s;
    this.setStates.push(s);
  }
  setSpeed() {}
  resetCamera() {}
  addMoveListener(fn: (m: Move) => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }
  finishOne() {
    const p = this.pending.shift();
    if (!p) return;
    this.state = applyMove(this.state, p.m);
    for (const fn of [...this.listeners]) fn(p.m);
  }
}

const STEP = FACIL.passos[0]; // Cruz branca: solução de 3 jogadas
const STEP2 = FACIL.passos[3]; // Cruz amarela: 6 jogadas

let t = 0;
function mk() {
  t = 1000;
  const view = new FakeView();
  const ctl = new Controller(view, () => t);
  const runner = new ExampleRunner(ctl, {
    onMoveDone: (fn) => view.addMoveListener(fn),
    durationMs: 750,
  });
  return { view, ctl, runner };
}

/** Termina todas as jogadas que o exemplo for enfileirando. */
function playAll(view: FakeView) {
  for (let i = 0; i < 50 && view.pending.length > 0; i++) {
    t += 750;
    view.finishOne();
  }
}

describe('ExampleRunner ("Ver exemplo")', () => {
  it('toca o exemplo num cubo de aula e, ao sair, o cubo do usuário volta intocado (estado, jogadas, cronômetro)', () => {
    const { view, ctl, runner } = mk();
    ctl.loadScrambled(parseAlgorithm("R U F2 L' D B"));
    ctl.userMove({ face: 'R', turns: 1 }); // arma e inicia o cronômetro
    t += 5000;
    const before = ctl.session.state;
    const count = ctl.moveCount;
    const elapsed = ctl.elapsedMs();
    view.setStates = [];
    view.enqueued = [];

    const { preparo, solucao } = exemploDoPasso(STEP);
    runner.start(STEP);
    expect(ctl.inLesson).toBe(true);
    expect(ctl.inputLocked).toBe(true);
    expect(statesEqual(view.setStates[0], applyAlgorithm(createSolved(), preparo))).toBe(true);

    playAll(view);
    expect(view.enqueued.map((p) => p.m)).toEqual(solucao);
    expect(view.enqueued.every((p) => p.ms === 750)).toBe(true);
    runner.stop();
    expect(ctl.inLesson).toBe(false);
    expect(ctl.inputLocked).toBe(false);
    expect(ctl.session.state).toBe(before);
    expect(ctl.moveCount).toBe(count);
    expect(ctl.elapsedMs()).toBe(elapsed); // o tempo da aula não conta
    expect(view.state).toBe(before);
  });

  it('o usuário não mexe no cubo durante o exemplo (entrada travada)', () => {
    const { view, ctl, runner } = mk();
    runner.start(STEP);
    ctl.userMove({ face: 'U', turns: 1 });
    ctl.undo();
    expect(view.enqueued.map((p) => p.m)).toEqual(exemploDoPasso(STEP).solucao.slice(0, 1));
    expect(ctl.moveCount).toBe(0);
  });

  it('avisa o progresso (índice e status) e chama onExit uma vez ao terminar', () => {
    const { view, runner } = mk();
    const progress: [number, DemoStatus][] = [];
    const onExit = vi.fn();
    runner.start(STEP, { onExit, onProgress: (i, s) => progress.push([i, s]) });
    playAll(view);
    runner.stop();
    expect(progress[0]).toEqual([0, 'playing']);
    expect(progress.some(([, s]) => s === 'done')).toBe(true);
    expect(progress.filter(([, s]) => s === 'playing').map(([i]) => i)).toEqual([0, 1, 2]);
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('start com uma aula em curso chama o onExit dela exatamente uma vez antes de começar', () => {
    const { ctl, view, runner } = mk();
    const order: string[] = [];
    ctl.enterLesson(applyAlgorithm(createSolved(), parseAlgorithm('R')), { onExit: () => order.push('aula') });
    view.setStates = [];
    runner.start(STEP, { onExit: () => order.push('exemplo') });
    expect(order).toEqual(['aula']);
    // a vista passou pelo cubo livre (exitLesson) e então pelo preparo
    expect(view.setStates).toHaveLength(2);
    expect(statesEqual(view.setStates[1], applyAlgorithm(createSolved(), exemploDoPasso(STEP).preparo))).toBe(true);
    expect(ctl.inLesson).toBe(true);
  });

  it('ao terminar, o cubo do exemplo fica na tela, sem temporizador, até o usuário sair', () => {
    vi.useFakeTimers();
    try {
      const { ctl, view, runner } = mk();
      const onExit = vi.fn();
      runner.start(STEP, { onExit });
      playAll(view);
      const shown = view.state;
      const n = view.setStates.length;
      vi.advanceTimersByTime(60_000);
      expect(vi.getTimerCount()).toBe(0);
      expect(ctl.inLesson).toBe(true);
      expect(ctl.inputLocked).toBe(true);
      expect(runner.active).toBe(true);
      expect(view.state).toBe(shown);
      expect(view.setStates).toHaveLength(n);
      expect(onExit).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('o toque no cubo (gancho da aula) volta ao cubo do usuário, depois de terminar ou no meio', () => {
    for (const finish of [true, false]) {
      const { ctl, view, runner } = mk();
      const onExit = vi.fn();
      expect(ctl.cubeTap).toBeNull();
      runner.start(STEP2, { onExit });
      if (finish) playAll(view);
      else view.finishOne();
      const tap = ctl.cubeTap;
      expect(tap).not.toBeNull();
      tap!();
      expect(ctl.inLesson).toBe(false);
      expect(ctl.cubeTap).toBeNull();
      expect(runner.active).toBe(false);
      expect(onExit).toHaveBeenCalledTimes(1);
      expect(view.state).toBe(ctl.session.state);
    }
  });

  it('outras aulas não têm toque no cubo', () => {
    const { ctl } = mk();
    ctl.enterLesson(createSolved(), { onMove: () => {} });
    expect(ctl.cubeTap).toBeNull();
  });

  it('stop() no meio sai da aula', () => {
    const { ctl, view, runner } = mk();
    const onExit = vi.fn();
    runner.start(STEP2, { onExit });
    view.finishOne();
    runner.stop();
    expect(ctl.inLesson).toBe(false);
    expect(onExit).toHaveBeenCalledTimes(1);
    view.finishOne(); // callbacks atrasados não tocam nada
    expect(view.pending).toHaveLength(0);
  });

  it('pause() deixa o movimento em curso terminar e não enfileira o próximo; resume() continua', () => {
    const { view, runner } = mk();
    const progress: DemoStatus[] = [];
    runner.start(STEP2, { onProgress: (_i, s) => progress.push(s) });
    runner.pause();
    view.finishOne();
    expect(view.pending).toHaveLength(0);
    expect(progress.at(-1)).toBe('paused');
    runner.resume();
    expect(view.pending).toHaveLength(1);
    expect(progress.at(-1)).toBe('playing');
  });

  it('sair por fora (embaralhar durante o exemplo) limpa o exemplo sem sair de novo', () => {
    const { ctl, view, runner } = mk();
    const onExit = vi.fn();
    runner.start(STEP, { onExit });
    ctl.scramble(5);
    expect(onExit).toHaveBeenCalledTimes(1);
    view.pending = [];
    for (const fn of view.listeners) fn({ face: 'R', turns: 1 });
    expect(ctl.inLesson).toBe(false);
  });

  it('start duas vezes seguidas não duplica a saída', () => {
    const { ctl, view, runner } = mk();
    const exit1 = vi.fn();
    const exit2 = vi.fn();
    runner.start(STEP, { onExit: exit1 });
    view.finishOne();
    view.enqueued = [];
    runner.start(STEP2, { onExit: exit2 });
    expect(exit1).toHaveBeenCalledTimes(1);
    expect(exit2).not.toHaveBeenCalled();
    playAll(view);
    expect(view.enqueued.map((p) => p.m)).toEqual(exemploDoPasso(STEP2).solucao);
    runner.stop();
    expect(ctl.inLesson).toBe(false);
    expect(exit1).toHaveBeenCalledTimes(1);
    expect(exit2).toHaveBeenCalledTimes(1);
  });

  it('dispose() cancela o ouvinte (e sai do exemplo em curso)', () => {
    const { ctl, view, runner } = mk();
    runner.start(STEP);
    playAll(view);
    expect(view.listeners.size).toBe(1);
    runner.dispose();
    expect(view.listeners.size).toBe(0);
    expect(ctl.inLesson).toBe(false);
  });

  it('o ouvinte de fim de jogada é registrado uma vez só, por mais exemplos que toque', () => {
    const { view, runner } = mk();
    runner.start(STEP);
    runner.start(STEP2);
    playAll(view);
    runner.start(STEP);
    expect(view.listeners.size).toBe(1);
  });
});
