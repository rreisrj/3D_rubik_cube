# Simulador de Cubo de Rubik v1.1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Estender o simulador da v1 com fatias (M E S) e giros do cubo inteiro (x y z), botão "Ver exemplo" por passo, Embaralhar animado e som sintetizado com botão de mudo.

**Architecture:** Mesma base da v1 (modelo de 26 peças como fonte da verdade, fila de jogadas, Controller, modo aula). `Move` ganha seis nomes novos; "resolvido" e os verificadores passam a olhar o estado normalizado pela posição dos centros; o exemplo reaproveita o modo aula com saída automática; o som é um módulo Web Audio injetável ligado por ouvintes (nada de callback único).

**Tech Stack:** Vite + TypeScript estrito + Three.js (única dependência de runtime) + Vitest; Web Audio API nativa.

**Spec:** `docs/superpowers/specs/2026-11-22-rubik-simulador-v1.1-design.md` (v1: `docs/superpowers/specs/2026-11-22-rubik-simulador-design.md`). Ramo de trabalho: `v1.1`.

## Global Constraints

- Estático no navegador, sem backend; sem framework de UI; **única dependência de runtime: `three`** (o áudio usa só a Web Audio API nativa).
- Interface em português do Brasil; notação padrão com sufixos `'` e `2`.
- Convenção de eixos: R=+x, U=+y, F=+z; giro de face é horário visto de fora. Cores: U amarelo, D branco, F verde, R vermelho, B azul, L laranja.
- Notação nova (decidida na spec): `M` gira como `L`; `E` como `D`; `S` como `F`; `x` como `R`; `y` como `U`; `z` como `F`.
- Os testes existentes das 6 faces continuam passando sem alteração de comportamento (258 testes na v1).
- Centro girado sobre o próprio eixo conta como resolvido; arestas e cantos exigem a orientação exata. `statesEqual` continua exato peça a peça.
- Som: padrão ligado em volume baixo; só toca depois do primeiro gesto; botão de mudo sempre visível; preferência em `localStorage` com chave versionada `rubik-simulador:audio:v1`; sem Web Audio ou com `localStorage` quebrado o app roda mudo sem lançar erro.
- Resetar continua instantâneo. Em aula, Embaralhar/Resetar encerram a aula (v1).
- Testes antes da implementação (TDD) em toda lógica pura; commits terminam com `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## Review Focus

Condições que a spec não cobre e que um usuário vai encontrar (cada uma tem teste na task indicada):

1. Resolver o cubo **girado** (por M/E/S/x/y/z): "Resolvido", `Verificar passo` e o cronômetro corretos (Task 2).
2. Desfazer de fatia ou giro do cubo inteiro volta exatamente ao estado anterior, no modelo e na vista (Tasks 1, 3).
3. Jogar enquanto o Embaralhar ainda anima: nenhuma jogada se perde, ordem e estado final corretos; Resetar no meio descarta a fila (Task 5).
4. "Ver exemplo" durante outra aula ou com animação do usuário em curso: o cubo livre, o contador e o cronômetro do usuário não mudam (Task 6).
5. Áudio indisponível/bloqueado ou `localStorage` quebrado: sem erro; e a rajada de estalos do embaralhar não satura (Task 7).

---

## File Structure

```
src/cube/notation.ts      MoveName, tokens M E S x y z
src/cube/state.ts         layerOf com indices, applyMove, normalizeOrientation, isSolved
src/cube/predicates.ts    predicados sobre o estado normalizado; centros sem checar rot
src/render/cubeObject.ts  beginTurn(move, before), turnAngle(move)
src/render/cubeView.ts    addMoveListener; passa o Move inteiro para a camada
src/render/drag.ts        camada do meio vira fatia; attachKeys / moveFromKey
src/controller.ts         scramble animado; onEvent
src/methods/exemplo.ts    exemploDoPasso(step) -> { preparo, solucao }
src/practice/exampleRunner.ts  toca o exemplo e sai sozinho (lógica pura)
src/audio/sound.ts        SoundPlayer (Web Audio), receitas, AudioPrefs
src/ui/panel.ts, hud.ts, hud.css, panel.css   botão Ver exemplo, botão de som, dica de teclas
src/main.ts               fiação de teclas, som
README.md                 teclas, exemplo, som
tests/...                 um arquivo de teste por módulo novo ou alterado
```

---

### Task 1: Notação e modelo com fatias e giros do cubo inteiro

**Files:**
- Modify: `src/cube/notation.ts`, `src/cube/state.ts`
- Test: `tests/notation.test.ts`, `tests/state.test.ts`, `tests/practice.test.ts`

**Interfaces:**
- Consumes: v1 `Move`, `applyMove`, `layerOf`.
- Produces: `type MoveName = Face | 'M'|'E'|'S'|'x'|'y'|'z'`; `interface Move { face: MoveName; turns: 1|2|3 }` (o nome do campo continua `face` para não espalhar renomeações); `layerOf(name: MoveName): { axis: 0|1|2; indices: (-1|0|1)[]; sign: 1|-1 }` (substitui o campo `index` por `indices`; `M/E/S` = `[0]`, `x/y/z` = `[-1,0,1]`). `parseAlgorithm`/`formatAlgorithm`/`invertAlgorithm` aceitam os novos nomes. `scramble()` continua sorteando só as 6 faces.

- [ ] **Step 1: Testes de notação.** `parseAlgorithm("M E S x y z M' E2 x'")` devolve os 9 movimentos; `formatAlgorithm` faz o caminho de volta; `invertAlgorithm` de `"M U2 x'"` é `"x U2 M'"`; `"m"`, `"X"`, `"M3"` lançam `Movimento inválido`.
- [ ] **Step 2: Testes de modelo (fixam o sentido das convenções).**
  - `applyMove(solved, M)` leva a aresta UF (`home [0,1,1]`) a `[0,-1,1]` (mesmo sentido de `L`); `E` leva a aresta FR (`[1,0,1]`) a `[1,0,-1]` (como `D`); `S` leva a aresta UR (`[1,1,0]`) a `[1,-1,0]` (como `F`).
  - Equivalências com `statesEqual`: `x = R M' L'`, `y = U E' D'`, `z = F S B'`.
  - Cada nome aplicado 4 vezes (e `X2 X2`, `X X'`) volta ao resolvido; um passeio aleatório com semente fixa de 30 movimentos entre os 15 nomes seguido da inversa volta ao resolvido.
  - Só as peças do plano certo mudam: `M` não move peça com `pos[0] !== 0`; `x` move as 26.
