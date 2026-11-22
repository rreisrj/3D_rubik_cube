# Simulador de Cubo de Rubik v1 (método Fácil) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Web app estático com cubo 3x3 em 3D, painel de passos do método Fácil (camada por camada) e modos Demonstrar, Praticar e Decorar para cada algoritmo.

**Architecture:** Um modelo de estado puro (26 peças com posição e rotação inteiras) é a única fonte de verdade. A vista 3D (Three.js), a planificação 2D e os verificadores de passo apenas leem esse estado. Métodos ensinados são arquivos de dados em TypeScript lidos pela UI; o simulador não conhece nenhum método específico.

**Tech Stack:** Vite, TypeScript (strict), Three.js, Vitest. UI do painel em TypeScript puro (sem framework). Persistência em `localStorage`.

**Spec:** `docs/superpowers/specs/2026-11-22-rubik-simulador-design.md`

## Global Constraints

- Roda 100% no navegador, estático, sem backend e sem custo recorrente.
- Sem framework de UI; dependências de runtime permitidas: apenas `three`.
- Interface em português do Brasil; notação padrão `R L U D F B`, sufixos `'` e `2`.
- Testes do modelo escritos antes da implementação (TDD).
- Convenção de eixos: R=+x, U=+y, F=+z. Giro de face é horário visto de fora da face.
- Esquema de cores (decisão deste plano): U=amarelo, D=branco, F=verde, R=vermelho, B=azul, L=laranja. A 1ª camada do método Fácil é a face D (branca). A referência visual tem branco em cima; aqui o branco fica embaixo para que a 1ª camada seja a de baixo como nos tutoriais de iniciante.
- Só o método Fácil tem conteúdo; Médio e Difícil aparecem como "em breve".

## Review Focus

Entradas e condições que a spec não cobre e que um usuário vai encontrar, mais prováveis primeiro:
1. Arrastar ou clicar várias vezes enquanto uma animação está rodando: movimentos entram numa fila, nenhum se perde nem é aplicado fora de ordem (Task 5, 6).
2. `localStorage` indisponível, cheio ou com JSON corrompido: o Decorar funciona em memória e não quebra a página (Task 9).
3. Errar um movimento no Praticar e depois desfazer: o conferidor volta junto com o cubo (Task 8).
4. Resetar ou embaralhar com animação em curso: fila é descartada e o estado final é o correto (Task 5, 7).
5. Redimensionar a janela e usar toque (celular): a vista se ajusta e o arrastar funciona com toque (Task 5, 6).

---

## File Structure

```
package.json, tsconfig.json, vite.config.ts, index.html, .gitignore
src/cube/notation.ts      parse/format/inverse de movimentos
src/cube/state.ts         modelo de estado, applyMove, scramble, equals
src/cube/net.ts           derivação das 6 faces 3x3 a partir do estado
src/cube/predicates.ts    verificadores de passo (cruz, 1ª camada, ...)
src/methods/types.ts      formato de dados de um método
src/methods/facil.ts      conteúdo do método Fácil
src/methods/index.ts      registro de métodos + níveis
src/render/cubeView.ts    cena Three.js, animação de camada, fila de movimentos
src/render/drag.ts        arrastar face para girar camada
src/render/netView.ts     planificação 2D
src/practice/practice.ts  conferidor de movimentos (prefixo + estado final)
src/practice/demo.ts      player de demonstração
src/practice/decorar.ts   caixas de repetição + persistência
src/ui/panel.ts           painel lateral (seletor de método, passos, algoritmos)
src/ui/hud.ts             contador, timer, botões
src/main.ts               composição
tests/*.test.ts           um arquivo por módulo em src/cube, methods, practice
```

---

### Task 1: Scaffold e notação

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `.gitignore`, `src/cube/notation.ts`, `tests/notation.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type Face = 'U'|'D'|'L'|'R'|'F'|'B';
  export interface Move { face: Face; turns: 1|2|3 } // 3 = anti-horário (')
  export function parseAlgorithm(text: string): Move[]   // lança Error em token inválido
  export function formatAlgorithm(moves: Move[]): string
  export function invertAlgorithm(moves: Move[]): Move[]
  ```

