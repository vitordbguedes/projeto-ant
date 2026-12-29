# Arquitetura

## Visão geral

```mermaid
flowchart LR
  subgraph produz[Quem produz os dados]
    sim[Simulador com semente]
    own[Minha operação<br/>formulário e CSV]
  end
  subgraph motor[Motor, sem tela e sem rede]
    align[Align<br/>caminho crítico]
    nest[Nest<br/>carta de controle]
    desk[Mesa de decisão]
    trust[Trust<br/>histórico das fontes]
    livro[Livro de auditoria]
  end
  spec[(spec/<br/>pesos e regras)] --> motor
  sim -->|campanhas e menções| align
  sim -->|contagens por dia| nest
  own -->|campanhas| align
  own -->|contagens por dia| nest
  align -->|falta de estoque prevista| nest
  align --> desk
  nest --> desk
  trust -->|taxa de acerto| desk
  desk -->|caso, escolha, medição| livro
  livro --> trust
  motor -->|Snapshot| telas[Telas]
  pessoa((Pessoa)) -->|decide| desk
  telas --> pessoa
```

## O contrato

`Snapshot` ([`web/src/core/snapshot.ts`](../web/src/core/snapshot.ts)) é o único formato que as telas leem: campanhas, menções, casos, livro e verba. Quem produz os dados não aparece nas telas, e por isso trocar o simulador por outra origem não muda nenhuma delas.

## A API

`api/` repete em Python as contas que precisam de banco: cronograma, fila, índice, alerta, causa e livro. A importação valida a planilha inteira antes de gravar. O índice de 7 dias é uma janela em SQL sobre as contagens somadas, e um gatilho recusa alterar ou apagar registro do livro. Os dois motores são comparados caso a caso ([decisão 6](decisoes/0006-duas-linguagens-um-resultado.md)).

O contrato já prevê a origem `api`, mas hoje as telas só recebem dados do simulador e de Minha operação.

## Minha operação

`core/own.ts` guarda o que a pessoa preenche e monta um `Snapshot` com origem `imported`. As telas são as mesmas da simulação. Três diferenças:

- Guarda datas, e não "faltam 3 dias": a previsão de término continua certa amanhã sem ninguém editar.
- Quem registra a medição é a pessoa. Uma data digitada errado não vira histórico sozinha.
- A leitura das menções para no último dia da planilha. Dia sem planilha não é dia sem reclamação.

A operação fica no `localStorage`. O arquivo salvo só reabre se estiver inteiro e com os hashes do livro certos. Isso pega um registro alterado por engano ou por outra pessoa, mas não quem refaz o livro inteiro: para isso seria preciso um servidor.

## Um dia na operação

1. O dia avança. Os times relatam as tarefas e as menções do dia entram na série.
2. A mesa mede as decisões que venceram: 7 dias depois, no Nest; quando a tarefa termina, no Align.
3. A mesa abre os casos novos. No Nest, no segundo dia seguido acima do limite. No Align, com risco de 60 ou mais e pelo menos 2 dias de atraso.
4. A pessoa escolhe uma saída. A projeção sem ação é gravada no livro **antes** da escolha valer.
5. Nada mais acontece sem uma pessoa. O sistema não executa ação nenhuma sozinho.

## Partes

| Parte | Arquivo | Ideia central |
|---|---|---|
| Cronograma | `core/align.ts` | CPM com o realizado. O plano sai das durações combinadas; a previsão, do que já aconteceu e do que falta segundo cada time |
| Carta de controle | `core/nest.ts` | O limite muda com o volume do dia. Dias de alerta ficam fora da base, para a crise não virar o novo normal |
| Causa | `core/nest.ts` | A variação do índice se divide entre as causas sem sobra. Por canal, separa "falaram pior" de "falaram mais" (Kitagawa) |
| Projeção | `core/nest.ts` | A altura da crise vem dos dias observados e a forma, das crises já encerradas. Se falta estoque, o prazo vem do cronograma |
| Mesa | `core/desk.ts` | Abre caso, guarda evidência, registra a escolha, confere o resultado |
| Confiança | `core/trust.ts` | Intervalo de Wilson de 90%. Duas de duas não passa na frente de catorze de dezoito |
| Livro | `core/ledger.ts` | Cada registro leva o hash SHA-256 do anterior. Alterar, tirar ou trocar um de lugar quebra a sequência |
| Operação própria | `core/own.ts` | Junta o que a pessoa preenche, decide e mede num estado só, que cabe num arquivo |
| Planilha | `core/sheet.ts` | Lê e escreve CSV com as colunas da API. Ou entra tudo, ou nada entra e cada erro diz a linha |
| Verificador | `core/guard.ts` | Compara cada número do texto com os dados, a unidade e a direção |

## A cena da primeira tela

`ui/scene/model.ts` transforma o `Snapshot` em blocos, dias e registros, sem nada de 3D, e é testado sozinho. `ui/scene/engine.ts` desenha com three.js, num arquivo baixado só depois do texto. Cada andar é um módulo e os três dividem o mesmo eixo de dias:

- **Align:** a altura do bloco é o atraso em dias; o portão é a data combinada.
- **Nest:** a altura é o índice do dia, em pontos, e a cor diz quanto do limite ele ocupa. A linha clara é o limite.
- **Trust:** cada placa é um registro do livro, com os 256 bits do hash gravados na tampa.

Num aparelho lento a cena reduz a definição e depois para de se mexer sozinha. Sem WebGL ela some, e o quadro logo abaixo mostra os mesmos dados.

## Por que o resultado se repete

O sorteio do simulador é uma função do lugar e do dia, e não uma sequência. Duas operações com a mesma empresa só diferem no que a decisão mudou. É isso que permite mostrar a operação "sem a sua escolha" ao lado da sua, e que faz um link com as decisões abrir sempre a mesma história.

## O que o livro garante, e o que não garante

A sequência de hashes mostra que o livro foi alterado depois de escrito. Ela não impede que alguém com acesso reescreva o livro inteiro, do começo ao fim. Para isso é preciso guardar o último hash fora do sistema.