- [ ] **Step 3: Teste de Praticar/Demonstrar com símbolos novos** em `tests/practice.test.ts`: um `PracticeSession` para o algoritmo `"M' U M U2"` aceita os 4 movimentos na ordem e conclui (feedback `done`); `demoSteps` de um `AlgorithmDef` com `notacao` contendo `M` devolve os movimentos esperados.
- [ ] **Step 4: Rodar** `npx vitest run tests/notation.test.ts tests/state.test.ts tests/practice.test.ts` e ver falhar.
- [ ] **Step 5: Implementar** os tipos e o parser (regex `/^([UDLRFBMESxyz])(2|')?$/`) e `LAYERS` com `M {axis:0, indices:[0], sign:+1}`, `E {axis:1, indices:[0], sign:+1}`, `S {axis:2, indices:[0], sign:-1}`, `x {axis:0, all, sign:-1}`, `y {axis:1, all, sign:-1}`, `z {axis:2, all, sign:-1}`; `quarter` seleciona `indices.includes(c.pos[axis])`. Corrigir os erros de compilação nos chamadores de `layerOf` (`cubeObject.ts`) apenas o suficiente para compilar (a lógica de render é da Task 3).
- [ ] **Step 6: Rodar** `npx vitest run` e `npm run build`; tudo passa.
- [ ] **Step 7: Commit** `feat: movimentos de fatia e do cubo inteiro no modelo`.