- [ ] **Step 1:** `git init`; criar projeto Vite vanilla-ts, instalar `three`, `@types/three`, `vitest`; script `test` = `vitest run`.
- [ ] **Step 2:** Escrever `tests/notation.test.ts` com: `parseAlgorithm("R U R' U'")` → 4 movimentos com turns `[1,1,3,3]`; `"F2"` → turns 2; `"R U2'"` lança erro; `formatAlgorithm(parseAlgorithm(s)) === s` para `"R U R' U' F2"`; `formatAlgorithm(invertAlgorithm(parseAlgorithm("R U2 F'")))` é `"F U2 R'"`.
- [ ] **Step 3:** Rodar `npx vitest run tests/notation.test.ts`; esperado: FAIL (módulo não existe).
- [ ] **Step 4:** Implementar as três funções em `src/cube/notation.ts`.
- [ ] **Step 5:** Rodar o teste; esperado: PASS. Commit `feat: scaffold e notação`.

### Task 2: Modelo de estado e movimentos

**Files:**
- Create: `src/cube/state.ts`, `tests/state.test.ts`

**Interfaces:**
- Consumes: `Move`, `parseAlgorithm`, `invertAlgorithm` (Task 1)
- Produces:
  ```ts
  export type Vec3 = [number, number, number];
  export interface Cubie { home: Vec3; pos: Vec3; rot: number[][] } // rot: matriz 3x3 inteira
  export interface CubeState { cubies: Cubie[] }                    // 26 peças, sem o núcleo
  export function createSolved(): CubeState
  export function applyMove(s: CubeState, m: Move): CubeState        // imutável
  export function applyAlgorithm(s: CubeState, moves: Move[]): CubeState
  export function statesEqual(a: CubeState, b: CubeState): boolean
  export function isSolved(s: CubeState): boolean
  export function layerOf(face: Face): { axis: 0|1|2; index: -1|1; sign: 1|-1 } // reutilizado por cubeView
  ```

- [ ] **Step 1:** Testes em `tests/state.test.ts` (nomes e asserções):
  - `solved cube has 26 cubies and isSolved`
  - `each face move applied 4 times returns to solved` (6 faces × turns 1)
  - `X then X' is identity` e `X2 equals X twice` para todas as faces
  - `(R U R' U') applied 6 times is solved` e 1 a 5 vezes não está resolvido
  - `R moves only the 9 pieces with x=1` (peças com `pos.x !== 1` inalteradas)
  - `R U R' U' differs from U' R U R'` (ordem importa)
  - `R sends the UFR corner to UBR`: aplicar `R` ao resolvido; a peça com `home=[1,1,1]` termina em `pos=[1,1,-1]` (o topo vai para trás). Isso fixa a convenção de sentido.
- [ ] **Step 2:** Rodar; esperado FAIL.
- [ ] **Step 3:** Implementar. Giro de camada = multiplicar `pos` e `rot` por matriz de rotação de ±90° no eixo da face, só nas peças com `pos[axis] === index`. R, U, F: rotação de -90° em torno de +x, +y, +z; L, D, B: +90° em torno de +x, +y, +z. `turns` 2 e 3 aplicam o movimento simples 2 e 3 vezes.
- [ ] **Step 4:** Rodar; esperado PASS. Commit.

### Task 3: Planificação (stickers), embaralhar

**Files:**
- Create: `src/cube/net.ts`, `tests/net.test.ts`; Modify: `src/cube/state.ts` (adicionar `scramble`)

**Interfaces:**
- Produces:
  ```ts
  export type Color = 'W'|'Y'|'G'|'B'|'R'|'O';
  export const FACE_COLOR: Record<Face, Color>; // U:Y D:W F:G R:R B:B L:O
  export function faceStickers(s: CubeState): Record<Face, Color[]>; // 9 por face, linha a linha vista de fora, topo-esquerda primeiro
  export function scramble(length: number, rng?: () => number): Move[]; // nunca duas jogadas seguidas na mesma face
  ```

