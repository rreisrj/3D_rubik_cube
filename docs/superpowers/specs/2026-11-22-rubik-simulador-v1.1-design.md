# Simulador de Cubo de Rubik — v1.1 (design)

Continuação da v1 (`2026-11-22-rubik-simulador-design.md`, método Fácil, ramo `v1`). A v1.1 parte do código da v1 e não muda o que ela já faz, exceto onde dito abaixo.

## Intenção e porquê

O Rodrigo usa o simulador para aprender e decorar a resolução. Depois de usar a v1 ele notou quatro coisas que a separam de um cubo de verdade e de um bom tutorial:

1. As fatias do meio não giram. Um cubo real gira a camada do meio; além disso os métodos Médio e Difícil (futuros) usam M, E, S e os giros do cubo inteiro.
2. Cada passo do método diz o que fazer, mas não deixa **ver** o passo acontecendo.
3. Embaralhar é instantâneo e Desfazer não se parece com um movimento; um cubo de verdade se mexe.
4. O app é mudo. Som deve dar sensação de produto e de cubo de verdade.

Sucesso = ele abre o app, gira qualquer das 3 camadas em cada eixo com o mouse ou o dedo, aperta "Ver exemplo" num passo e vê o passo sendo feito sem perder o próprio cubo, embaralha e desfaz vendo o cubo girar, e tudo isso com som que ele pode silenciar.

## Objetivos

- **O1 Fatias e giros do cubo inteiro.** Movimentos `M E S` (fatias do meio) e `x y z` (cubo inteiro), com sufixos `'` e `2`, funcionando no modelo, na animação, no arrasto, no histórico/desfazer, nas aulas e na rede 2D.
- **O2 "Ver exemplo" em cada um dos 7 passos do método Fácil**, que mostra o passo sendo resolvido, animado, num cubo de demonstração, e **volta ao cubo do usuário exatamente como estava** quando acaba.
- **O3 Embaralhar e Desfazer animados**, na velocidade do HUD.
- **O4 Som** sintetizado no navegador (Web Audio), com botão de mudo sempre visível.

## Não-objetivos

- Conteúdo dos métodos Médio e Difícil (continuam "em breve"). A v1.1 só deixa o cubo pronto para eles.
- Dica no cubo real do usuário ("o que fazer agora"): exigiria um solucionador por passo. Fora.
- Gravações de áudio reais, controle de volume, música de fundo.
- Entrada de notação por texto/teclado para algoritmos longos. Só teclas para movimentos avulsos (ver O1).
- Cubos de outros tamanhos, modo de competição, placar.

## Anti-objetivos (falha mesmo que "funcione")

- Qualquer som que não possa ser silenciado, ou que toque antes do primeiro gesto do usuário, ou que quebre o app quando o áudio não existe.
- O usuário perder o próprio cubo ao usar "Ver exemplo" (o estado, o contador de jogadas e o cronômetro dele não mudam).
- "Verificar passo", "Decorar", a rede 2D e o cronômetro darem resultado errado depois que os centros deixam de ficar fixos.
- Animar o Embaralhar de um jeito que o usuário jogue por cima e desordene o cubo ou o cronômetro.

## Abordagens consideradas

**Fatias.**
- *(a) escolhida:* estender `Move` com `M E S x y z` no mesmo modelo de 26 peças (camada de índice 0, e "todas as camadas"), animação e arrasto reutilizam a fila existente.
- (b) rejeitada: emular M/E/S como combinações de giros de face e de cubo inteiro. Funciona no modelo mas a animação mostraria movimentos que não são o que o usuário fez.

**Som.**
- *(a) escolhida pelo Rodrigo:* sons sintetizados com Web Audio (sem arquivo, sem dependência). A estrutura permite trocar por gravações depois ("caso necessário vamos para o dois").
- (b) gravações mp3/ogg: mais realistas, mas exige achar/gravar com licença e deixa o app mais pesado.

**Exemplo por passo.**
- *(a) escolhida:* o botão toca uma demonstração animada (dados prontos por passo) num cubo de demonstração e depois sai da aula sozinho. Barato; reaproveita o modo aula.
- (b) fora: dica no cubo real (solucionador por passo).

