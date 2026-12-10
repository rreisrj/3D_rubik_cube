import type { Move } from '../cube/notation';
import { applyAlgorithm, createSolved } from '../cube/state';
import type { Controller } from '../controller';
import { exemploDoPasso } from '../methods/exemplo';
import type { StepDef } from '../methods/types';
import { DemoPlayer, type DemoStatus } from './demoPlayer';

export interface ExampleRunnerDeps {
  /** Registra um ouvinte de fim de animação (a CubeView real: `view.addMoveListener`); devolve o cancelamento. */
  onMoveDone: (fn: (m: Move) => void) => () => void;
  /** Duração (ms) de cada giro do exemplo. Padrão: 750 (a mesma do Demonstrar). */
  durationMs?: number;
}

export interface ExampleHooks {
  /** O exemplo saiu da aula (`stop`, toque no cubo, ou embaralhar/resetar/restaurar/outra atividade). */
  onExit?(): void;
  /** Mudou o movimento atual ou o status (`index` = movimento a destacar; -1 se terminou/parou). */
  onProgress?(index: number, status: DemoStatus): void;
}

interface Run {
  player: DemoPlayer;
  hooks: ExampleHooks;
}

/**
 * "Ver exemplo": toca a solução de um passo num cubo de aula (modo aula do Controller). Ao terminar, o cubo
 * do exemplo fica na tela até o usuário sair (toque no cubo, `stop`, ou o que encerra aulas); aí volta o cubo
 * do usuário, intocado (estado, jogadas, cronômetro).
 * `start` encerra antes qualquer aula em curso pelo caminho normal (`exitLesson`, com o `onExit` dela).
 * Um exemplo por vez; não marca o passo como feito.
 */
export class ExampleRunner {
  private run: Run | null = null;
  private unlisten: (() => void) | null = null;
  private readonly durationMs: number;

  constructor(
    private readonly ctl: Controller,
    private readonly deps: ExampleRunnerDeps,
  ) {
    this.durationMs = deps.durationMs ?? 750;
  }

  get active(): boolean {
    return this.run !== null;
  }

  /** Movimentos e status do exemplo em curso (para o painel desenhar a notação). */
  get player(): DemoPlayer | null {
    return this.run?.player ?? null;
  }

  start(step: StepDef, hooks: ExampleHooks = {}): void {
    // sai da aula em curso (um exemplo anterior também) pelo caminho normal, com o onExit dela
    this.ctl.exitLesson();
    const { preparo, solucao } = exemploDoPasso(step);
    this.unlisten ??= this.deps.onMoveDone(() => this.moveDone());
    const player = new DemoPlayer(solucao, (m, i) => {
      this.ctl.lessonMove(m, this.durationMs);
      hooks.onProgress?.(i, 'playing');
    });
    const run: Run = { player, hooks };
    this.run = run;
    this.ctl.enterLesson(applyAlgorithm(createSolved(), preparo), {
      onExit: () => this.exited(run),
      onCubeTap: () => this.stop(),
    });
    this.ctl.inputLocked = true;
    run.player.play();
  }

  pause(): void {
    const run = this.run;
    if (!run || run.player.status !== 'playing') return;
    run.player.pause();
    this.progress(run);
  }

  resume(): void {
    const run = this.run;
    if (!run || run.player.status !== 'paused') return;
    run.player.play(); // enfileira a próxima já se a em curso terminou durante a pausa
    this.progress(run);
  }

  /** Sai do exemplo agora (volta ao cubo do usuário). */
  stop(): void {
    if (this.run) this.ctl.exitLesson(); // o onExit da aula limpa o resto
  }

  /** Sai do exemplo em curso e cancela o ouvinte. */
  dispose(): void {
    this.stop();
    this.unlisten?.();
    this.unlisten = null;
  }

  private moveDone(): void {
    const run = this.run;
    if (!run || run.player.status === 'done') return;
    run.player.moveDone();
    const status = run.player.status as DemoStatus; // moveDone muda o status
    if (status === 'done' || status === 'paused') this.progress(run);
  }

  /** onExit da aula do exemplo: roda uma vez por exemplo, venha a saída de onde vier. */
  private exited(run: Run): void {
    run.player.stop();
    if (this.run === run) this.run = null;
    run.hooks.onExit?.();
  }

  private progress(run: Run): void {
    run.hooks.onProgress?.(run.player.current, run.player.status);
  }
}
