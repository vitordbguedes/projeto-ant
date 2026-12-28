# 1. A IA não calcula nenhum número

**Contexto.** Resumo automático com número errado é pior que resumo nenhum: quem lê decide em cima dele, e o erro soa tão seguro quanto o acerto.

**Opções.**
1. O modelo recebe os dados e escreve tudo, contas inclusive.
2. O modelo escreve e uma pessoa confere.
3. O código calcula, e o texto só pode citar o que já foi calculado.

**Decisão.** A terceira. O resumo atual é escrito por código. Um texto de modelo só entra se passar pelo verificador, que reprova número fora dos dados, unidade trocada, direção invertida e conta escondida na frase.

**Consequência.** O texto fica mais simples. O verificador não entende sentido: um número certo usado para dizer a coisa errada ainda passa, e isso está nos limites do site.