## Decisões de design

### O1 Fatias e giros do cubo inteiro

- **Notação.** `M` gira a fatia entre L e R no sentido de `L`; `E` a fatia entre U e D no sentido de `D`; `S` a fatia entre F e B no sentido de `F`. `x` gira o cubo inteiro como `R`; `y` como `U`; `z` como `F`. Sufixos `'` e `2`. (Convenção padrão do mundo do cubo; o Rodrigo não escolheu, é decisão minha.)
- **Modelo.** Os 26 cubies continuam a única fonte de verdade. `Move.face` passa a aceitar `M E S x y z`; `layerOf` devolve o conjunto de camadas (`index` -1, 0 ou 1; "todas" para x/y/z). `applyMove`, `invertAlgorithm`, `parseAlgorithm`, `formatAlgorithm` ganham os novos símbolos; os testes antigos das 6 faces continuam passando sem mudança.
- **Centros deixam de ser fixos.** Hoje "resolvido" e os verificadores dos passos supõem centro de cada cor na posição de origem. Com M/E/S/x/y/z o cubo pode estar resolvido girado. Por isso a v1.1 introduz uma **normalização de orientação**: a partir de onde estão os 6 centros, calcula-se o giro do cubo inteiro que os recoloca na posição de origem, e `isSolved` e todos os `PREDICATES` olham o estado **normalizado**. Efeito: "Verificar passo", Decorar, Praticar e o cronômetro funcionam em qualquer orientação do cubo. `statesEqual` continua exato (peça a peça).
  **O giro de um centro em torno do próprio eixo é ignorado** em `isSolved` e nos `PREDICATES` (um centro tem uma só cor, então o giro é invisível; depois de M, E ou S ele pode ficar torcido com todos os adesivos certos, e isso tem que contar como resolvido). Só os centros têm essa tolerância; arestas e cantos continuam exigindo a orientação exata. Testes obrigatórios: `M M'`, `E E'`, `S S'` e combinações de fatias que terminam num cubo visualmente resolvido contam como resolvido. *(Decisão minha após a revisão do documento.)*
- **Rede 2D.** Mostra as peças onde elas estão (centros se movem); não precisa mudar além de aceitar o novo estado.
- **Arrasto.** A camada é escolhida pela célula arrastada: o arrasto numa peça de índice 0 do eixo de giro gira a **fatia do meio** daquele eixo; nas de índice ±1, a face, como hoje. Giro do cubo inteiro **não** é por arrasto (a câmera orbita como hoje); `x y z` ficam nas teclas.
- **Teclas.** Cada movimento `M E S x y z` (e, porque custa o mesmo, `U D L R F B`) ganha uma tecla; Shift = anti-horário. Só vale com o foco fora de campos de texto. O mapa exato e a dica na tela são do construtor.
- **Aulas.** As aulas, o Praticar e o Decorar já aceitam qualquer `Move`; os algoritmos atuais não usam fatias e não mudam. O `Demonstrar` e o `Praticar` devem funcionar com algoritmos que usem os novos símbolos (para os métodos futuros), coberto por testes com algoritmos de exemplo.

### O2 "Ver exemplo" por passo

- Cada passo ganha um botão "Ver exemplo" (rótulo e `aria-label` com o nome do passo, ex.: "Ver exemplo: Cruz branca").
- Dados por passo: `exemplo = { preparo: Move[], solucao: Move[] }`. `preparo` leva um cubo resolvido a um estado em que **os passos anteriores estão prontos e este não**; `solucao` são jogadas, usando os algoritmos que o método já ensina (e giros de face), que levam ao estado em que o verificador do passo é verdadeiro. Os dados são escritos por busca offline (já existe a busca limitada por passo nos testes de suficiência) e **fixados por teste**: para cada passo, `verificador(preparo)` é falso, os anteriores são verdadeiros e `verificador(preparo + solucao)` é verdadeiro.
- Reproduz pelo mesmo modo aula (estado separado do cubo do usuário), na velocidade de demonstração, com a mesma moldura de câmera "Verde na frente, amarelo em cima" e o destaque do movimento atual. Ao terminar, **sai sozinho** para o cubo do usuário, com o mesmo estado, contador e cronômetro. Há botão de interromper ("Voltar ao meu cubo"), que já existe.
- Um exemplo não marca o passo como feito e não conta como prática.
- **Se o usuário já está numa aula** (Demonstrar, Praticar ou Decorar), "Ver exemplo" **encerra a aula atual de forma limpa** (mesmo caminho do "Voltar ao meu cubo", incluindo o `onExit` da aula) e só então toca o exemplo, que ao terminar volta ao cubo livre do usuário. Não há pilha de aulas. *(Decisão minha após a revisão do documento.)*

