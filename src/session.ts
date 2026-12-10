import { invertAlgorithm, type Move } from './cube/notation';
import { applyMove, createSolved, isSolved, scramble as makeScramble, type CubeState } from './cube/state';

/** Estado do jogo, lógica pura (sem timer nem vista). */
export class Session {
  state: CubeState = createSolved();
  history: Move[] = [];
  moveCount = 0;

  /** Jogada do usuário: avança o estado e conta. */
  apply(m: Move): void {
    this.state = applyMove(this.state, m);
    this.history.push({ face: m.face, turns: m.turns });
    this.moveCount++;
  }

  /** Desfaz a última jogada (aplica a inversa). Devolve a jogada desfeita, ou null se não há. */
  undo(): Move | null {
    const m = this.history.pop();
    if (!m) return null;
    this.state = applyMove(this.state, invertAlgorithm([m])[0]);
    this.moveCount--;
    return m;
  }

  reset(): void {
    this.state = createSolved();
    this.history = [];
    this.moveCount = 0;
  }

  /** Parte de uma posição guardada: sem histórico (nada a desfazer), com o contador dela. */
  load(state: CubeState, moveCount: number): void {
    this.state = state;
    this.history = [];
    this.moveCount = moveCount;
  }

  /** Embaralha a partir do cubo resolvido. Não conta como jogada do usuário. */
  scramble(n = 20, rng?: () => number): Move[] {
    let moves = makeScramble(n, rng);
    // sequência que cai no estado resolvido (praticamente impossível com n=20): sorteia de novo
    for (let i = 0; i < 5 && n > 0; i++) {
      this.loadScramble(moves);
      if (!isSolved(this.state)) return moves;
      moves = makeScramble(n, rng);
    }
    this.loadScramble(moves);
    return moves;
  }

  /** Parte do resolvido e aplica `moves` como embaralhamento (histórico e contador zerados). */
  loadScramble(moves: Move[]): void {
    this.reset();
    this.state = moves.reduce(applyMove, this.state);
  }
}