- [ ] **Step 1:** Testes: `solved cube: each face is 9 stickers of its color`; `after R, the right column of face F is white` (recebe as cores da face D); `scramble(25) has no consecutive same-face moves`; `scramble(0) is empty`; `scramble then invert returns to solved`.
- [ ] **Step 2:** Rodar; FAIL. Implementar: cada peça tem um adesivo por componente não-zero de `home`; normal atual = `rot · normalOriginal`; cor = `FACE_COLOR` da face de `home`; posição na face deriva de `pos`.
- [ ] **Step 3:** Rodar; PASS. Commit.

### Task 4: Verificadores de passo

**Files:**
- Create: `src/cube/predicates.ts`, `tests/predicates.test.ts`

**Interfaces:**
- Produces: `export type PredicateId = 'firstCrossSolved'|'firstLayerSolved'|'secondLayerSolved'|'lastCrossFormed'|'lastCrossAligned'|'lastCornersPositioned'|'solvedState'` e `export const PREDICATES: Record<PredicateId, (s: CubeState) => boolean>`, além de funções `(s: CubeState) => boolean` exportadas individualmente:
  `firstCrossSolved`, `firstLayerSolved`, `secondLayerSolved`, `lastCrossFormed`, `lastCrossAligned`, `lastCornersPositioned`, `solvedState` (= `isSolved`). Todas assumem a 1ª camada em D. "Resolvido" para cruz/camadas significa peça no lugar certo e orientada, comparando com o estado resolvido (posição e rotação).

- [ ] **Step 1:** Testes: no cubo resolvido todas retornam `true`; após `U` (só gira topo) `firstLayerSolved` e `secondLayerSolved` continuam `true` e `lastCrossAligned` vira `false`; após `D` `firstCrossSolved` é `false`; após `R` as de camadas inferiores são `false`; `lastCrossFormed` é `true` após `U` e `false` após `F`.
- [ ] **Step 2:** Rodar; FAIL. Implementar via lista de peças (por `home`) e `statesEqual` parcial.
- [ ] **Step 3:** Rodar; PASS. Commit.

### Task 5: Vista 3D, animação e fila

**Files:**
- Create: `src/render/cubeView.ts`, `index.html` (container), `src/main.ts` (versão mínima), `tests/moveQueue.test.ts`

**Interfaces:**
- Consumes: `CubeState`, `Move`, `applyMove`, `layerOf`, `FACE_COLOR`
- Produces:
  ```ts
  export class MoveQueue { // lógica pura, testável sem DOM
    constructor(onApply: (m: Move) => void)
    enqueue(m: Move): void
    clear(): void
    readonly length: number
  }
  export class CubeView {
    constructor(container: HTMLElement)
    setState(s: CubeState): void                 // sem animação, descarta a fila
    enqueue(m: Move, opts?: { durationMs?: number }): void // anima; ao fim chama onMoveDone
    onMoveDone: (m: Move) => void
    setSpeed(ms: number): void
    resize(): void
    readonly canvas: HTMLCanvasElement
    pick(clientX: number, clientY: number): { face: Face; pos: Vec3; worldNormal: Vec3 } | null // adesivo sob o ponteiro
    setOrbitEnabled(enabled: boolean): void // Task 6 desliga a órbita durante um arrasto de camada
  }
  ```

- [ ] **Step 1:** Testes de `MoveQueue` com fake de animação: `moves run in order`, `enqueue during running does not run concurrently`, `clear drops pending but not the final state`.
- [ ] **Step 2:** Rodar; FAIL. Implementar `MoveQueue` e `CubeView`: um `Mesh` arredondado por peça com adesivos coloridos; para animar, agrupar as peças da camada num `Group`, interpolar a rotação com easing e, ao fim, fixar o estado e reconstruir posições a partir do `CubeState`. `OrbitControls` com giro de câmera por arrastar no fundo. Ouvinte de `resize` chama `resize()`.
- [ ] **Step 3:** Rodar testes; PASS. Verificação manual: `npm run dev`, cubo aparece, câmera gira, `main.ts` aplica `R U R' U'` com animação e o cubo volta ao esperado.
- [ ] **Step 4:** Commit.