---

### Task 2: Orientação normalizada, "resolvido" e verificadores

**Files:**
- Modify: `src/cube/state.ts`, `src/cube/predicates.ts`
- Test: `tests/state.test.ts`, `tests/predicates.test.ts`

**Interfaces:**
- Consumes: Task 1.
- Produces: `normalizeOrientation(s: CubeState): CubeState` em `state.ts` (acha, entre as 24 rotações do cubo, a única que leva cada centro à sua posição de origem e a aplica a `pos` e `rot` de todas as peças; se nenhuma serve, devolve `s` sem mudança). `isSolved(s)` passa a usar o estado normalizado e ignora `rot` dos centros. Cada `PREDICATES[id](s)` avalia sobre `normalizeOrientation(s)`; `pieceSolved` não confere `rot` de centro. Mesmos nomes e assinaturas de `PredicateId`/`PREDICATES`.

- [ ] **Step 1: Testes.**
  - `isSolved(applyMove(solved, x))` (e `y`, `z`, `x2`, `x' y z2`) é verdadeiro e todos os `PREDICATES` são verdadeiros.
  - `isSolved(applyMove(solved, M))` é falso; `isSolved` de um resolvido com a `rot` de um centro trocada por um giro de 90° em torno do próprio eixo é verdadeiro; o mesmo com a `rot` de uma aresta trocada é falso.
  - Propriedade (embaralhamentos de 20 jogadas com semente fixa, ao menos 20 sementes): para cada `PredicateId`, `p(s) === p(applyMove(s, {face: g, turns: 1}))` para `g` em `x y z`.
  - Estado "resolvido por fatias": aplicar `M E S` e a sequência inversa até um estado que difere do resolvido só pelo giro de centros (montar com a matriz direto) conta como resolvido.
  - Os testes antigos de `predicates.test.ts` continuam passando sem alteração.
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar** `normalizeOrientation` (24 rotações geradas por composição de giros de 90° em x e y; compara posições dos 6 centros) e ajustar `isSolved` e `predicates.ts` (`PREDICATES` embrulha cada função original; `lastCrossFormed` e os demais continuam escritos contra o quadro normal).
- [ ] **Step 4: Rodar** `npx vitest run` (os 258 testes antigos mais os novos) e `npm run build`.
- [ ] **Step 5: Commit** `feat: orientação normalizada para resolvido e verificadores`.

---

### Task 3: Animação e vista com fatias e giros do cubo inteiro

**Files:**
- Modify: `src/render/cubeObject.ts`, `src/render/cubeView.ts`
- Test: `tests/cubeObject.test.ts`

**Interfaces:**
- Consumes: Task 1 (`layerOf` com `indices`).
- Produces: `CubeObject.beginTurn(m: Move, before: CubeState)` (era `beginTurn(face, before)`: agrupa as peças com `indices.includes(pos[axis])`); `turnAngle(m: Move)` usa `sign` de `layerOf(m.face)` (sem mudança de assinatura); `CubeView.addMoveListener(fn: (m: Move) => void): () => void` (vários ouvintes, chamados em cada jogada concluída, **além** de `onMoveDone`, que continua existindo); `CubeView.startMove` passa o `Move` inteiro.

- [ ] **Step 1: Testes** (estilo do teste forte de 18 jogadas já existente em `cubeObject.test.ts`): para cada um dos 9 nomes `M E S x y z` e `U R F'`, com `turns` 1, 2 e 3, `beginTurn` + `setTurnAngle(turnAngle(m))` + `endTurn` deixa `readStickers()` igual ao de um `CubeObject` sincronizado com `applyMove(state, m)` (comparar como conjuntos de `{pos, normal, color}`); uma sequência de 12 jogadas mistas (faces, fatias, giros) + a inversa volta aos adesivos do resolvido. Em `tests/` de vista (falso, se já houver) ou em teste novo: `addMoveListener` é chamado uma vez por jogada, em ordem, e a função devolvida cancela.
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar** a seleção por `indices`, a passagem do `Move`, e `addMoveListener` (um `Set` de ouvintes disparado em `finishMove` junto com `onMoveDone`).
- [ ] **Step 4: Rodar** `npx vitest run` e `npm run build`.
- [ ] **Step 5: Commit** `feat: vista anima fatias e giros do cubo inteiro`.

