import type { PredicateId } from '../cube/predicates';

export type Level = 'facil' | 'medio' | 'dificil';

export interface AlgorithmDef {
  id: string;
  nome: string;
  notacao: string;
  /** Movimentos a partir do cubo resolvido que montam o estado inicial do passo. */
  setup: string;
  /** Para técnicas que repetem (ex.: R' D' R D). Padrão: 1. */
  repeticoes?: number;
  /** Predicado que deve passar a ser verdadeiro depois. */
  alvo: PredicateId;
  /** Predicados verdadeiros antes e depois. */
  preserva: PredicateId[];
}

export interface StepDef {
  id: string;
  titulo: string;
  objetivo: string;
  dica: string;
  verificador: PredicateId;
  algoritmos: AlgorithmDef[];
}

export interface MethodDef {
  id: string;
  nome: string;
  nivel: Level;
  disponivel: boolean;
  passos: StepDef[];
}