### O3 Embaralhar e Desfazer animados

- **Embaralhar.** As jogadas do embaralhamento são aplicadas ao modelo de uma vez e animadas em sequência numa velocidade própria rápida (não a lenta de demonstração; limite superior de duração total, ex.: ~2,5 s para 20 jogadas — valor é do construtor). Não contam no contador de jogadas e o cronômetro só começa na primeira jogada do usuário depois (comportamento da v1 preservado). Enquanto anima, o arrasto fica desabilitado ou entra na fila sem se perder (a v1 já garante que nenhuma jogada se perde).
- **Desfazer.** Passa a animar o giro inverso com a mesma fila de qualquer jogada.
- **Resetar** continua instantâneo (decisão minha: pedido era só embaralhar e desfazer; muda barato se ele quiser).
- Em modo aula, Embaralhar/Resetar continuam encerrando a aula (v1).

### O4 Som

- **Mecanismo.** Um módulo de áudio com `AudioContext` criado/retomado no primeiro gesto do usuário (`pointerdown`/`keydown`). Se o navegador não tem Web Audio ou o contexto falha, o app funciona mudo, sem erro.
- **Eventos e sons** (sintetizados com osciladores/ruído filtrado e envelope curto; timbre exato é do construtor, a intenção é que soe bem):
  - giro de face ou fatia: estalo curto de plástico; variação leve de tom por giro para não cansar; um pouco mais grave para fatia/2 giros;
  - embaralhar: chacoalhar (os próprios estalos em sequência rápida);
  - desfazer: estalo mais suave;
  - Praticar/Decorar acerto de passo: tom curto agradável; erro: tom grave curto; fim do algoritmo (concluído): acorde de 2–3 notas;
  - passo marcado "Feito" / "Verificar passo" = sim: pequeno arpejo; "Ainda não": tom neutro;
  - cubo resolvido: melodia curta de vitória;
  - limite de eventos simultâneos para não saturar.
- **Controle.** Botão de som/mudo no HUD, sempre visível, com `aria-pressed` e rótulo; a escolha persiste em `localStorage` (chave versionada `rubik-simulador:audio:v1`, falha de `localStorage` = padrão ligado, sem erro). **Padrão: ligado, volume baixo.** Sem controle de volume.
- Sons de aula (Demonstrar/Exemplo) tocam o estalo de cada jogada como nas jogadas normais.

## Restrições globais

Todas as da v1: estático no navegador, sem framework de UI, só `three` como dependência de runtime (**o áudio usa a Web Audio API nativa, sem biblioteca**), interface em pt-BR, notação padrão, testes do modelo antes da implementação, esquema de cores e convenção de eixos da v1 (R=+x, U=+y, F=+z; branco embaixo).

## Pontos de atenção para a revisão (o que a spec não cobre mas um usuário vai encontrar)

1. Resolver o cubo **girado** (por M/E/S/x/y/z) e ver "Resolvido", "Verificar passo" e o cronômetro corretos.
2. Desfazer de um movimento de fatia/cubo inteiro volta exatamente ao estado anterior (modelo e visual).
3. Soltar um arrasto no meio de uma animação de Embaralhar ou de Desfazer: nenhuma jogada se perde, estado final correto.
4. "Ver exemplo" durante uma aula, durante o Praticar, ou com uma animação do usuário em curso: não corrompe o cubo do usuário.
5. Áudio indisponível, bloqueado ou `localStorage` quebrado: o app roda e não lança erro.

## Fica para o construtor

Mapa exato de teclas e onde mostrar a dica; timbres e durações; velocidade/duração total do embaralhar animado; a escolha dos estados de exemplo; layout do botão de som.
