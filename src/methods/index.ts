import { FACIL } from './facil';
import type { MethodDef } from './types';

export * from './types';

export const METHODS: MethodDef[] = [
  FACIL,
  { id: 'medio', nome: 'Médio', nivel: 'medio', disponivel: false, passos: [] },
  { id: 'dificil', nome: 'Difícil', nivel: 'dificil', disponivel: false, passos: [] },
];