---

### Task 4: Arrasto de fatia e teclas

**Files:**
- Modify: `src/render/drag.ts`, `src/main.ts`, `src/ui/hud.ts`, `src/ui/hud.css`
- Test: `tests/drag.test.ts`

**Interfaces:**
- Consumes: Tasks 1 e 3.
- Produces: `moveFromDrag(face, hitCubiePos, dragDir, minWorld?)` devolve, quando a célula tem índice 0 no eixo de giro, a fatia `M`/`E`/`S` (eixo 0/1/2) em vez de `null`. Sentido: `turns = kSign === SLICE_SIGN[nome] ? 1 : 3`, com `SLICE_SIGN = {M:+1, E:+1, S:-1}` (é a mesma regra que já vale para as faces, escrita de forma geral). `moveFromKey(e: {key: string; shiftKey: boolean; ctrlKey: boolean; metaKey: boolean; altKey: boolean; repeat?: boolean}): Move | null` (letras `r l u d f b m e s x y z`, sem diferenciar maiúscula; `shiftKey` = anti-horário; com Ctrl/Meta/Alt ou `repeat` devolve `null`). `attachKeys(target: Document | HTMLElement, onMove: (m: Move) => void): () => void` ignora eventos cujo alvo é `input`, `select`, `textarea` ou `contenteditable`.

- [ ] **Step 1: Testes de arrasto** (pontos fixados por conta, ver conferência na spec): na face `F`, célula `[1,0,1]` arrastada para `+y` dá `R`; célula `[0,0,1]` (centro) arrastada para `+y` dá `M'`; célula `[0,0,1]` arrastada para `+x` dá `E`; na face `U`, célula `[0,1,0]` arrastada para `+x` dá `S` (k = `[0,0,-1]`, igual ao sinal de `S`); arrasto curto continua `null`.
- [ ] **Step 2: Testes de teclas:** `r`→`R`, `R` com shift→`R'`, `m`→`M`, `Z` com shift→`z'`, `x` com ctrl→`null`, tecla `1`→`null`, `repeat: true`→`null`; `attachKeys` não dispara com o alvo sendo um `select` e para de disparar depois do descarte.
- [ ] **Step 3: Rodar e ver falhar.**
- [ ] **Step 4: Implementar** os dois itens e ligar `attachKeys(document, m => controller.userMove(m))` em `main.ts`. Mostrar no HUD uma dica curta e discreta das teclas (por exemplo texto auxiliar na barra e `title` nos botões); texto exato é do construtor.
- [ ] **Step 5: Rodar** `npx vitest run` e `npm run build`.
- [ ] **Step 6: Commit** `feat: arrasto de fatia e teclas para os movimentos`.

---

### Task 5: Embaralhar animado e eventos do Controller

**Files:**
- Modify: `src/controller.ts`
- Test: `tests/controller.test.ts`, `tests/lessonMode.test.ts`

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces: `Controller.scramble(n = 20)` mostra o resolvido (`view.setState(createSolved())`) e enfileira as `n` jogadas com `durationMs = scrambleMoveMs(n)`; o modelo (`session.state`) já fica no estado final; `export function scrambleMoveMs(n: number): number` = `Math.max(60, Math.min(140, Math.round(2400 / Math.max(1, n))))`; `loadScrambled(moves)` **continua instantâneo** (depuração/testes). `Controller.onEvent: (e: 'scramble' | 'undo' | 'reset' | 'solved') => void` (propriedade simples como `onChange`; `'solved'` dispara na transição de não resolvido para resolvido com histórico não vazio, fora de aula). Desfazer já anima a inversa pela mesma fila (v1): só fica coberto por teste.

