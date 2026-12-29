# Projeto ANT

Sala de operação para marketing. Mostra quem um atraso atinge, espera a decisão de uma pessoa e mede o que essa decisão entregou.

É um MVP em desenvolvimento. A demonstração usa dados simulados e empresas fictícias, e quem visita também pode montar a própria operação. Nenhuma empresa usa o ANT.

Site: https://vitordbguedes.github.io/projeto-ant/

## O problema

Três falhas se repetem em operações de marketing, e cada uma costuma morar numa ferramenta diferente:

| Falha | Como aparece | Módulo |
|---|---|---|
| O atraso aparece tarde | Uma aprovação escorrega e só vira assunto quando já comeu a mídia comprada | Align |
| O painel mostra a crise e não a causa | A reclamação sobe, todo mundo vê o número e ninguém sabe o que mudou | Nest |
| Ninguém confere a recomendação | Decide-se, a semana passa e não se volta para ver se funcionou | Trust |

O ANT põe as três na mesma linha do tempo. Um jurídico quatro dias atrasado empurra o estoque, a TV entra no ar sem produto na loja e a reclamação sobe por falta de produto. Separadas, são três surpresas. Juntas, são um caso só, que dava para ver no primeiro dia.

## O que faz

1. **Align** refaz o caminho crítico de cada campanha com o que já aconteceu e diz quem é atingido, em quantos dias e quanto de mídia fica exposta.
2. **Nest** lê o percentual de menções negativas por linha de produto, avisa quando sai do normal e separa quantos pontos vêm de cada causa.
3. **Trust** guarda cada caso, a escolha feita e a projeção registrada antes dela. Depois mede o efeito e atualiza a taxa de acerto de quem recomendou.

Quem decide é sempre uma pessoa. O sistema abre o caso, mostra as saídas com o histórico de cada fonte e registra a escolha, inclusive a de não agir.

## Usar com os seus dados

Em [Minha operação](https://vitordbguedes.github.io/projeto-ant/#minha) dá para montar a própria campanha ou importar uma planilha:

1. Escreva tarefas, times, prazos, dependências, datas e verba. A data em que tudo fica pronto, o atraso, a mídia exposta e o risco mudam na hora.
2. Importe a contagem diária de menções em CSV. O site mostra quando a reclamação passa do normal e qual causa pesou. As colunas são as mesmas que a API lê, e há modelo para baixar.
3. Escolha uma saída do catálogo ou escreva a sua, com ganho e custo próprios. A decisão entra no livro com a projeção de antes.
4. Quando a tarefa termina, ou quando entram sete dias novos de menções, registre o que foi entregue. É esse histórico que dá peso a quem recomenda.

Tudo fica no navegador de quem usa. Nada é enviado, e o arquivo salvo reabre em outro computador.

## Como decide

Toda conta é aberta e vive em [`spec/rules.json`](spec/rules.json).

- **Risco** = atraso × 0,40 + criticidade do canal × 0,35 + proximidade do prazo × 0,25
- **Índice de detração** = menções negativas ÷ total × 100, em janela de 7 dias
- **Prioridade** = impacto ÷ esforço × 10, com desconto pelo histórico da fonte
- **Acerto** = entregou pelo menos 70% do que prometeu

O alerta do Nest usa uma carta de controle para proporções (carta p′) e só abre no segundo dia seguido acima do limite. A ordem da fila vem da mídia exposta, e não do score de risco, porque o experimento mostrou que o score sozinho protege menos dinheiro.

**A IA não calcula nenhum número.** O resumo da semana é escrito por código a partir de números já calculados. O verificador em [`web/src/core/guard.ts`](web/src/core/guard.ts) reprova qualquer texto com número que não esteja nos dados, com unidade trocada, direção invertida ou conta escondida, para o dia em que um modelo escrever.

## Evidência

Cinco experimentos em operações simuladas, em que a verdade é conhecida. Rodam em menos de um minuto e o resultado é igual em qualquer máquina.

| Pergunta | Resultado |
|---|---|
| Que alarme avisa cedo sem gritar à toa? | A regra do ANT avisa 92,8% das crises em até 3 dias, com 87,4% dos alertas certos. Um limite fixo de 30% avisa 36,1% |
| Por onde começar quando não dá para cuidar de tudo? | Agir em 3 de 12 campanhas pela mídia exposta protege 49,5% do dinheiro em risco; pelo score, 43,1%; no sorteio, 22,7% |
| Comparar antes e depois prova que funcionou? | Não. Sem ninguém agir, a comparação diz que funcionou em 94,3% das crises. A projeção registrada antes erra em 31% |
| Quantas medições para confiar numa fonte? | Com 5 medições, a melhor fonte é apontada em 52,6% das vezes; com 80, em 83,8% |
| A conferência pega número errado de verdade? | 23 de 27 erros escritos depois da regra. Um número certo com o sentido trocado ainda passa |

Detalhes, código e o que cada um mudou no produto: [`evidencia/`](evidencia/README.md).

## Limites

- Os dados da demonstração são simulados, e o simulador é meu. Os experimentos testam a regra num mundo assim, e não se o mundo é assim.
- A causa de cada menção já chega classificada. Ler o texto e classificar não faz parte do produto.
- Rede social mostra quem fala, e quem fala não representa todos os clientes.
- A API não está hospedada. Em Minha operação os dados moram num navegador só: não há conta nem trabalho a várias mãos. A mesa de decisão e a projeção só existem no motor do site.
- Os pesos do risco são uma hipótese de negócio. Mudá-los em 20% altera de 1% a 3% da fila.

## Como rodar

Precisa de Node 22.18 ou mais novo.

```
cd web
npm ci
npm run dev                  # site em http://localhost:5173
npm test                     # testes do motor, das regras e das traduções
npm run evidencia:conferir   # refaz os experimentos e compara com o arquivo
npm run build
```

A API em Python, com as planilhas de exemplo, tem instruções em [`api/README.md`](api/README.md).

## Como o código está organizado

| Pasta | O que tem |
|---|---|
| `spec/` | Pesos, limites, catálogo de ações e regras do verificador, em JSON |
| `spec/vetores/` | Casos que o motor do site e o da API precisam acertar igual |
| `api/` | Motor em Python, importação de planilha e PostgreSQL |
| `web/src/ui/scene/` | A cena 3D da primeira tela |
| `web/src/core/` | Motor: cronograma, carta de controle, projeção, mesa de decisão, livro de auditoria |
| `web/src/sim/` | Simulador de empresas, com semente. A mesma empresa com as mesmas decisões dá sempre o mesmo resultado |
| `web/src/home/`, `web/src/app/` | Estudo de caso e operação completa |
| `web/src/own/` | Minha operação: os dados de quem usa, com planilha, decisão e conferência |
| `web/src/i18n/` | Português, inglês, espanhol, italiano e francês |
| `evidencia/` | Experimentos e resultados |
| `docs/` | [Arquitetura](docs/arquitetura.md) e [decisões](docs/decisoes/) |

---

Construído com agentes de IA; a regra de negócio, a decisão de produto e a validação são minhas.

© 2026 Vitor Guedes. Todos os direitos reservados. Ver [LICENSE](LICENSE).
