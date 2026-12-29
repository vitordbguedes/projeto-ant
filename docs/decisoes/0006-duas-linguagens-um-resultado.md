# 6. Dois motores, um resultado

## Contexto

O site precisa funcionar sozinho no navegador, e uma operação de verdade precisa de banco e de planilha. São dois programas, em duas linguagens, com a mesma regra. A regra escrita duas vezes costuma virar duas regras.

## Opções

1. Um motor só, em Python, com o site chamando a API. O site deixaria de funcionar sem servidor.
2. Um motor só, em TypeScript, também no servidor. Simples, mas longe das ferramentas de quem trabalha com dados.
3. Dois motores e um arquivo de casos que os dois precisam acertar.

## Decisão

A terceira. Pesos e limites já moravam em `spec/rules.json`. O motor do site grava os casos em `spec/vetores/`: 91 cronogramas, 9 linhas de produto com 183 dias cada e um livro de auditoria inteiro. O motor em Python lê os mesmos casos e falha se um único valor diferir.

## Consequência

Mudar uma conta de um lado só quebra os testes. Duas diferenças entre as linguagens apareceram logo na escrita: o `round()` do Python arredonda o meio para o par, e o `sum()` compensa o erro de ponto flutuante. As duas contas foram escritas à mão em `api/ant/num.py`.

O preço é escrever cada conta duas vezes. Por isso a API só tem o que já precisa de banco: importação, fila, índice e livro.
