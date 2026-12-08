# Simulador de Cubo de Rubik — v1.3 (design curto): figura de cada passo

Continua a v1.2 (publicada na `main`). **Aguardando aprovação.**

## Intenção

Um iniciante lê o objetivo de um passo e não sabe como o cubo deve ficar. Cada um dos 7 passos do método Fácil ganha uma figura "como deve ficar", em perspectiva, para dar visão espacial.

## Objetivo

- No cartão de cada passo, junto do objetivo, um cubinho em perspectiva (três faces visíveis) mostrando o resultado do passo.
- As peças que o passo ainda não exige ficam **cinza**; os centros aparecem sempre coloridos nas faces visíveis, para dar referência.
- Orientação fixa do app: verde na frente, vermelho à direita. Passos 1 a 3 (camada branca e camada do meio, embaixo) são **vistos por baixo**; passos 4 a 7, **vistos por cima**. Uma legenda curta diz de onde se olha.
- Passo 1 (cruz branca): as 4 arestas brancas com o branco para baixo e a outra cor de cada uma igual ao centro da lateral; cantos cinza.
- Passo 6 (cantos no lugar, talvez girados): os cantos de cima ganham uma marca de "no lugar, ainda pode estar virado", porque a cor para cima não é garantida.
- Texto alternativo e legenda em português e inglês.

## Não-objetivos

Figuras de casos (ponto, ângulo, linha); "mostrar objetivo" no cubo grande; figura que gira; mudar algoritmos, textos das dicas ou verificadores.

## Anti-objetivos

Figura que contradiz o "Verificar passo" ou a dica; imagem desenhada à mão que fique desatualizada; cartão que empurra os botões para fora da tela no celular.

## Abordagens

- **Escolhida pelo Rodrigo:** figura do resultado em cada passo ("a 1 dá uma visão espacial melhor").
- Descartadas por ora: resultado mais casos (cubo visto de cima, plano); objetivo no cubo 3D grande.

## Como construir (decisão minha)

Desenho em SVG gerado a partir do modelo do cubo (estado resolvido + quais peças cada verificador exige), sem arquivos de imagem e sem segunda cena 3D. Um teste confere, para cada passo, que os adesivos coloridos da figura são exatamente os das peças que o verificador daquele passo exige.

## Fica para o construtor

Tamanho e posição exata no cartão, tom do cinza, forma da marca do passo 6.
