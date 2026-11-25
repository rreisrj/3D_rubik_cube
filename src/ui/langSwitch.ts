/** Sequência de troca de idioma, com dependências injetáveis para teste (usada por main.ts). */
export interface LangSwitchDeps {
  exitLesson(): void;
  disposeApp(): void;
  mountApp(): () => void;
  applyStaticText(): void;
  focusActiveLangButton(): void;
}

/** Encerra a aula, descarta HUD+painel, atualiza textos fora deles, monta de novo; devolve o novo `dispose`. */
export function switchLanguage(d: LangSwitchDeps): () => void {
  d.exitLesson(); // uma aula em curso termina de forma limpa; o cubo livre volta como estava
  d.disposeApp();
  d.applyStaticText();
  const dispose = d.mountApp();
  d.focusActiveLangButton(); // o botão clicado foi recriado
  return dispose;
}
