# Simulador de Cubo de Rubik — v1.2 (design curto)

Continua a v1.1 (publicada em `https://github.com/rreisrj/3D_rubik_cube.git`, ramo `main`). Aprovado pelo Rodrigo na conversa de 2026-11-25 ("Plano aprovado"). Parte do código da v1.1 e não muda o que ela faz, exceto onde dito.

## Intenção

Depois de usar a v1.1 o Rodrigo achou o app "muito bom" (animação e som) e pediu quatro melhorias para quem está começando: saber qual peça vai girar antes de arrastar, entender a notação, poder usar o app em inglês e ter instruções do método Fácil mais claras. Sucesso = um iniciante que nunca viu a notação consegue seguir o método Fácil só pelo app, em português ou em inglês.

## Objetivos

- **H1 Destaque ao passar o mouse.** A peça sob o ponteiro (e, durante o arrasto, a peça agarrada) fica levemente mais clara. No toque aparece só durante o toque. Some ao sair do cubo, ao começar uma animação de giro que a envolve e em aulas travadas (`inputLocked`). Só destaca a peça, não a camada (a camada só é conhecida depois que o arrasto define a direção).
- **H2 Legenda da notação,** abaixo da dica de teclas, recolhível (`<details>`), com uma frase curta por símbolo: `R L U D F B` (faces, horário visto de fora), `'` (sentido contrário), `2` (meia-volta), `M E S` (fatias do meio, com qual face cada uma acompanha), `x y z` (cubo inteiro). Aparece nos dois idiomas.
- **H3 Idioma EN/PT.** Botão `EN | PT` sempre visível no HUD. Todo texto visível passa a existir nos dois idiomas: HUD, painel, mensagens de Praticar/Decorar/Verificar passo, nomes e textos dos passos e algoritmos, rótulos de acessibilidade, `title`s, `<html lang>` e o título da página. Dicionário próprio (sem biblioteca), escolha guardada em `localStorage` (`rubik-simulador:lang:v1`), padrão = idioma do navegador (`en*` → inglês, senão português). Trocar de idioma remonta o HUD e o painel; uma aula em curso é encerrada de forma limpa; o cubo do usuário, o contador, o cronômetro, o progresso dos passos e o Decorar não mudam. O README continua em português.
- **H4 Instruções do método Fácil mais claras.** Reescrever título, objetivo e dica dos 7 passos (e o nome dos algoritmos) a partir da comparação com tutoriais de iniciante reconhecidos (Ruwix e o guia oficial da Rubik's), **em palavras próprias** (nada copiado), estruturados para iniciante: o que você quer ver no fim, onde segurar o cubo, o que fazer em passos curtos, como saber que acabou. Os algoritmos, os `setup` e os verificadores **não mudam** e continuam fixados pelos testes. O texto da cruz branca esclarece que o centro branco fica embaixo e que a cor lateral de cada aresta combina com o centro da lateral. Os dois idiomas são escritos juntos.

## Não-objetivos

Médio/Difícil; mais idiomas além de EN/PT (a estrutura permite, não entra); tradução do README; dica no cubo real; destaque da camada inteira antes do arrasto.

## Anti-objetivos

Trocar de idioma corromper o estado do usuário ou deixar texto misturado na tela; texto em português que sobrou num app em inglês; destaque que atrapalha o arrasto ou deixa uma peça "acesa" para sempre; dica que contradiz os algoritmos fixados pelos testes.

## Abordagens consideradas

- **i18n:** (a) escolhida: dicionário próprio tipado (chaves definidas pelo português; o TypeScript exige o inglês completo; teste confere os mesmos marcadores `{n}` nos dois). (b) biblioteca de i18n: rejeitada, dependência nova sem necessidade.
- **Textos do método:** (a) escolhida: `facil.ts` guarda só ids, algoritmos e verificadores; títulos, objetivos, dicas e nomes vão para o dicionário por id. (b) objetos `{pt, en}` dentro de `facil.ts`: rejeitada, mistura dados com texto e dobra o arquivo.
- **Troca de idioma:** (a) escolhida: remontar HUD e painel. (b) atualizar nós de texto um a um: rejeitada, muitos pontos e fácil esquecer um.
- **Destaque:** (a) escolhida: sobreposição translúcida por peça, ligada/desligada. (b) clonar materiais por peça: rejeitada, os materiais são compartilhados entre peças.

## Restrições

As da v1/v1.1 (estático, só `three` em runtime, TDD na lógica pura, convenção de eixos, cores). Aviso de privacidade: a fonte das comparações de H4 é pública; guardar só links de referência no README.

## Fica para o construtor

Formato exato da legenda e do botão EN/PT; cor/opacidade do destaque; redação final dos textos (revisada pelo Rodrigo).