- [ ] **Step 1: Testes** (com a `ViewLike` falsa que registra `setState`/`enqueue`): `scramble(20)` chama `setState` com o resolvido uma vez e depois 20 `enqueue` com `durationMs === scrambleMoveMs(20)`; aplicar as 20 jogadas enfileiradas ao resolvido dá `controller.state`; `userMove` logo depois enfileira **depois** das 20 (ordem) e o estado final do modelo é o embaralhamento + a jogada; `reset()` durante o embaralhamento chama `setState(solved)`; o timer segue armado e só inicia na 1ª jogada do usuário; `undo()` enfileira a jogada inversa (incluindo para `M` e `x`); `onEvent` recebe `'scramble'`, `'undo'`, `'reset'`, e `'solved'` ao resolver um cubo embaralhado por `loadScrambled` desfazendo as jogadas; `scrambleMoveMs(1)` = 140 e `scrambleMoveMs(100)` = 60.
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar.** Atualizar os testes da v1 que esperavam `setState(final)` no embaralhar.
- [ ] **Step 4: Rodar** `npx vitest run` e `npm run build`.
- [ ] **Step 5: Commit** `feat: embaralhar animado e eventos do controlador`.

---

### Task 6: "Ver exemplo" por passo

**Files:**
- Create: `src/methods/exemplo.ts`, `src/practice/exampleRunner.ts`
- Modify: `src/methods/types.ts` (campo opcional `exemplo?: { preparo: string; solucao: string }` em `StepDef`), `src/methods/facil.ts` (exemplo do passo 1), `src/ui/panel.ts`, `src/ui/panel.css`
- Test: `tests/exemplo.test.ts`, `tests/exampleRunner.test.ts`

**Interfaces:**
- Consumes: `DemoPlayer`, `Controller.enterLesson/lessonMove/exitLesson`, `demoSteps`, `PREDICATES`.
- Produces: `exemploDoPasso(step: StepDef): { preparo: Move[]; solucao: Move[] }`: usa `step.exemplo` se existir; senão, do primeiro algoritmo do passo (`preparo = parseAlgorithm(alg.setup)`, `solucao = demoSteps(alg)`). `class ExampleRunner` com construtor `(ctl: Controller, deps: { setTimer?: typeof setTimeout; clearTimer?: typeof clearTimeout; lingerMs?: number; durationMs?: number })` e métodos `start(step: StepDef, hooks?: { onExit?(): void; onProgress?(index: number, status: DemoStatus): void }): void`, `pause(): void`, `resume(): void`, `stop(): void` (sai da aula), `dispose(): void`. `start` primeiro sai de qualquer aula em curso (`ctl.exitLesson()`, que chama o `onExit` da aula anterior), depois `ctl.enterLesson(estado do preparo, { onExit })`, trava a entrada, toca a `solucao` com `ctl.lessonMove(m, durationMs)` e, ao terminar o último movimento, espera `lingerMs` (padrão 900) e chama `ctl.exitLesson()`. O ouvinte de fim de jogada é `view.addMoveListener` injetado via `deps`/construtor (o Controller não conhece a vista concreta: o `ExampleRunner` recebe `onMoveDone: (fn) => () => void`).

