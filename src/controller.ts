import type { Move } from './cube/notation';
import { invertAlgorithm } from './cube/notation';
import { applyMove, createSolved, isSolved, type CubeState } from './cube/state';
import { Session } from './session';

/** Parte da CubeView usada pelo controlador (permite testar com um falso). */
export interface ViewLike {
  enqueue(m: Move, opts?: { durationMs?: number }): void;
  setState(s: CubeState): void;
  setSpeed(ms: number): void;
  /** Volta a câmera à vista padrão (verde na frente, amarelo em cima). Opcional nos falsos. */
  resetCamera?(): void;
}

/** Duração (ms) de cada giro do embaralhar animado: ~2,4 s no total, entre 60 e 140 ms por giro. */
export function scrambleMoveMs(n: number): number {
  return Math.max(60, Math.min(140, Math.round(2400 / Math.max(1, n))));
}

export type ControllerEvent = 'scramble' | 'undo' | 'reset' | 'restore' | 'solved' | 'lesson';

/** Ganchos de uma aula (Demonstrar/Praticar/Decorar). */
export interface LessonHooks {
  /** Jogada do usuário no cubo da aula (já aplicada e animada). Pode chamar `undo()` para revertê-la. */
  onMove?(m: Move): void;
  /** Jogada desfeita no cubo da aula (pelo usuário ou por `onMove`). */
  onUndo?(m: Move): void;
  /** A aula terminou (`exitLesson`, ou embaralhar/resetar/restaurar durante a aula). */
  onExit?(): void;
  /** Toque (sem arrasto) no cubo da aula travada. Com ele, o arrasto sobre o cubo gira a câmera. */
  onCubeTap?(): void;
}

interface Lesson {
  session: Session;
  hooks: LessonHooks;
  /** Instante em que a aula começou (o timer livre fica congelado a partir daqui). */
  startedAt: number;
}

/**
 * Liga Session (modelo) e vista 3D.
 * - O modelo avança de forma síncrona a cada jogada; a vista anima a mesma jogada numa fila.
 *   A planificação 2D lê `state`, então mostra o estado final já durante a animação;
 *   quando a fila esvazia, a vista 3D é igual ao modelo.
 * - Desfazer aplica a inversa no modelo E a anima na vista.
 * - Resetar descarta a fila e fixa o resolvido (`view.setState`). Embaralhar mostra o resolvido e enfileira os
 *   giros do embaralhamento (`scrambleMoveMs`); o modelo já fica no estado final e jogadas do usuário entram depois na fila.
 *   `loadScrambled` continua instantâneo (testes e depuração).
 * - Timer: armado ao embaralhar, inicia na 1ª jogada do usuário, para ao resolver.
 *   Desfazer não o afeta. Depois de resolver, o timer fica PARADO e congelado no tempo da
 *   resolução até o próximo embaralhar/resetar: desfazer ou novas jogadas não o reiniciam
 *   (o contador de jogadas continua contando). Fica aqui (com relógio injetável), não na Session.
 *
 * MODO AULA (Demonstrar, Praticar, Decorar): `enterLesson(start)` mostra um cubo separado
 * (`lesson.session`) e deixa a partida livre (`session`) INTOCADA: as jogadas da aula não contam no
 * contador, não armam nem param o timer, e um timer em curso fica congelado durante a aula.
 * `exitLesson()` volta a mostrar o cubo livre exatamente como estava. Embaralhar/resetar/restaurar durante a
 * aula saem dela antes. `inputLocked` ignora jogadas e desfazer do usuário (usado enquanto a demonstração toca);
 * `lessonMove` é a entrada do player da demonstração (anima com duração própria, sem ganchos).
 */
export class Controller {
  readonly session = new Session();
  onChange: () => void = () => {};
  /** Eventos de jogo (som/efeitos): embaralhar, desfazer, resetar e resolver (fora de aula). */
  onEvent: (e: ControllerEvent) => void = () => {};
  /** Ignora jogadas e desfazer do usuário (só vale durante uma aula). */
  inputLocked = false;

  private armed = false;
  private startedAt: number | null = null;
  private stoppedAt: number | null = null;
  private lesson: Lesson | null = null;
  private wasSolved = true;
  private speed = 280;
  private readonly listeners = new Set<() => void>();

  constructor(
    private readonly view: ViewLike,
    private readonly now: () => number = () => performance.now(),
  ) {}

  /** Estado do cubo mostrado (o da aula, durante uma aula). */
  get state(): CubeState {
    return this.active.state;
  }

  get inLesson(): boolean {
    return this.lesson !== null;
  }

  /** Função de toque no cubo da aula atual (mesma referência enquanto a aula não muda), ou null. */
  get cubeTap(): (() => void) | null {
    return this.lesson?.hooks.onCubeTap ?? null;
  }

  /** Contador de jogadas da partida livre (a aula não conta). */
  get moveCount(): number {
    return this.session.moveCount;
  }

  /** Há jogada para desfazer no cubo mostrado (e a entrada não está travada). */
  get canUndo(): boolean {
    if (this.lesson && this.inputLocked) return false;
    return this.active.history.length > 0;
  }

  /** Cubo livre resolvido. */
  get isSolved(): boolean {
    return isSolved(this.session.state);
  }

  /** Já iniciou desde o último embaralhar (rodando ou congelado). */
  get timerStarted(): boolean {
    return this.startedAt !== null;
  }

  get timerRunning(): boolean {
    return this.startedAt !== null && this.stoppedAt === null && this.lesson === null;
  }

  elapsedMs(): number {
    if (this.startedAt === null) return 0;
    if (this.stoppedAt !== null) return this.stoppedAt - this.startedAt;
    return (this.lesson ? this.lesson.startedAt : this.now()) - this.startedAt;
  }

