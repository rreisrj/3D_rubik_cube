import { stageOf, type Card, type Stage } from './decorar';

export interface FlowCard {
  id: string;
  stage: Stage;
  box: 1 | 2 | 3;
}
export interface FlowResult {
  id: string;
  correct: boolean;
  errors: number;
  peeked: boolean;
}

/** Parte do `Decorar` usada pelo fluxo. */
export interface DecorarLike {
  next(now: number): { card: Card; stage: Stage };
  answer(id: string, correct: boolean, now: number): void;
  cards(): Card[];
}

/**
 * Fluxo de um cartão do Decorar: idle → card (usuário executa no cubo pelo motor do Praticar)
 * → result (resposta registrada uma única vez) → start() de novo para o próximo.
 * Acerto = algoritmo concluído com zero erros e sem espiar a notação. Nos estágios `nome` e
 * `memoria` a notação fica escondida; `peek()` a mostra e conta como erro. Pular conta como erro.
 * `now` deve devolver milissegundos reais (Date.now()), como o Decorar exige.
 */
export class DecorarFlow {
  phase: 'idle' | 'card' | 'result' = 'idle';
  card: FlowCard | null = null;
  peeked = false;
  result: FlowResult | null = null;

  constructor(
    private readonly decorar: DecorarLike,
    private readonly now: () => number = () => Date.now(),
  ) {}

  /** Abre o cartão de `id` (no estágio da caixa dele) ou, sem id/desconhecido, o próximo da agenda. */
  start(id?: string): FlowCard {
    const known = id === undefined ? undefined : this.decorar.cards().find((c) => c.id === id);
    const c = known ?? this.decorar.next(this.now()).card;
    this.card = { id: c.id, stage: stageOf(c.box), box: c.box };
    this.phase = 'card';
    this.peeked = false;
    this.result = null;
    return { ...this.card };
  }

  get notationVisible(): boolean {
    return this.card !== null && (this.card.stage === 'notacao' || this.peeked);
  }

  peek(): void {
    if (this.phase === 'card' && this.card && this.card.stage !== 'notacao') this.peeked = true;
  }

  /** O usuário concluiu o algoritmo no cubo com `errors` erros. */
  complete(errors: number): FlowResult | null {
    return this.finish(errors === 0 && !this.peeked, errors);
  }

  /** Pular o cartão: conta como erro. */
  skip(): FlowResult | null {
    return this.finish(false, 0);
  }

  private finish(correct: boolean, errors: number): FlowResult | null {
    if (this.phase !== 'card' || !this.card) return null;
    this.decorar.answer(this.card.id, correct, this.now());
    this.phase = 'result';
    this.result = { id: this.card.id, correct, errors, peeked: this.peeked };
    return { ...this.result };
  }
}
