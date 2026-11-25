# Simulador de Cubo de Rubik v1.2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Destaque da peça sob o ponteiro, legenda da notação, idioma EN/PT em todo o app e instruções do método Fácil reescritas com mais clareza.

**Architecture:** Mesma base da v1.1. Um módulo `src/i18n` (dicionário próprio tipado, idioma persistido, assinatura de mudança) alimenta HUD e painel, que são remontados quando o idioma muda; os dados do método Fácil ficam sem texto (só ids, algoritmos e verificadores) e os textos vão para o dicionário por id; o destaque é uma sobreposição translúcida por peça no `CubeObject`, comandada pelo arrasto/ponteiro.

**Tech Stack:** Vite + TypeScript estrito + Three.js (única dependência de runtime) + Vitest.

**Spec:** `docs/superpowers/specs/2026-11-25-rubik-simulador-v1.2-design.md`. Ramo de trabalho: `v1.2` (a partir de `main` @ 26e02b4).

## Global Constraints

- Estático no navegador, sem backend; sem framework de UI; **única dependência de runtime: `three`** (nada de biblioteca de i18n).
- Dois idiomas: `pt` (padrão quando o navegador não é inglês) e `en`. Chave de armazenamento versionada `rubik-simulador:lang:v1` com `{ v: 1, lang }`, toda leitura/escrita em `try/catch`; sem `localStorage` o app funciona (idioma da sessão).
- Todo texto visível ao usuário (inclusive `aria-label`, `title`, `<title>`, `<html lang>`) vem do dicionário; nenhum texto em português fixo em `src/ui`, `src/practice` ou `src/methods` depois da Task 4.
- Algoritmos (`notacao`, `setup`, `repeticoes`, `alvo`, `preserva`) e verificadores do método Fácil **não mudam**; os testes `dicas`, `stepSufficiency`, `exemplo` e `methods` continuam verdes.
- Trocar de idioma não altera o cubo do usuário, contador, cronômetro, progresso dos passos nem o Decorar; uma aula em curso é encerrada de forma limpa.
- Os 405 testes da v1.1 continuam passando; testes antes da implementação em lógica pura; commits terminam com `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- Textos dos passos escritos em palavras próprias a partir de tutoriais públicos (nada copiado); referências só como links no README.

## Review Focus

1. Texto misturado: depois de trocar para EN não pode sobrar nenhuma frase em português na tela (HUD, painel, aulas ativas, mensagens de status, `title`s) e vice-versa (Task 3, 4).
2. Trocar de idioma no meio de Demonstrar/Praticar/Decorar/Ver exemplo: nada quebra, o cubo livre/contador/cronômetro ficam como estavam, o foco não se perde (Task 3).
3. `localStorage` indisponível ou com JSON quebrado: idioma da sessão, sem erro (Task 1).
4. Destaque preso: sai da peça ao sair do cubo, ao soltar o ponteiro, ao cancelar o toque, ao começar uma aula travada, e nunca fica aceso depois de uma jogada (Task 5).
5. Os textos novos não contradizem os algoritmos: todo passo mantém um teste de simulação que segue exatamente o que a dica manda (Task 4).

---

## File Structure

```
src/i18n/index.ts      Lang, t(), getLang/setLang/onLangChange, detectLang, AppStorage
src/i18n/pt.ts         dicionário português (define as chaves; `as const`)
src/i18n/en.ts         dicionário inglês (tipado por `Record<MessageKey, string>`)
src/i18n/methods.ts    tStep(step, 'titulo'|'objetivo'|'dica'), tAlg(alg), tMethod(m)
src/methods/*.ts       dados sem texto (ids, algoritmos, verificadores)
src/ui/hud.ts, hud.css botão EN|PT, legenda da notação, textos pelo dicionário
src/ui/panel.ts        textos pelo dicionário
src/ui/stepProgress.ts, src/practice/*  mensagens pelo dicionário
src/render/cubeObject.ts, cubeView.ts, drag.ts  destaque por peça
src/main.ts            montagem remontável (HUD + painel) ao mudar o idioma
README.md              links de referência, notas da v1.2
```

---

### Task 1: Núcleo de i18n

**Files:**
- Create: `src/i18n/index.ts`, `src/i18n/pt.ts`, `src/i18n/en.ts`
- Test: `tests/i18n.test.ts`

**Interfaces:**
- Produces: `type Lang = 'pt' | 'en'`; `type MessageKey = keyof typeof pt` (de `pt.ts`); `t(key: MessageKey, params?: Record<string, string | number>): string` (troca `{nome}` pelos parâmetros; chave ausente no idioma ativo cai no português; chave ausente nos dois devolve a própria chave); `getLang(): Lang`; `setLang(l: Lang): void` (grava, atualiza `document.documentElement.lang` para `pt-BR`/`en` quando há `document`, avisa assinantes só se mudou); `onLangChange(fn: (l: Lang) => void): () => void`; `detectLang(nav?: { language?: string; languages?: readonly string[] }): Lang` (`en*` → `en`, senão `pt`); `initLang(deps?: { storage?: Pick<Storage,'getItem'|'setItem'> | null; nav?: ... }): Lang` (lê a preferência salva e válida, senão `detectLang`). `pt.ts` e `en.ts` começam só com as chaves `app.title` ("Simulador de Cubo Mágico" / "Magic Cube Simulator") e `lang.label` ("Idioma" / "Language"); as próximas tasks acrescentam.

- [ ] **Step 1: Testes.** `t` substitui `{n}`/`{nome}` (parâmetro numérico vira texto, parâmetro ausente mantém o marcador); chave ausente no inglês cai no português; `detectLang({language:'en-US'})` = `en`, `pt-BR`/`fr` = `pt`, `languages: ['de','en-GB']` usa o primeiro de `languages` que seja `en*` ou `pt*` e, se nenhum, `pt`; `initLang` com `storage` que lança em `getItem` ou JSON inválido ou `{v:2}` cai em `detectLang`; `setLang` grava `{"v":1,"lang":"en"}` em `rubik-simulador:lang:v1`, é idempotente (assinante não dispara duas vezes), `setItem` que lança não derruba; `onLangChange` devolve função que cancela; **teste de completude** que percorre todas as chaves de `pt` e confere que `en` tem a mesma lista e os mesmos marcadores `{...}` em cada frase (esse teste vale para todas as tasks seguintes).
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar** o módulo e os dois dicionários mínimos.
- [ ] **Step 4: Rodar** `npx vitest run` e `npm run build`.
- [ ] **Step 5: Commit** `feat: núcleo de i18n (pt/en)`.

---

### Task 2: Textos do método fora dos dados

**Files:**
- Create: `src/i18n/methods.ts`
- Modify: `src/methods/types.ts`, `src/methods/facil.ts`, `src/methods/index.ts`, `src/i18n/pt.ts`, `src/i18n/en.ts`, e os usos de `titulo`/`objetivo`/`dica`/`nome` em `src/ui/panel.ts`, `src/practice/*`, `src/ui/stepProgress.ts`
- Test: `tests/methods.test.ts`, `tests/dicas.test.ts`, `tests/exemplo.test.ts`, `tests/i18nMethods.test.ts`

**Interfaces:**
- Consumes: Task 1 (`t`).
- Produces: `StepDef` e `AlgorithmDef` e `MethodDef` deixam de ter `titulo`, `objetivo`, `dica` e `nome` (ficam ids, `notacao`, `setup`, `repeticoes`, `alvo`, `preserva`, `verificador`, `algoritmos`, `nivel`, `disponivel`, `passos`); `tStep(step: StepDef, field: 'titulo' | 'objetivo' | 'dica'): string` lê a chave `step.<step.id>.<field>`; `tAlg(alg: AlgorithmDef): string` lê `alg.<alg.id>.nome`; `tMethod(m: MethodDef): string` lê `method.<m.id>.nome`; `tLevel(l: Level): string` lê `level.<l>`. Os textos atuais em português vão para `pt.ts` **sem alteração de conteúdo** (a reescrita é a Task 4) e uma tradução direta e correta para `en.ts`.

- [ ] **Step 1: Testes.** Para cada passo/algoritmo/método do `METHODS`, existe chave nos dois idiomas, não vazia, e o texto em inglês é diferente do português (exceto nomes próprios iguais, lista explícita no teste); `tStep` troca de idioma com `setLang` e volta; os testes de `dicas`, `exemplo` e `methods` que liam `step.dica`/`titulo` passam a ler via `tStep` (mesmos valores no português).
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar** a migração de dados e dicionários, e os usos nos módulos listados (por enquanto o painel só troca a origem do texto).
- [ ] **Step 4: Rodar** `npx vitest run` (405+ verdes) e `npm run build`.
- [ ] **Step 5: Commit** `refactor: textos do método Fácil vão para o dicionário (pt/en)`.

---

### Task 3: HUD em dois idiomas, botão EN|PT e legenda da notação

**Files:**
- Modify: `src/ui/hud.ts`, `src/ui/hud.css`, `src/main.ts`, `index.html`, `src/i18n/pt.ts`, `src/i18n/en.ts`
- Create: `src/ui/legend.ts`
- Test: `tests/legend.test.ts`, `tests/hud.test.ts`, `tests/i18n.test.ts`

**Interfaces:**
- Consumes: Task 1.
- Produces: `LEGEND_ITEMS: { symbol: string; key: MessageKey }[]` e `renderLegend(root: HTMLElement): void` em `legend.ts` (um `<details>` recolhido por padrão, título traduzido, uma linha por símbolo: `R L U D F B`, `'`, `2`, `M E S`, `x y z`); `mountHud(root, ctl, opts?: { sound?: SoundPlayer })` passa a ler **todo** texto pelo dicionário (JOGADAS, TEMPO, PLANIFICAÇÃO 2D, botões, velocidades, chip de estado, `title` do Som, dica de teclas, `aria-label`s) e ganha o botão de idioma (`EN | PT`, grupo com `role="group"`, dois botões com `aria-pressed`, alvo de 44 px em tela estreita) que chama `setLang`. `main.ts` passa a montar HUD + painel por uma função `mountApp()` e, em `onLangChange`, descarta os dois (encerrando uma aula em curso com `controller.exitLesson()`), atualiza `document.title` e monta de novo. O estado do usuário vive fora dos dois (controller, decorar, progresso) e não muda.

- [ ] **Step 1: Testes.** `LEGEND_ITEMS` cobre exatamente os símbolos `R L U D F B ' 2 M E S x y z` e todas as chaves existem nos dois idiomas; `renderLegend` cria um `<details>` não aberto com uma linha por item; o texto de `M` diz que acompanha o `L`, `E` o `D`, `S` o `F`, `x` o `R`, `y` o `U`, `z` o `F`; `mountHud` em `pt` e em `en` produz os rótulos esperados (JOGADAS/MOVES, TEMPO/TIME, Embaralhar/Shuffle, Resetar/Reset, Desfazer/Undo, Lento·Normal·Rápido/Slow·Normal·Fast, PRONTO·EM JOGO·RESOLVIDO·AULA / READY·PLAYING·SOLVED·LESSON); varredura: nenhum texto do HUD montado em `en` contém caracteres acentuados do português nem as palavras de uma lista de palavras-guia portuguesas (`Embaralhar`, `Desfazer`, `Resetar`, `Teclas`, `Som`).
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar** (textos EN/PT escritos por você; frases da legenda curtas e para iniciante).
- [ ] **Step 4: Rodar** `npx vitest run` e `npm run build`. Verificar no navegador (servidor de desenvolvimento, capturas no scratchpad): botão EN|PT troca tudo; recarregar mantém a escolha; trocar com um "Ver exemplo" tocando encerra a aula e o cubo/contador/cronômetro continuam; legenda abre e fecha por teclado; nada quebra em 1024, 768 e 375 px.
- [ ] **Step 5: Commit** `feat: HUD em pt/en com botão de idioma e legenda da notação`.

---

### Task 4: Painel e mensagens em dois idiomas

**Files:**
- Modify: `src/ui/panel.ts`, `src/ui/stepProgress.ts`, `src/practice/decorarFlow.ts`, `src/practice/exampleRunner.ts` (se tiver texto), `src/i18n/pt.ts`, `src/i18n/en.ts`
- Test: `tests/stepProgress.test.ts`, `tests/i18n.test.ts`, `tests/panelText.test.ts`

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces: todo texto visível do painel (seletor de método e níveis, "em breve", passos, "próximo", Feito/Verificar passo/Ver exemplo, Dica, botões e status de Demonstrar/Praticar/Decorar/Exemplo, mensagens do Decorar, caixas, resultados) e as mensagens de `verifyStep` (`Sim, este passo está pronto`/`Ainda não`/`(no seu cubo)`) vêm do dicionário; `verifyStep(ctl, id)` mantém a assinatura e resolve o texto com `t()` no momento da chamada.

- [ ] **Step 1: Testes.** `verifyStep` devolve o texto no idioma ativo (pt e en); os formatadores puros do painel (status do Praticar, mensagem de caixa, "Movimento i de n") foram extraídos para funções puras exportadas em `src/ui/panelText.ts` e testados nos dois idiomas; varredura de completude do dicionário (já existente) e uma varredura de **fonte** (só literais de texto, isto é, strings e templates; **comentários em português continuam permitidos**): nenhum literal com letra acentuada ou palavra-guia portuguesa (`Embaralhar`, `Desfazer`, `Verificar`, `Voltar`, `Pausar`) permanece em `src/ui/*.ts`, `src/practice/*.ts` fora de `src/i18n` (teste lê os arquivos e falha listando linhas).
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar** a troca de todos os literais por `t()`/`tStep`/`tAlg`.
- [ ] **Step 4: Rodar** `npx vitest run` e `npm run build`. Verificar no navegador: percorrer cada tela do painel e cada atividade (Demonstrar, Praticar, Decorar com as três etapas, Ver exemplo) em EN e PT sem sobra de texto no outro idioma.
- [ ] **Step 5: Commit** `feat: painel e mensagens em pt/en`.

---

### Task 5: Destaque da peça sob o ponteiro

**Files:**
- Modify: `src/render/cubeObject.ts`, `src/render/cubeView.ts`, `src/render/drag.ts`, `src/main.ts`
- Test: `tests/cubeObject.test.ts`, `tests/drag.test.ts`

**Interfaces:**
- Consumes: v1.1 `pickCell`, `CubeObject.pieces`, `CubeView.pick`, `attachDrag`.
- Produces: `CubeObject.setHighlight(index: number | null): void` (uma sobreposição translúcida clara por peça, criada na construção, `visible` só na peça indicada; `sync`/`beginTurn` a desligam); `cubieIndexAt(state: CubeState, cell: Vec3): number | null` (função pura: índice do cubie cuja `pos` é a célula; `null` se nenhuma); `CubeView.setHover(cell: Vec3 | null): void` (liga o destaque na peça da célula segundo `state` e só se não houver jogada em curso; `null` desliga); `DragView` ganha `setHover(cell: Vec3 | null): void` (opcional nos falsos); `attachDrag` liga o destaque em `pointermove` sobre o cubo (mouse) e em `pointerdown` (qualquer ponteiro), mantém a peça agarrada durante o arrasto e desliga em `pointerup`, `pointercancel`, `lostpointercapture`, `pointerleave` do canvas, e quando a jogada é decidida. Com `inputLocked` ou `inLesson` travada o destaque não aparece (o painel/Controller não precisam saber: o destaque só segue o ponteiro; a trava continua barrando a jogada).

- [ ] **Step 1: Testes.** `cubieIndexAt` acha a peça por posição nas 26 células e devolve `null` fora da grade; depois de um giro de camada o mesmo índice responde pela nova posição; `setHighlight(i)` deixa exatamente uma sobreposição visível e `setHighlight(null)` nenhuma; `beginTurn` e `sync` desligam o destaque; `attachDrag` com `DragView` falso: `pointermove` com `pick` não nulo chama `setHover(cell)`, com `pick` nulo chama `setHover(null)`; `pointerdown` mantém o destaque; `pointerup`/`pointercancel`/`lostpointercapture`/`pointerleave` limpam; depois de decidir a jogada o destaque é limpo; o destaque nunca é deixado ligado depois de `dispose` do arrasto.
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar** com sobreposição por peça (as geometrias/materiais compartilhados não são tocados) e cor/opacidade discretas (decisão do construtor).
- [ ] **Step 4: Rodar** `npx vitest run` e `npm run build`. Verificar no navegador: a peça acende ao passar o mouse (incluindo centro, aresta e canto, nas três faces visíveis), apaga ao sair do cubo e ao começar o giro, e o arrasto continua girando a camada certa; no emulador de toque aparece só durante o toque.
- [ ] **Step 5: Commit** `feat: destaque da peça sob o ponteiro`.

---

### Task 6: Instruções do método Fácil reescritas (pt/en)

**Files:**
- Modify: `src/i18n/pt.ts`, `src/i18n/en.ts` (textos `step.*` e `alg.*`), `README.md` (referências)
- Test: `tests/dicas.test.ts`, `tests/i18nMethods.test.ts`

**Interfaces:**
- Consumes: Tasks 2 e 4; os algoritmos e testes de simulação existentes.
- Produces: títulos, objetivos, dicas e nomes de algoritmos reescritos para os 7 passos nos dois idiomas, em estrutura fixa por passo: **Objetivo** (o que você quer ver no fim, em uma frase), **Como segurar** (branco embaixo, verde na frente), **O que fazer** (2 a 5 passos curtos, a regra de decisão em palavras simples), **Pronto quando** (como conferir; menciona "Verificar passo"). Textos com no máximo ~600 caracteres por dica; sem jargão não explicado (cada sigla usada tem o símbolo na legenda). A cruz branca explica que o centro branco fica embaixo e que a cor lateral de cada aresta combina com o centro da lateral onde ela está.

- [ ] **Step 1: Pesquisa.** Ler ao menos duas fontes públicas de iniciante (Ruwix e o guia oficial da Rubik's; usar as páginas com a ferramenta de leitura da web) para comparar a ordem dos passos, as orientações de como segurar e as regras de decisão; anotar no relatório os links e as diferenças relevantes em relação ao app; não copiar frases.
- [ ] **Step 2: Testes.** Para cada passo e idioma: título, objetivo e dica não vazios, a dica tem os quatro blocos na ordem (marcados por rótulos traduzidos `Objetivo/Goal`, `Como segurar/How to hold`, `O que fazer/What to do`, `Pronto quando/Done when`), tamanho dentro do limite; toda sigla de notação que aparece na dica (`R U L D F B M E S x y z` seguida ou não de `'`/`2`, detectada por expressão regular) é um símbolo da legenda; as simulações existentes em `dicas.test.ts` (que seguem a regra de cada passo) continuam passando; acrescentar uma simulação para a regra descrita no passo 1 (cruz branca: para cada embaralhamento só da camada de cima + algumas jogadas, aplicar a regra "levar a aresta branca para baixo e girar a camada de baixo até combinar" por busca de profundidade pequena e ver o verificador fechar), ou, se a regra for intuitiva demais para simular, registrar no relatório por quê e cobrir com o teste de estrutura.
- [ ] **Step 3: Rodar e ver falhar.**
- [ ] **Step 4: Escrever** os textos nos dois idiomas e a seção "Referências" do README (links, sem trechos copiados).
- [ ] **Step 5: Rodar** `npx vitest run` e `npm run build`; conferir no navegador a leitura dos 7 passos em PT e EN.
- [ ] **Step 6: Commit** `feat: instruções do método Fácil reescritas (pt/en)`.

---

### Task 7: README e aceite

**Files:**
- Modify: `README.md`
- Test: nenhum novo

- [ ] **Step 1: README** (pt-BR): destaque ao passar o mouse, legenda da notação, botão EN/PT (e que o idioma fica salvo), instruções reescritas e as referências; manter o resto.
- [ ] **Step 2: Aceite no navegador** (capturas no scratchpad; 1024, 768 e 375 px): H1–H4 de ponta a ponta nos dois idiomas, "Ver exemplo" dos 7 passos, Som, sem erros no console.
- [ ] **Step 3: Rodar** `npx vitest run` e `npm run build`.
- [ ] **Step 4: Commit** `docs: README da v1.2`.

---

## Self-Review

- **Cobertura da spec:** H1 (Task 5), H2 (Task 3), H3 (Tasks 1–4), H4 (Tasks 2 e 6), restrições e Review Focus (cabeçalho, testes de varredura nas Tasks 3 e 4).
- **Consistência:** `Lang`, `MessageKey`, `t`, `tStep`, `tAlg`, `tMethod`, `tLevel`, `cubieIndexAt`, `setHighlight`, `setHover` usados com os mesmos nomes entre tasks.
- **Proporção:** só assinaturas, valores fixados pela spec e asserções.