- [ ] **Step 1: Testes de `exemploDoPasso`.** Para cada um dos 7 passos de `FACIL`: com `P = applyAlgorithm(solved, preparo)`, `PREDICATES[step.verificador](P)` é falso, os verificadores de todos os passos anteriores são verdadeiros em `P`, e `PREDICATES[step.verificador](applyAlgorithm(P, solucao))` é verdadeiro; o passo 1 usa o `exemplo` escrito à mão (3 a 8 jogadas de face, escolhido para ser legível) e o teste o fixa.
- [ ] **Step 2: Testes do `ExampleRunner`** (controlador real com vista falsa e temporizador falso): ao `start` o cubo livre (`controller.session.state`), `moveCount` e `elapsedMs` não mudam do início ao fim; a vista recebeu `setState(preparo)` e as jogadas da solução com `durationMs`; depois do último movimento e do `linger`, `exitLesson` roda uma vez e a vista volta a `session.state`; `start` com uma aula em curso (de `enterLesson` com `onExit` espiado) chama o `onExit` anterior exatamente uma vez antes de começar; `stop()` no meio sai da aula e cancela o `linger`; `dispose()` cancela timers e ouvinte; chamar `start` duas vezes seguidas não duplica a saída.
- [ ] **Step 3: Rodar e ver falhar.**
- [ ] **Step 4: Implementar** os dois módulos e o exemplo do passo 1 (usar uma busca curta de uma vez para achar a sequência; só o texto resultante é commitado).
- [ ] **Step 5: Painel.** Em `renderSteps`, um botão "Ver exemplo" por passo, ao lado de "Verificar passo", com `aria-label` `Ver exemplo: <título do passo>`, usando `ExampleRunner`. O cartão de atividade mostra o título ("Exemplo: Cruz branca"), a orientação "Verde na frente, amarelo em cima", a notação da solução com o movimento atual destacado, status "Movimento i de n" e botões Pausar/Continuar e "Voltar ao meu cubo". Ao sair, o foco volta ao botão que abriu. Reaproveitar o cartão e o destaque do Demonstrar (generalizar `startDemo` em vez de duplicar). O exemplo não marca o passo como feito.
- [ ] **Step 6: Rodar** `npx vitest run` e `npm run build`. Verificar no navegador (servidor de desenvolvimento do Vite, painel do navegador): "Ver exemplo" nos 7 passos toca e volta ao cubo anterior; durante o Praticar de um algoritmo e durante o exemplo anterior o botão troca de aula sem estragar nada.
- [ ] **Step 7: Commit** `feat: botão Ver exemplo em cada passo`.

---

### Task 7: Som sintetizado e botão de mudo

**Files:**
- Create: `src/audio/sound.ts`
- Modify: `src/main.ts`, `src/ui/hud.ts`, `src/ui/hud.css`, `src/ui/panel.ts`
- Test: `tests/sound.test.ts`

**Interfaces:**
- Consumes: `CubeView.addMoveListener` (Task 3), `Controller.onEvent` (Task 5), `Controller.subscribe`, eventos do Praticar/Decorar e do Verificar passo no painel.
- Produces: `type SoundEvent = 'move' | 'slice' | 'undo' | 'ok' | 'wrong' | 'done' | 'stepYes' | 'stepNo' | 'stepDone' | 'solved'`; `interface SoundPlayer { play(e: SoundEvent): void; readonly muted: boolean; setMuted(v: boolean): void; unlock(): void }`; `class SoundEngine implements SoundPlayer` com construtor `(deps?: { createContext?: () => AudioContext | null; storage?: Pick<Storage, 'getItem' | 'setItem'> | null; now?: () => number })`; `RECIPES: Record<SoundEvent, Voice[]>` (dados: `{ type: OscillatorType | 'noise'; freq: number; endFreq?: number; start: number; dur: number; gain: number; filter?: number }`); `NullSound implements SoundPlayer` (não faz nada). Regras: nenhum som antes de `unlock()` (chamado no 1º `pointerdown`/`keydown` do documento); no máximo 8 vozes simultâneas e no mínimo 35 ms entre dois `'move'`/`'slice'` (descarta o excesso); `master` com ganho 0,25; mudo persiste em `rubik-simulador:audio:v1` (JSON `{ v: 1, muted: boolean }`), leitura/escrita dentro de `try/catch`; sem `createContext` utilizável vira silencioso sem lançar. Duração máxima de cada receita: 400 ms, exceto `solved` (até 1,5 s). Timbres (decisão do construtor, intenção de soar bem): `move` = estalo curto de plástico (ruído filtrado + tom curto), variação leve de afinação por jogada; `slice` = mais grave; `undo` = mais suave; `ok` = tom agradável curto; `wrong` = tom grave curto; `done`/`stepDone` = acorde de 2 a 3 notas; `stepYes` = pequeno arpejo; `stepNo` = tom neutro; `solved` = melodia curta de vitória.

