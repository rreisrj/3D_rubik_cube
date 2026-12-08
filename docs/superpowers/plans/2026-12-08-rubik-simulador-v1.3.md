# Simulador de Cubo de Rubik v1.3 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Uma figura em perspectiva "como deve ficar" no cartão de cada um dos 7 passos do método Fácil.

**Architecture:** Módulo puro que, a partir do modelo do cubo, diz quais adesivos de três faces visíveis são coloridos, cinza ou marcados para cada verificador; um renderizador SVG simples; o painel o coloca no cartão do passo. Sem imagens, sem segunda cena 3D.

**Tech Stack:** TypeScript estrito + Vitest; SVG; dependência de runtime só `three` (não usada aqui).

**Spec:** `docs/superpowers/specs/2026-12-08-rubik-simulador-v1.3-design.md`. Ramo `v1.3` a partir de `main` @ 2401383.

## Global Constraints

- Estático no navegador; sem framework de UI; sem dependência nova; sem arquivos de imagem.
- Orientação fixa: U amarelo, D branco, F verde, R vermelho, B azul, L laranja; R=+x, U=+y, F=+z. Verde na frente, vermelho à direita.
- Todo texto visível (legenda, `aria-label`) vem do dicionário `src/i18n` em `pt` e `en`.
- Algoritmos, dicas e verificadores não mudam; os 600 testes da v1.2 continuam passando.
- Commits terminam com a linha de coautoria do modelo que os fez.

## Review Focus

1. A figura contradiz o "Verificar passo": um estado que passa no verificador mostra, num adesivo colorido da figura, uma cor diferente (Task 1).
2. Vista por baixo espelhada: vermelho aparecendo à esquerda, ou adesivos da face de baixo trocados de lugar (Task 1).
3. Passo 4 mostrando as laterais das arestas amarelas como certas (o verificador só exige o amarelo para cima) (Task 1).
4. Cartão apertado no celular (375 px): figura empurra botões ou causa rolagem horizontal (Task 1).
5. Troca de idioma e remontagem do painel: legenda e `aria-label` no idioma certo (Task 1).

---

### Task 1: Figura de cada passo

**Files:**
- Create: `src/ui/stepFigure.ts`
- Modify: `src/ui/panel.ts`, `src/ui/panel.css`, `src/i18n/pt.ts`, `src/i18n/en.ts`, `README.md`
- Test: `tests/stepFigure.test.ts`

**Interfaces:**
- Consumes: `createSolved`, `faceStickers`, `FACE_COLOR`, `PREDICATES`/`PredicateId`, `exemploDoPasso`, `METHODS`, `t`.
- Produces: `type FigureView = 'below' | 'above'`; `interface FigureSticker { face: Face; cell: Vec3; fill: Color | 'gray' | 'mark' }`; `figureFor(verificador: PredicateId): { view: FigureView; stickers: FigureSticker[] }` (exatamente 27 adesivos: `F`, `R` e `D` quando `below`; `F`, `R` e `U` quando `above`); `renderStepFigure(verificador: PredicateId): SVGSVGElement` (`role="img"`, `aria-label` e `<title>` traduzidos, `viewBox` fixo, largura por CSS).

**Regras de preenchimento (cumulativas: cada passo mantém o que os anteriores exigem):**

| Verificador | Vista | Colorido além dos centros visíveis |
|---|---|---|
| `firstCrossSolved` | below | arestas da camada D (todos os adesivos delas) |
| `firstLayerSolved` | below | + cantos da camada D |
| `secondLayerSolved` | below | + arestas da camada do meio |
| `lastCrossFormed` | above | 1ª e 2ª camadas + só o adesivo **de cima** das 4 arestas U (as laterais delas ficam cinza) |
| `lastCrossAligned` | above | + os adesivos laterais das arestas U |
| `lastCornersPositioned` | above | + os cantos U com `fill: 'mark'` nos 3 adesivos ("no lugar, pode estar virado") |
| `solvedState` | above | tudo colorido |

O resto é `'gray'`. A cor de um adesivo colorido é a do estado resolvido naquela posição (`FACE_COLOR[face]`).

- [ ] **Step 1: Testes.**
  - Para cada um dos 7 verificadores: 27 adesivos, as três faces da vista certa, centros visíveis sempre coloridos.
  - Tabela acima conferida por contagem e por posição (ex.: `firstCrossSolved`: na face `D`, coloridos exatamente os 5 em cruz; em `F` e `R`, só o centro e a aresta de baixo).
  - **Coerência com o verificador:** para cada passo, com `S = applyAlgorithm(applyAlgorithm(createSolved(), preparo), solucao)` de `exemploDoPasso`, o verificador é verdadeiro e todo adesivo colorido (não `gray`, não `mark`) da figura é igual a `faceStickers(S)` naquela face e posição; para `lastCrossFormed`, além disso, um estado que satisfaz o verificador com arestas desalinhadas continua batendo.
  - Cada adesivo `mark` pertence a um canto da camada U.
  - `renderStepFigure`: gera 27 polígonos, tem `role="img"` e `aria-label` não vazio em `pt` e `en` e diferentes entre si; na vista `below` o polígono do centro de `R` fica à direita do centro de `F`, e o centro de `D` fica abaixo dos dois; na vista `above` o centro de `U` fica acima.
- [ ] **Step 2: Rodar e ver falhar** (`npx vitest run tests/stepFigure.test.ts`).
- [ ] **Step 3: Implementar** `stepFigure.ts`. Projeção isométrica: `X = (x - z) · cos45`, `Yup = (x + 2y + z)/√6` na vista `below` e `(-x + 2y - z)/√6` na vista `above` (tela: `y = -Yup`); faces em `±1.5`. A marca é um preenchimento neutro com um símbolo (decisão do construtor).
- [ ] **Step 4: Painel.** No cartão de cada passo, junto do objetivo, a figura (cerca de 110–140 px) com uma legenda curta traduzida: "Visto por baixo" / "Visto por cima"; no passo 6, também a explicação da marca. Em tela estreita a figura vai abaixo do objetivo sem rolagem horizontal.
- [ ] **Step 5: README:** uma linha sobre a figura de cada passo.
- [ ] **Step 6: Rodar** `npx vitest run` e `npm run build`. Verificar no navegador (1024 e 375 px, PT e EN): as 7 figuras, a legenda, nenhum erro no console, troca de idioma.
- [ ] **Step 7: Commit** `feat: figura de cada passo no painel`.

## Self-Review

- Cobertura da spec: figura por passo, cinza, vistas por baixo/cima, marca do passo 6, i18n e teste de coerência (Task 1).
- Nomes consistentes: `figureFor`, `renderStepFigure`, `FigureSticker`, `FigureView`.