### Task 6: Arrastar face para girar camada

**Files:**
- Create: `src/render/drag.ts`, `tests/drag.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export function moveFromDrag(face: Face, hitCubiePos: Vec3, dragDir: Vec3): Move | null
  // lógica pura: dado o adesivo tocado (face e posição da peça) e a direção do arrasto em coordenadas do mundo, devolve a camada e o sentido; null se o arrasto for curto ou ambíguo
  export function attachDrag(view: CubeView, onMove: (m: Move) => void): () => void // devolve função de desligar
  ```

- [ ] **Step 1:** Testes de `moveFromDrag`: arrastar para a direita sobre a face F, linha de cima (`y=1`) → `U'` (a frente anda para a direita quando U gira anti-horário visto de cima); arrastar para cima a coluna direita (`x=1`) da face F → `R`; arrasto de comprimento menor que o limiar → `null`; arrasto sobre a peça do centro na direção horizontal escolhe a camada do meio e devolve `null` (v1 não tem movimentos de fatia).
- [ ] **Step 2:** Rodar; FAIL. Implementar com raycaster; eventos `pointer` (funciona com mouse e toque); arrastar em cima do cubo gira camada, arrastar fora gira câmera. Movimentos feitos durante animação vão para a fila.
- [ ] **Step 3:** Rodar; PASS. Verificação manual com mouse e simulação de toque no navegador. Commit.

### Task 7: Planificação 2D e HUD

**Files:**
- Create: `src/render/netView.ts`, `src/ui/hud.ts`; Modify: `src/main.ts`; Test: `tests/session.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export class Session { // estado do jogo, lógica pura
    state: CubeState; history: Move[]; moveCount: number
    apply(m: Move): void
    undo(): Move | null          // remove o último do histórico e decrementa o contador; o timer não muda
    reset(): void
    scramble(n?: number): Move[] // default 20
  }
  export function renderNet(container: HTMLElement, s: CubeState): void // somente exibição
  ```

- [ ] **Step 1:** Testes de `Session`: `apply increments moveCount`; `undo restores previous state and decrements count`; `undo on empty returns null`; `reset returns to solved and zero count`; `scramble(20) leaves state not solved and moveCount 0` (embaralhar não conta como jogada do usuário).
- [ ] **Step 2:** Rodar; FAIL. Implementar `Session`, `renderNet` (cruz 3x4 de 9 quadrados por face) e HUD com contador, timer (inicia na 1ª jogada do usuário após embaralhar), botões Embaralhar, Resetar, Desfazer e seletor de velocidade. Resetar e embaralhar chamam `view.setState`/limpam a fila.
- [ ] **Step 3:** Rodar; PASS. Verificação manual: net sincroniza com o 3D. Commit.

### Task 8: Formato de método, conteúdo Fácil, Praticar e Demonstrar

**Files:**
- Create: `src/methods/types.ts`, `src/methods/facil.ts`, `src/methods/index.ts`, `src/practice/practice.ts`, `src/practice/demo.ts`, `tests/methods.test.ts`, `tests/practice.test.ts`