  /** Vários ouvintes de mudança (além de `onChange`). Devolve a função que cancela. */
  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  userMove(m: Move): void {
    const lesson = this.lesson;
    if (lesson) {
      if (this.inputLocked) return;
      lesson.session.apply(m);
      this.view.enqueue(m);
      lesson.hooks.onMove?.(m);
      this.emit();
      return;
    }
    // girar o cubo inteiro (x/y/z) é só inspecionar: não liga o relógio
    if (this.armed && this.startedAt === null && !'xyz'.includes(m.face)) this.startedAt = this.now();
    this.session.apply(m);
    this.view.enqueue(m);
    this.afterChange();
  }

  undo(): void {
    const lesson = this.lesson;
    if (lesson && this.inputLocked) return;
    const m = this.active.undo();
    if (!m) return;
    this.view.enqueue(invertAlgorithm([m])[0]);
    if (lesson) {
      lesson.hooks.onUndo?.(m);
      this.emit();
    } else {
      this.afterChange();
      this.onEvent('undo');
    }
  }

  reset(): void {
    this.leaveLessonSilently();
    this.session.reset();
    this.clearTimer(false);
    this.view.setState(this.session.state);
    this.wasSolved = true;
    this.emit();
    this.onEvent('reset');
  }

  /**
   * Volta à posição salva: cubo e contador instantâneos, Desfazer vazio, timer zerado e armado como depois de
   * embaralhar.
   */
  restore(state: CubeState, moveCount: number): void {
    this.leaveLessonSilently();
    this.session.load(state, moveCount);
    this.clearTimer(true);
    this.view.setState(this.session.state);
    this.wasSolved = isSolved(this.session.state);
    this.emit();
    this.onEvent('restore');
  }

  scramble(n = 20): void {
    this.leaveLessonSilently();
    const moves = this.session.scramble(n); // o modelo já fica no estado final
    this.clearTimer(true);
    this.view.setState(createSolved());
    const durationMs = scrambleMoveMs(n);
    for (const m of moves) this.view.enqueue(m, { durationMs });
    this.wasSolved = isSolved(this.session.state);
    this.emit();
    this.onEvent('scramble');
  }

  /** Embaralha com uma sequência dada (testes e depuração). */
  loadScrambled(moves: Move[]): void {
    this.leaveLessonSilently();
    this.session.loadScramble(moves);
    this.afterScramble();
  }

  /**
   * Entra (ou troca de) aula mostrando `start`, sem animação. A partida livre fica intocada.
   * Trocar de aula não chama o `onExit` da anterior (quem troca é o próprio painel).
   * Volta a câmera para a vista padrão (a notação da aula é absoluta).
   */
  enterLesson(start: CubeState, hooks: LessonHooks = {}): void {
    const s = new Session();
    s.state = start;
    this.inputLocked = false;
    this.lesson = { session: s, hooks, startedAt: this.lesson?.startedAt ?? this.now() };
    this.view.setState(start);
    // a notação é absoluta: sem isto, depois de orbitar o "R" destacado gira uma face que o aluno vê de lado
    this.view.resetCamera?.();
    this.emit();
    this.onEvent('lesson');
  }

  /** Troca os ganchos da aula atual (sem mexer no cubo). */
  setLessonHooks(hooks: LessonHooks): void {
    if (this.lesson) this.lesson.hooks = hooks;
  }

  /** Sai da aula e volta a mostrar o cubo livre como estava. Fora de aula, nada. */
  exitLesson(): void {
    if (!this.lesson) return;
    this.leaveLessonSilently();
    this.view.setState(this.session.state);
    this.emit();
    this.onEvent('lesson');
  }

  /** Jogada do player da demonstração no cubo da aula (anima com `durationMs`; não entra no Desfazer). Fora de aula, ignorada. */
  lessonMove(m: Move, durationMs?: number): void {
    if (!this.lesson) return;
    // só o estado: jogadas da demonstração não entram no histórico (Desfazer não as volta)
    this.lesson.session.state = applyMove(this.lesson.session.state, m);
    this.view.enqueue(m, durationMs === undefined ? undefined : { durationMs });
    this.emit();
  }

  /** Velocidade escolhida pelo usuário (ms por giro); vive aqui para o HUD remontado mostrar a mesma. */
  get speedMs(): number {
    return this.speed;
  }

  setSpeed(ms: number): void {
    this.speed = ms;
    this.view.setSpeed(ms);
  }

  private get active(): Session {
    return this.lesson ? this.lesson.session : this.session;
  }

  /** Sai da aula sem notificar ouvintes nem mexer na vista (quem chama faz os dois). */
  private leaveLessonSilently(): void {
    const lesson = this.lesson;
    if (!lesson) return;
    this.lesson = null;
    this.inputLocked = false;
    // timer em curso: descontar o tempo da aula
    if (this.startedAt !== null && this.stoppedAt === null) this.startedAt += this.now() - lesson.startedAt;
    lesson.hooks.onExit?.();
  }

  private afterScramble(): void {
    this.clearTimer(true);
    this.view.setState(this.session.state);
    this.wasSolved = isSolved(this.session.state);
    this.emit();
  }

  private clearTimer(armed: boolean): void {
    this.armed = armed;
    this.startedAt = null;
    this.stoppedAt = null;
  }

  private afterChange(): void {
    const solved = this.isSolved;
    if (this.timerRunning && solved) this.stoppedAt = this.now();
    const justSolved = solved && !this.wasSolved && this.session.history.length > 0;
    this.wasSolved = solved;
    this.emit();
    if (justSolved) this.onEvent('solved');
  }

  private emit(): void {
    this.onChange();
    for (const fn of [...this.listeners]) fn();
  }
}