- [ ] **Step 1: Testes** com um `AudioContext` falso que registra osciladores, ganhos e ruídos criados: antes de `unlock()` `play('move')` não cria nada; depois cria vozes conforme `RECIPES['move']`; 20 `play('move')` com `now` fixo cria no máximo 1 conjunto de vozes, e com `now` avançando 35 ms cada, cria todos; nunca passa de 8 vozes ao vivo; `setMuted(true)` silencia, persiste, e uma nova `SoundEngine` com o mesmo `storage` começa muda; `storage` que lança em `getItem`/`setItem` não derruba (padrão ligado); `createContext` devolvendo `null` ou lançando deixa `play` inofensivo; `NullSound` aceita todas as chamadas; para todo `SoundEvent` existe receita e a duração respeita o limite acima.
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar** `sound.ts`. Ligar em `main.ts`: `view.addMoveListener(m => sound.play(m.face em 'MES' ? 'slice' : 'move'))`, `controller.onEvent` (`'undo'` → `undo`, `'solved'` → `solved`), e `unlock` no primeiro gesto. Em `panel.ts` receber `sound?: SoundPlayer` (padrão `NullSound`) e tocar `ok`/`wrong`/`done` nos eventos do Praticar e do Decorar, `stepYes`/`stepNo` no Verificar passo, `stepDone` ao marcar "Feito". No HUD, botão de som sempre visível na barra, com `aria-pressed`, rótulo "Som" e estado visível (ligado/mudo), 44 px de alvo em tela estreita. Em desenvolvimento, expor `sound` no objeto `window.rubik` para o Rodrigo ouvir cada evento pelo console.
- [ ] **Step 4: Rodar** `npx vitest run` e `npm run build`.
- [ ] **Step 5: Commit** `feat: som sintetizado com botão de mudo`.

---

### Task 8: Documentação e aceite no navegador

**Files:**
- Modify: `README.md`
- Test: nenhum novo (aceite manual descrito abaixo); reaproveita a suíte.

- [ ] **Step 1: README** (pt-BR): fatias e teclas (tabela das teclas), "Ver exemplo", embaralhar animado, som e mudo, e a lista do que continua fora (Médio/Difícil, dica no cubo real, gravações).
- [ ] **Step 2: Aceite no navegador** (servidor de desenvolvimento do Vite; capturas de tela no scratchpad): arrastar uma fatia do meio e as 3 camadas em cada eixo (mouse); teclas `M E S x y z` com Shift; resolver o cubo girado e ver "Resolvido" e o cronômetro parar; Embaralhar animado e jogar por cima; Desfazer de uma fatia; "Ver exemplo" nos 7 passos e a volta ao cubo anterior; botão de som liga/silencia e lembra ao recarregar; nenhum erro no console. Registrar no relatório o que não foi possível verificar (o julgamento do timbre é do Rodrigo).
- [ ] **Step 3: Rodar** `npx vitest run` e `npm run build`.
- [ ] **Step 4: Commit** `docs: README da v1.1` e, se houver ajustes do aceite, commits separados com a causa.

---

## Self-Review

- **Cobertura da spec:** O1 (Tasks 1–4), O2 (Task 6, inclusive a decisão "encerra a aula atual"), O3 (Task 5; Desfazer já animava na v1), O4 (Task 7), normalização e centro torcido (Task 2), teclas (Task 4), restrições globais e pontos de atenção (cabeçalho + Review Focus).
- **Consistência de tipos:** `MoveName`, `layerOf(...).indices`, `beginTurn(m: Move, before)`, `addMoveListener`, `Controller.onEvent`, `SoundPlayer`/`SoundEvent`, `ExampleRunner` usados com os mesmos nomes entre tasks.
- **Proporção:** só assinaturas, valores fixados pela spec e asserções; corpos ficam com o implementador.