**Interfaces:**
- Consumes: `parseAlgorithm`, `applyAlgorithm`, `statesEqual`, predicados (Task 4)
- Produces:
  ```ts
  export type Level = 'facil' | 'medio' | 'dificil';
  export interface AlgorithmDef {
    id: string; nome: string; notacao: string;
    setup: string;                 // movimentos a partir do resolvido que montam o estado inicial do passo
    repeticoes?: number;           // para técnicas que repetem (ex.: R' D' R D)
    alvo: PredicateId;             // predicado que deve passar a ser verdadeiro depois
    preserva: PredicateId[];       // predicados verdadeiros antes e depois
  }
  export interface StepDef { id: string; titulo: string; objetivo: string; dica: string; verificador: PredicateId; algoritmos: AlgorithmDef[] }
  export interface MethodDef { id: string; nome: string; nivel: Level; disponivel: boolean; passos: StepDef[] }
  export const METHODS: MethodDef[]  // Fácil disponível; Médio e Difícil com disponivel=false e passos=[]
  export class PracticeSession {
    constructor(alg: AlgorithmDef, start: CubeState)
    feed(m: Move): 'ok' | 'wrong' | 'done'   // 'wrong' não avança; contagem de erros em .errors
    undo(): void                              // volta o conferidor um passo
    readonly errors: number; readonly expected: Move | null
  }
  export function demoSteps(alg: AlgorithmDef): Move[]  // sequência (com repetições) para o player
  ```

  Conteúdo do método Fácil (7 passos, 1ª camada em D): 1) cruz branca (intuitivo, sem algoritmo), 2) cantos brancos `R U R' U'` repetido até encaixar, 3) arestas da 2ª camada direita `U R U' R' U' F' U F` e esquerda `U' L' U L U F U' F'`, 4) cruz amarela `F R U R' U' F'`, 5) alinhar arestas amarelas `R U R' U R U2 R' U`, 6) posicionar cantos amarelos `U R U' L' U R' U' L`, 7) orientar cantos amarelos `R' D' R D` repetido (2 ou 4 vezes por canto). Fonte: método de iniciante padrão (ex.: ruwix.com). **Os testes são a autoridade:** se um algoritmo falhar no teste do seu efeito, trocar por um equivalente da mesma fonte, não afrouxar o teste.

- [ ] **Step 1:** Testes `tests/methods.test.ts`: `every method algorithm string parses`; `Fácil has 7 steps in order`; para cada algoritmo "limpo" (passos 3 a 6): partindo do estado `applyAlgorithm(solved, parse(setup))` o `alvo` é `false`, depois de aplicar o algoritmo (`repeticoes` vezes) o `alvo` é `true` e todos os `preserva` são `true`; para as técnicas dos passos 2 e 7 o teste de efeito é o do Task 10 (os predicados intermediários não valem durante a técnica). O builder define os `setup`: para passos 3 a 6 basta `invertAlgorithm(notacao)` aplicado a um cubo cujos predicados de `preserva` valem (checar que valem antes de aplicar o algoritmo).
- [ ] **Step 2:** Testes `tests/practice.test.ts`: `correct moves advance and end with done`; `wrong move returns wrong, does not advance and increments errors`; `an equivalent sequence ending in the same state is accepted as done` (ex.: `R U R' U'` feito como o mesmo efeito por outra sequência; usar um par equivalente simples, como `U U` no lugar de `U2`, no algoritmo `F U2 F'`); `undo steps checker back one move`; `demoSteps repeats the algorithm repeticoes times`.
- [ ] **Step 3:** Rodar; FAIL. Implementar tipos, dados, `PracticeSession` (prefixo para feedback imediato; ao terminar a lista, compara o estado final com o esperado via `statesEqual`) e `demoSteps`.
- [ ] **Step 4:** Rodar; PASS. Commit.

### Task 9: Decorar (caixas de repetição)

**Files:**
- Create: `src/practice/decorar.ts`, `tests/decorar.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type Stage = 'notacao' | 'nome' | 'memoria';
  export interface Card { id: string; box: 1|2|3; hits: number; misses: number; lastSeen: number }
  export interface Storage { getItem(k: string): string | null; setItem(k: string, v: string): void }
  export class Decorar {
    constructor(ids: string[], storage?: Storage)     // storage ausente ou que lança → só em memória
    next(now: number): { card: Card; stage: Stage }   // caixa 1 aparece mais; estágio sobe com a caixa
    answer(id: string, correct: boolean, now: number): void // acertou: box+1 (máx 3); errou: volta a 1
    cards(): Card[]
  }
  export const STORAGE_KEY = 'rubik-simulador:decorar:v1';
  ```

