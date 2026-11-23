# Simulador de Cubo Mágico (v1: método Fácil)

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

- **Girar camadas arrastando as faces** do cubo. Arrastar o fundo gira a câmera.
- **Planificação 2D**, sempre sincronizada com o cubo.
- **Embaralhar, Resetar e Desfazer**, contador de jogadas e timer. O timer começa na primeira jogada depois de embaralhar e para ao resolver.
- **Painel de passos**:
  - seletor de método por dificuldade (Médio e Difícil aparecem como "em breve");
  - os 7 passos do Fácil, com objetivo e dica;
  - marca manual de "feito", guardada no navegador; o primeiro passo não feito aparece como "próximo";
  - botão **Verificar passo**, que confere o cubo mostrado agora.
- Para cada algoritmo:
  - **Demonstrar**: monta o estado inicial do passo e executa o algoritmo em câmera lenta, destacando o movimento atual. Tem Pausar/Continuar, Parar e Repetir. A velocidade escolhida no HUD não muda.
  - **Praticar**: monta o estado inicial e confere cada movimento seu, mostrando o próximo esperado. Um movimento errado é desfeito sozinho e conta como erro. No fim aparece "Algoritmo concluído" com o número de erros. Reiniciar começa de novo.
  - **Decorar**: repetição espaçada em 3 caixas. A caixa 1 mostra a notação; a caixa 2 mostra só o nome e o objetivo do passo; a caixa 3 mostra só o nome (de memória). Você executa no cubo e acerta se terminar sem erros e sem clicar em "Ver notação"; pular conta como erro. O progresso aparece em "Meu treino", fica no `localStorage` e sobrevive a recarregar a página.
- **Modo aula**: Demonstrar, Praticar e Decorar mostram um cubo separado da sua partida.
  - As jogadas da aula não contam no contador e não mexem no timer, que fica congelado.
  - "Voltar ao meu cubo" restaura a partida exatamente como estava.
  - Embaralhar ou Resetar durante a aula encerram a aula.

## Convenção de cores e orientação

Segure o cubo com **branco embaixo (D)**, **amarelo em cima (U)** e **verde na frente (F)**. A notação é a padrão: `R L U D F B`, com `'` para anti-horário e `2` para meia volta. O sentido é sempre visto olhando de frente para a face.

## Métodos são dados

Cada método é um arquivo em `src/methods/` (por exemplo `src/methods/facil.ts`) no formato `MethodDef` de `src/methods/types.ts`. O simulador só lê esses dados.

Para adicionar um método:

1. Crie `src/methods/<id>.ts` exportando um `MethodDef` com:
   - `id` e `nome`;
   - `nivel` (`facil`, `medio` ou `dificil`);
   - `disponivel: true`;
   - a lista de `passos`.
2. Cada passo (`StepDef`) tem:
   - `titulo`, `objetivo` e `dica`;
   - `verificador`: um id de `PREDICATES`, em `src/cube/predicates.ts`;
   - `algoritmos`.
3. Cada algoritmo (`AlgorithmDef`) tem:
   - `id` único e `nome`;
   - `notacao`;
   - `setup`: movimentos a partir do cubo resolvido que montam o estado inicial (em geral, a inversa da notação);
   - `repeticoes`, opcional;
   - `alvo`: o predicado que deve passar a valer;
   - `preserva`: os predicados que não podem quebrar.
4. Registre o método em `METHODS` (`src/methods/index.ts`), no lugar do item "em breve" do mesmo nível.
5. Rode `npm test`. Os testes de métodos conferem que cada algoritmo, aplicado ao `setup`, atinge o `alvo` e preserva o que declara. Os ids de algoritmo entram sozinhos no Decorar.

Se um passo precisar de um verificador novo, adicione o predicado em `src/cube/predicates.ts`, com teste.

## Estrutura

- `src/cube/`: modelo do cubo (estado, notação, planificação e predicados), em lógica pura.
- `src/render/`: vista 3D (Three.js), fila de animação, arrastar e planificação 2D.
- `src/controller.ts`: liga o modelo à vista e cuida do timer e do modo aula.
- `src/practice/`:
  - Praticar: conferidor e ligação ao Controller;
  - Demonstrar: player;
  - Decorar: caixas e fluxo do cartão.
- `src/ui/`: HUD, painel lateral e progresso dos passos.

## Limitações conhecidas (v1)

- Só o método Fácil tem conteúdo. Médio e Difícil estão marcados como "em breve".
- Não há giro de fatias do meio (M, E, S) nem rotação do cubo inteiro por gesto (x, y, z). As dicas dizem quando girar o cubo todo, e arrastar no fundo gira só a câmera.
- O passo 1 (cruz branca) não tem algoritmo: é intuitivo.
- Não há detecção automática do passo em que você está. Use "Verificar passo" e a marca de "feito".
- O treino do Decorar e as marcas de "feito" ficam só neste navegador (`localStorage`), sem sincronização.
- A planificação 2D é só exibição.
- No celular, o cubo ocupa a parte de cima da tela e o painel rola embaixo. Para rolar o painel, toque no painel, porque o toque no cubo gira camadas ou a câmera.
- O build passa de 500 kB (Three.js). O Vite avisa, mas isso não afeta o uso.
