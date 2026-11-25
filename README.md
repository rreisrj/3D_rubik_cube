# Simulador de Cubo Mágico (v1.1: método Fácil)

Simulador de cubo de Rubik 3x3 no navegador para **aprender a resolver e decorar algoritmos**. Não é um solver. O cubo 3D se comporta como o real, e um painel lateral ensina o método camada por camada, passo a passo, com Demonstrar, Praticar e Decorar para cada algoritmo.

Feito com Vite, TypeScript (strict) e Three.js, com testes em Vitest. Roda 100% no navegador, sem backend.

## Como rodar

```bash
npm install      # instala as dependências
npm run dev      # servidor de desenvolvimento (http://localhost:5173)
npm test         # testes automáticos (Vitest)
npm run build    # checagem de tipos e build estático em dist/
```

## O que dá para fazer

- **Girar camadas arrastando as faces** do cubo, inclusive a **fatia do meio** (arrastar no meio de uma face). Arrastar o fundo gira a câmera. Fatias e giros do cubo inteiro também são animados.
- **Planificação 2D**, sempre sincronizada com o cubo.
- **Embaralhar, Resetar e Desfazer**, contador de jogadas e timer. O timer começa na primeira jogada depois de embaralhar e para ao resolver (o chip "Resolvido" aparece mesmo com o cubo girado inteiro: x/y/z, ou fatias e faces que equivalem a um giro). **Embaralhar é animado** (você vê as jogadas acontecerem, e pode jogar por cima), e **Desfazer também anima** a jogada desfeita, inclusive de fatias.
- **Painel de passos**:
  - seletor de método por dificuldade (Médio e Difícil aparecem como "em breve");
  - os 7 passos do Fácil, com objetivo e dica;
  - marca manual de "feito", guardada no navegador; o primeiro passo não feito aparece como "próximo";
  - botão **Verificar passo**, que confere o seu cubo, mesmo durante uma aula (vale com o cubo girado);
  - botão **Ver exemplo** em cada passo: mostra a solução do passo num cubo de demonstração e volta sozinho ao seu cubo. Se uma aula estiver aberta, ela é encerrada.
- Para cada algoritmo:
  - **Demonstrar**: monta o estado inicial do passo e executa o algoritmo em câmera lenta, destacando o movimento atual. Tem Pausar/Continuar, Parar e Repetir. A velocidade escolhida no HUD não muda.
  - **Praticar**: monta o estado inicial e confere cada movimento seu, mostrando o próximo esperado. Um movimento errado é desfeito sozinho e conta como erro. No fim aparece "Algoritmo concluído" com o número de erros. Reiniciar começa de novo.
  - **Decorar**: repetição espaçada em 3 caixas. A caixa 1 mostra a notação; a caixa 2 mostra só o nome e o objetivo do passo; a caixa 3 mostra só o nome (de memória). Você executa no cubo e acerta se terminar sem erros e sem clicar em "Ver notação"; pular conta como erro. O progresso aparece em "Meu treino", fica no `localStorage` e sobrevive a recarregar a página.
- **Modo aula**: Demonstrar, Praticar e Decorar mostram um cubo separado da sua partida.
  - As jogadas da aula não contam no contador e não mexem no timer, que fica congelado.
  - "Voltar ao meu cubo" restaura a partida exatamente como estava.
  - Embaralhar ou Resetar durante a aula encerram a aula.

## Teclas

Letra minúscula gira no sentido horário; **Shift + letra** gira no anti-horário. Não funcionam enquanto você digita em um campo, nem com Ctrl, Cmd ou Alt.

| Tecla | Movimento | O que gira |
| --- | --- | --- |
| `r` / `l` | R / L | camada direita / esquerda |
| `u` / `d` | U / D | camada de cima / de baixo |
| `f` / `b` | F / B | camada da frente / de trás |
| `m` | M | fatia do meio, entre L e R (sentido de L) |
| `e` | E | fatia do meio, entre U e D (sentido de D) |
| `s` | S | fatia do meio, entre F e B (sentido de F) |
| `x` | x | cubo inteiro, como R |
| `y` | y | cubo inteiro, como U |
| `z` | z | cubo inteiro, como F |

Ex.: `Shift+M` faz M'. No toque, arraste a fatia na tela.

## Som

Sons sintetizados no próprio navegador (Web Audio, sem arquivos de áudio): jogada, fatia, desfazer, acerto e erro (no Praticar e no Decorar), fim do algoritmo, marcar passo, cubo resolvido e os sons próprios do **Verificar passo** (certo e errado). O áudio só começa depois do primeiro clique ou toque na página (regra dos navegadores).

O botão **Som**, sempre visível na barra, liga e silencia; a escolha fica no `localStorage` (`rubik-simulador:audio:v1`) e vale depois de recarregar.

Para ouvir um som isoladamente, no console do navegador (só no `npm run dev`, depois de um clique na página):

```js
rubik.sound.play('solved')
```

Eventos: `move`, `slice`, `undo`, `ok`, `wrong`, `done`, `stepYes`, `stepNo`, `stepDone`, `solved`.

