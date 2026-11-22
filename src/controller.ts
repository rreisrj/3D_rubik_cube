import type { Move } from './cube/notation';
import { invertAlgorithm } from './cube/notation';
import { isSolved, type CubeState } from './cube/state';
import { Session } from './session';

/** Parte da CubeView usada pelo controlador (permite testar com um falso). */
export interface ViewLike {
  enqueue(m: Move): void;
  setState(s: CubeState): void;
  setSpeed(ms: number): void;
}

/**
 * Liga Session (modelo) e vista 3D.
 * - O modelo avança de forma síncrona a cada jogada; a vista anima a mesma jogada numa fila.
 *   A planificação 2D lê `session.state`, então mostra o estado final já durante a animação;
 *   quando a fila esvazia, a vista 3D é igual ao modelo.
 * - Desfazer aplica a inversa no modelo E a anima na vista.
 * - Resetar/embaralhar descartam a fila e fixam o estado final (`view.setState`).
 *   Embaralhar é INSTANTÂNEO (sem animação): 20 giros animados atrasariam o início do jogo.
 * - Timer: armado ao embaralhar, inicia na 1ª jogada do usuário, para ao resolver.
 *   Desfazer não o afeta. Depois de resolver, o timer fica PARADO e congelado no tempo da
 *   resolução até o próximo embaralhar/resetar: desfazer ou novas jogadas não o reiniciam
 *   (o contador de jogadas continua contando). Fica aqui (com relógio injetável), não na Session.
 */
export class Controller {
  readonly session = new Session();
  onChange: () => void = () => {};

  private armed = false;
  private startedAt: number | null = null;
  private stoppedAt: number | null = null;

  constructor(
    private readonly view: ViewLike,
    private readonly now: () => number = () => performance.now(),
  ) {}

  get isSolved(): boolean {
    return isSolved(this.session.state);
  }

  /** Já iniciou desde o último embaralhar (rodando ou congelado). */
  get timerStarted(): boolean {
    return this.startedAt !== null;
  }

  get timerRunning(): boolean {
    return this.startedAt !== null && this.stoppedAt === null;
  }

  elapsedMs(): number {
    if (this.startedAt === null) return 0;
    return (this.stoppedAt ?? this.now()) - this.startedAt;
  }

  userMove(m: Move): void {
    if (this.armed && this.startedAt === null) this.startedAt = this.now();
    this.session.apply(m);
    this.view.enqueue(m);
    this.afterChange();
  }

  undo(): void {
    const m = this.session.undo();
    if (!m) return;
    this.view.enqueue(invertAlgorithm([m])[0]);
    this.afterChange();
  }

  reset(): void {
    this.session.reset();
    this.clearTimer(false);
    this.view.setState(this.session.state);
    this.onChange();
  }

  scramble(n = 20): void {
    this.session.scramble(n);
    this.afterScramble();
  }

  /** Embaralha com uma sequência dada (testes e depuração). */
  loadScrambled(moves: Move[]): void {
    this.session.loadScramble(moves);
    this.afterScramble();
  }

  setSpeed(ms: number): void {
    this.view.setSpeed(ms);
  }

  private afterScramble(): void {
    this.clearTimer(true);
    this.view.setState(this.session.state);
    this.onChange();
  }

  private clearTimer(armed: boolean): void {
    this.armed = armed;
    this.startedAt = null;
    this.stoppedAt = null;
  }

  private afterChange(): void {
    if (this.timerRunning && this.isSolved) this.stoppedAt = this.now();
    this.onChange();
  }
}