- [ ] **Step 1:** Testes com `Storage` falso: `correct answer moves box 1→2→3 and caps at 3`; `wrong answer returns to box 1 and counts a miss`; `state persists across new Decorar instances using the same storage`; `corrupt JSON in storage falls back to fresh cards without throwing`; `storage that throws on setItem still works in memory`; `box 1 maps to stage notacao, box 2 to nome, box 3 to memoria`.
- [ ] **Step 2:** Rodar; FAIL. Implementar com leitura/escrita envolvidas em `try/catch` e versão na chave.
- [ ] **Step 3:** Rodar; PASS. Commit.

### Task 10: Painel lateral, integração e aceite

**Files:**
- Create: `src/ui/panel.ts`, `tests/stepSufficiency.test.ts`; Modify: `src/main.ts`, `index.html`, estilos

**Interfaces:**
- Consumes: `METHODS`, `PracticeSession`, `demoSteps`, `Decorar`, `Session`, `CubeView`, predicados
- Produces: `mountPanel(root: HTMLElement, deps: { session: Session; view: CubeView; decorar: Decorar }): void` — seletor de método agrupado por nível (Médio/Difícil desabilitados com "em breve"), lista de passos com marca manual de "feito" e botão "Verificar passo" (usa `verificador` do passo e mostra sim ou não), por algoritmo botões Demonstrar, Praticar e Decorar.

- [ ] **Step 1:** Escrever `tests/stepSufficiency.test.ts`: para cada passo 2 a 7, gerar com `rng` fixo 5 embaralhamentos *restritos* que preservam os passos anteriores (por exemplo, passos 4 a 7 embaralhados só com os algoritmos do próprio passo e `U`/`D`), e verificar por busca limitada (profundidade ≤ 6 sobre `{U, U', D, D', algoritmos do passo × repeticoes}`) que existe sequência que torna o `verificador` do passo `true` sem quebrar os verificadores anteriores. Nomes: `step N is solvable using only its algorithms plus U/D turns`. Se a busca for lenta, reduzir a profundidade ou a amostra, e anotar o ajuste no teste.
- [ ] **Step 2:** Rodar; FAIL. Implementar o painel e ligar tudo em `main.ts`: Demonstrar usa `demoSteps` com `view.enqueue` em câmera lenta e destaca o movimento atual; Praticar monta `setup`, passa cada movimento do usuário a `PracticeSession.feed`, mostra o próximo movimento esperado, desfaz e conta o erro em caso de `wrong`; Decorar usa `Decorar.next` e `answer`, com "de memória" executado no cubo pelo mesmo motor do Praticar.
- [ ] **Step 3:** Rodar `npm test` e `npm run build`; esperado: todos os testes passam e o build gera `dist/` sem erros de tipo.
- [ ] **Step 4:** Verificação manual (aceite): `npm run dev`; embaralhar; seguir os 7 passos do painel até resolver o cubo; usar Demonstrar, Praticar e Decorar de ao menos 3 algoritmos; arrastar durante animação; recarregar a página e ver o progresso do Decorar mantido.
- [ ] **Step 5:** Commit final `feat: v1 método Fácil`.

---

## Self-review

- **Cobertura da spec:** cubo 3D e arrastar (Tasks 5, 6), planificação (7), painel e seletor com níveis (8, 10), Demonstrar/Praticar/Decorar (8, 9, 10), embaralhar/resetar/desfazer/contador/timer (7), métodos como dados (8), verificadores e botão de verificar passo (4, 10), testes de identidade (2), efeito de algoritmos (8).
- **Desvio da spec, para confirmar:** a spec pedia "um teste que executa a solução completa de um cubo embaralhado". Um solver completo do método só para teste seria grande demais; o Task 10 usa testes de suficiência por passo e uma rodada manual de aceite. Os algoritmos repetidos dos passos 2 e 7 só têm o efeito validado nesse teste, porque os predicados intermediários não valem enquanto a técnica está em andamento.
- **Desvio visual:** branco embaixo em vez de em cima (ver Global Constraints).
- **Consistência de nomes:** `Move`, `CubeState`, `PredicateId`, `AlgorithmDef`, `StepDef`, `Session`, `CubeView` usados com as mesmas assinaturas entre tasks.