## Convenção de cores e orientação

Segure o cubo com **branco embaixo (D)**, **amarelo em cima (U)** e **verde na frente (F)**. A notação é a padrão: `R L U D F B`, com `'` para anti-horário e `2` para meia volta. O sentido é sempre visto olhando de frente para a face.

## Métodos são dados

Cada método é um arquivo em `src/methods/` (por exemplo `src/methods/facil.ts`) no formato `MethodDef` de `src/methods/types.ts`. O simulador só lê esses dados. Os textos (nome do método, título, objetivo e dica de cada passo, nome de cada algoritmo) não ficam nesse arquivo: ficam nos dicionários `src/i18n/pt.ts` e `src/i18n/en.ts`, pela id.

Para adicionar um método:

1. Crie `src/methods/<id>.ts` exportando um `MethodDef` com:
   - `id`;
   - `nivel` (`facil`, `medio` ou `dificil`);
   - `disponivel: true`;
   - a lista de `passos`.
2. Cada passo (`StepDef`) tem:
   - `id`;
   - `verificador`: um id de `PREDICATES`, em `src/cube/predicates.ts`;
   - `algoritmos`;
   - `exemplo`, opcional: `preparo` e `solucao` do "Ver exemplo" (sem ele, o exemplo vem do primeiro algoritmo).
3. Cada algoritmo (`AlgorithmDef`) tem:
   - `id` único;
   - `notacao`;
   - `setup`: movimentos a partir do cubo resolvido que montam o estado inicial (em geral, a inversa da notação);
   - `repeticoes`, opcional;
   - `alvo`: o predicado que deve passar a valer;
   - `preserva`: os predicados que não podem quebrar.
4. Escreva os textos nos dois dicionários, com as mesmas chaves: `method.<id>.nome`, `step.<id>.titulo`, `step.<id>.objetivo`, `step.<id>.dica` e `alg.<id>.nome`. A dica tem três blocos, um por linha (`\n`), com os rótulos `dica.label.hold`, `dica.label.do` e `dica.label.done` ("Como segurar", "O que fazer", "Pronto quando"), 2 a 5 passos numerados e no máximo 650 caracteres.
5. Registre o método em `METHODS` (`src/methods/index.ts`), no lugar do item "em breve" do mesmo nível.
6. Rode `npm test`. Os testes de métodos conferem que cada algoritmo, aplicado ao `setup`, atinge o `alvo` e preserva o que declara. Os testes de textos conferem as chaves nos dois idiomas e o formato das dicas. Os ids de algoritmo entram sozinhos no Decorar.

Se um passo precisar de um verificador novo, adicione o predicado em `src/cube/predicates.ts`, com teste.

## Estrutura

- `src/cube/`: modelo do cubo (estado, notação, planificação e predicados), em lógica pura.
- `src/render/`: vista 3D (Three.js), fila de animação, arrastar e planificação 2D.
- `src/controller.ts`: liga o modelo à vista e cuida do timer e do modo aula.
- `src/practice/`:
  - Praticar: conferidor e ligação ao Controller;
  - Demonstrar: player;
  - Decorar: caixas e fluxo do cartão;
  - Ver exemplo: `exampleRunner.ts` toca a solução do passo (dados em `src/methods/exemplo.ts`).
- `src/audio/`: som sintetizado (Web Audio) e botão de mudo.
- `src/ui/`: HUD, painel lateral e progresso dos passos.

## Limitações conhecidas (v1.1)

- Só o método Fácil tem conteúdo. Médio e Difícil continuam marcados como "em breve".
- Não há dica para o cubo real (por exemplo, indicar a próxima jogada a partir de um cubo físico).
- Os sons são sintetizados; não há gravações de áudio.
- O giro do cubo inteiro (x, y, z) é por teclado; arrastar no fundo gira só a câmera.
- O passo 1 (cruz branca) não tem algoritmo: é intuitivo.
- Não há detecção automática do passo em que você está. Use "Verificar passo" e a marca de "feito".
- O treino do Decorar e as marcas de "feito" ficam só neste navegador (`localStorage`), sem sincronização.
- A planificação 2D é só exibição.
- No celular, o cubo ocupa a parte de cima da tela e o painel rola embaixo. Para rolar o painel, toque no painel, porque o toque no cubo gira camadas ou a câmera.
- O build passa de 500 kB (Three.js). O Vite avisa, mas isso não afeta o uso.

## Referências

As instruções do método Fácil (títulos, objetivos, dicas e nomes dos algoritmos, em português e inglês) foram escritas nas palavras do próprio app, depois de comparar a ordem dos passos, o jeito de segurar o cubo e as regras de decisão com estes guias públicos de iniciante. Nenhum trecho foi copiado; os algoritmos continuam os do app, conferidos pelos testes.

- Ruwix, método de iniciante: <https://ruwix.com/the-rubiks-cube/how-to-solve-the-rubiks-cube-beginners-method/>
- Guia oficial da Rubik's: <https://rubiks.com/solve-guide>
