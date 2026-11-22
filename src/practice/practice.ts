import type { Move } from '../cube/notation';
import { applyMove, statesEqual, type CubeState } from '../cube/state';
import type { AlgorithmDef } from '../methods/types';
import { demoSteps } from './demo';

export type Feedback = 'ok' | 'wrong' | 'done';

// Estado do conferidor: índice do movimento esperado, giros parciais já feitos nele
// (em quartos de volta, 0..3, no sentido horário) e o cubo resultante só dos movimentos aceitos.
interface Cursor {
  idx: number;
  part: number;
  state: CubeState;
}

// Cada entrada do histórico guarda o cursor ANTERIOR (para o undo); `null` = movimento errado,
// que nunca mexeu no cursor (o undo dele só o remove do histórico).
type LogEntry = Cursor | null;

/**
 * Conferidor do modo Praticar.
 *  - Feedback imediato por prefixo: cada movimento tem que ser o próximo esperado.
 *  - Meio giro esperado (ex.: U2) também aceita dois quartos de volta no MESMO sentido
 *    (U U, ou U' U'); sentidos opostos (U e U') ou um meio giro onde se espera um quarto são `wrong`.
 *  - Ao esgotar a lista, o estado final é comparado ao esperado com `statesEqual`.
 *  - `wrong` não avança, conta em `errors` e não entra no cursor; `undo()` desfaz o último
 *    movimento enviado (errado ou certo), sem corromper o prefixo. `errors` nunca diminui.
 *  - Contrato para a UI: em `wrong` o chamador deve desfazer esse movimento no cubo real e chamar
 *    `undo()` UMA vez por movimento errado revertido (o histórico guarda cada `wrong`); o mesmo vale
 *    para qualquer movimento que o usuário desfaça no cubo, certo ou errado.
 *  - Depois de `done`, novos movimentos são `wrong` (e contam erro) até um `undo()`.
 */
export class PracticeSession {
  readonly moves: Move[];
  /** Estado esperado ao final de todos os movimentos. */
  readonly finalState: CubeState;
  errors = 0;
  private cur: Cursor;
  private log: LogEntry[] = [];

  constructor(alg: AlgorithmDef, start: CubeState) {
    this.moves = demoSteps(alg);
    this.finalState = this.moves.reduce(applyMove, start);
    this.cur = { idx: 0, part: 0, state: start };
  }

  /** Próximo movimento esperado (o restante, se um meio giro está pela metade); null ao terminar. */
  get expected(): Move | null {
    const m = this.moves[this.cur.idx];
    if (!m) return null;
    if (this.cur.part === 0) return m;
    return { face: m.face, turns: this.cur.part as 1 | 2 | 3 };
  }

  /** Índice (na sequência expandida, com repetições) do movimento esperado; null ao terminar. */
  get position(): number | null {
    return this.cur.idx < this.moves.length ? this.cur.idx : null;
  }

  feed(m: Move): Feedback {
    const target = this.moves[this.cur.idx];
    const next = target ? this.advance(target, m) : null;
    // Ao esgotar a lista, o estado final também tem que bater (senão conta como erro, sem avançar).
    const finished = next !== null && next.idx >= this.moves.length;
    if (!next || (finished && !statesEqual(next.state, this.finalState))) {
      this.errors++;
      this.log.push(null);
      return 'wrong';
    }
    this.log.push(this.cur);
    this.cur = next;
    return finished ? 'done' : 'ok';
  }

  undo(): void {
    const last = this.log.pop();
    if (last) this.cur = last;
  }

  private advance(target: Move, m: Move): Cursor | null {
    if (m.face !== target.face) return null;
    const { idx, part, state } = this.cur;
    const st = applyMove(state, m);
    if (target.turns === 2) {
      if (part === 0) {
        if (m.turns === 2) return { idx: idx + 1, part: 0, state: st };
        return { idx, part: m.turns, state: st }; // meio giro pela metade, sentido fixado
      }
      return m.turns === part ? { idx: idx + 1, part: 0, state: st } : null;
    }
    return m.turns === target.turns ? { idx: idx + 1, part: 0, state: st } : null;
  }
}
