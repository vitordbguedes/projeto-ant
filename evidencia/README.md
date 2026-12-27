# Evidência

Cinco perguntas que eu precisava responder antes de confiar no método. Cada uma é um arquivo curto que roda operações simuladas, em que a verdade é conhecida, e compara a regra do ANT com as alternativas mais comuns.

| Pergunta | Arquivo | O que mudou no produto |
|---|---|---|
| Que regra de alarme avisa cedo sem gritar à toa? | `alarme.ts` | O alerta espera o segundo dia seguido acima do limite |
| Por onde começar quando não dá para cuidar de tudo? | `fila.ts` | A fila é ordenada pela mídia exposta. O score de risco só decide quem entra nela |
| Comparar antes e depois diz se a ação funcionou? | `efeito.ts` | A projeção é registrada antes da decisão, e o efeito é medido contra ela |
| Com quantas medições dá para confiar numa fonte? | `fontes.ts` | O intervalo aparece na tela e a ordem usa o pior caso dele |
| A conferência pega os erros que um modelo comete com números? | `texto.ts` | Número sem unidade e variação sem direção conhecida passaram a reprovar o texto |

## Como rodar

```
cd web
npm run evidencia            # refaz tudo e grava resultados.json
npm run evidencia:conferir   # refaz e compara com o arquivo, como o CI faz
```

O sorteio não depende da ordem das chamadas, então o resultado é o mesmo em qualquer máquina. O site lê os números de `resultados.json`. Se o código mudar e o arquivo não, o CI para.

## O que estes números não dizem

- As operações são simuladas. O simulador foi escrito por mim, com chances de atraso e tamanhos de crise que são hipóteses. Os experimentos testam se a regra funciona num mundo assim, e não se o mundo é assim.
- A projeção registrada ainda diz que uma ação sem efeito funcionou em cerca de três de cada dez casos. Ela é melhor que comparar antes e depois, e continua sem valer como prova num caso isolado.
- As frases do teste de texto foram escritas à mão. O segundo grupo foi escrito depois da regra, sem mexer mais nela, e é o que melhor indica o que esperar de um erro novo.
- Parte dos atrasos não aparece em nenhum relato. Nem a melhor ordem de fila protege o dinheiro que depende deles, e a linha "perfeita" mostra a distância.
