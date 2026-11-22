# Simulador de Cubo de Rubik para aprender — Design (v1: método Fácil)

Data: 2026-11-22 · Autor: Rodrigo Reis + Claude · Status: aguardando aprovação

## Intenção e porquê

Rodrigo quer **aprender a resolver o cubo de Rubik e decorar os algoritmos mais usados**. O simulador é uma ferramenta de estudo, não um solver que resolve por ele. O cubo virtual deve se comportar como o cubo real em 3D. Referência visual: app "Rubik's 3D" (cubo 3D central, planificação 2D ao vivo, contador de movimentos, timer, botões de embaralhar/resetar).

Nível do usuário: ainda não respondido explicitamente; assumimos iniciante (o método Fácil cobre isso). O seletor de métodos permite crescer depois.

## Objetivos

1. Cubo 3x3 em 3D no navegador, com giro de câmera e **arrastar as faces para girar camadas**, animado.
2. Planificação 2D sempre sincronizada com o cubo 3D.
3. **Painel lateral de passos** do método escolhido: lista de passos, objetivo de cada um, algoritmos em notação padrão.
4. Para cada algoritmo: **Demonstração** (o cubo executa em câmera lenta, movimento atual destacado), **Praticar** (o usuário executa e o app confere cada movimento) e **Decorar** (treino com repetição até fixar).
5. **Seletor de método** por dificuldade: Fácil, Médio, Difícil. Na v1 só o **Fácil** (camada por camada) tem conteúdo; os outros aparecem como "em breve".
6. Embaralhar, resetar, desfazer, contador de movimentos e timer.

## Não-objetivos (v1)

- Médio (CFOP simplificado) e Difícil (CFOP completo): ficam para versões seguintes. Roux e ZZ também.
- Solver automático (Kociemba) e detecção automática do passo em que o usuário está.
- Backend, contas, sincronização, mobile nativo.
- Outros tamanhos de cubo (2x2, 4x4).

## Anti-objetivos (seria fracasso mesmo "funcionando")

- Um cubo cujos movimentos não correspondam ao cubo real (estados impossíveis, algoritmo que "não volta").
- Um app que apenas resolve sozinho sem ensinar.
- Conteúdo de método misturado ao código, a ponto de adicionar um método exigir mexer no simulador.

## Restrições

- Roda 100% no navegador, estático, sem custo recorrente nem dados externos.
- Sem tecnologia nova além do necessário (decisão de Rodrigo: princípio de questionar novas tecnologias). Painel em TypeScript puro, sem framework de UI.
- Testes automáticos do modelo do cubo antes da implementação (testar antes de implementar).
- Interface em português do Brasil; notação de movimentos padrão (R, L, U, D, F, B, com `'` e `2`).
- A pasta do projeto não é repositório git (decisão de versionamento fica com o builder; sugerir `git init`).

## Abordagens consideradas

| | Abordagem | Trade-off |
|---|---|---|
| **A (escolhida)** | Web app próprio: Vite + TypeScript + Three.js, modelo de cubo escrito do zero | Mais trabalho inicial, mas controle total de prática/treino e visual; sem dependência grande |
| B | Web app com `cubing.js` | Mais rápido, porém menos controle sobre o modo praticar e o visual; dependência grande para algo pequeno |
| C | App nativo Apple (SceneKit/SwiftUI) | Só Apple, mais pesado de manter, sem ganho para o objetivo |

Escolha de Rodrigo: **A**, por ser a que melhor garante "funciona como o cubo real".

## Decisões de design

Decididas por Rodrigo:
- Foco em aprender e decorar algoritmos, com painel de passos ao lado do cubo.
- Seletor de método com níveis Fácil / Médio / Difícil.
- Começar pelo Fácil.
- Abordagem A (Vite + TS + Three.js).

Minhas chamadas (a confirmar na leitura):
- **Modelo de estado**: cada uma das 26 peças tem posição e orientação; todo giro de camada atualiza o modelo e a animação 3D apenas reflete o modelo. A planificação 2D é derivada do mesmo modelo.
- **Métodos como dados**: cada método é um arquivo (JSON ou TS) com passos, textos e algoritmos em notação. O simulador só lê esse formato.
- **Método Fácil** = camada por camada com ~7 passos: cruz da 1ª camada, cantos da 1ª camada, arestas da 2ª camada, cruz da última camada, orientar a cruz/arestas, posicionar cantos, orientar cantos. Algoritmos e textos finais definidos pelo builder a partir de fontes didáticas padrão e **verificados nos testes** (cada algoritmo deve produzir exatamente o efeito descrito).
- **Decorar**: repetição espaçada simples (algoritmo mostrado só pela notação, depois pelo nome, depois de memória) com contagem de acertos guardada no `localStorage`.
- **Visual**: tema escuro como na referência, peças com cantos arredondados.

## Calls adicionais após revisão (decididos por Claude, a confirmar)

- **Praticar**: cada algoritmo no arquivo do método tem um `setup` (estado inicial exato que o passo espera, descrito como movimentos a partir do cubo resolvido). O app confere por prefixo: movimento certo avança; movimento errado é sinalizado, desfeito e contado como erro. Ao terminar, o algoritmo conta como feito se o **estado final** do cubo for igual ao esperado, então sequências equivalentes são aceitas.
- **Efeito dos algoritmos**: cada algoritmo declara `efeito` (permutação esperada) e `preserva` (quais peças não podem mudar). Os testes automáticos checam os dois, não só a permutação.
- **Passos**: cada passo tem um botão "Verificar passo" (validador simples, por exemplo "a cruz está resolvida?") e uma marca manual de "feito". Não há detecção automática do passo atual. Aceite da v1: um teste automático que executa a solução completa de um cubo embaralhado passo a passo, mais uma rodada manual do Rodrigo.
- **Decorar**: três estágios por algoritmo (notação, nome, de memória). "De memória" significa executar o algoritmo no cubo, reaproveitando o motor do Praticar. Agenda simples de 3 caixas (acertou sobe, errou volta à primeira). Guardado no `localStorage` por id de algoritmo: caixa, acertos, erros, último uso, com chave versionada.
- **Conjunto de algoritmos do Fácil**: o conjunto padrão de iniciantes (por exemplo `R U R' U'`, Sune, algoritmos de aresta da 2ª camada, de cruz e de posicionar/orientar cantos da última camada). Fica nos dados, então Rodrigo pode trocar por outro conjunto editando o arquivo.
- **Planificação 2D**: somente exibição na v1.
- **Desfazer**: um movimento por vez, remove o último do histórico e decrementa o contador; o timer não é afetado; no modo Praticar, volta o conferidor um passo.

## Deixado para o builder

- Estrutura de pastas, nomes de módulos, biblioteca de testes (sugestão: Vitest).
- Detalhes da animação (easing, velocidade padrão e opções), controles de câmera e UX do arrastar.
- Textos pedagógicos de cada passo e a escolha final de qual conjunto de algoritmos iniciantes usar.
- Como organizar o formato de dados dos métodos, mantendo o requisito "novo método = novo arquivo".
- Atalhos de teclado e acessibilidade.

## Critério de pronto da v1

- Todos os 6 movimentos de face (e inversos/duplos) passam nos testes de modelo, incluindo identidade ao repetir (`R` 4x, `(R U R' U')` 6x).
- Embaralhar e resetar funcionam; estados gerados são sempre alcançáveis.
- Cada algoritmo do método Fácil tem demonstração, prática e treino, e seu efeito é testado automaticamente.
- Um iniciante consegue seguir os 7 passos no painel e resolver o cubo.
