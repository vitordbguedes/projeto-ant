# API do Projeto ANT

O motor do ANT em Python, com PostgreSQL. Recebe as planilhas de uma operação, faz as contas do Align e do Nest e guarda o livro de auditoria. Não está hospedada: o site funciona sem ela, com dados simulados.

## Rodar

Precisa de Python 3.12 e PostgreSQL 14, ou mais novos.

```
pip install -e ".[dev]"
export DATABASE_URL=postgresql://usuario:senha@localhost:5432/ant
export ANT_TOKEN=um-segredo-com-16-caracteres-ou-mais
uvicorn ant.app:app
```

As tabelas são criadas na primeira subida. Sem `ANT_TOKEN` a API não sobe. A documentação das rotas fica em `/docs`.

```
A="Authorization: Bearer $ANT_TOKEN"; U=http://localhost:8000/companies/cafe-serra
curl -X PUT  -H "$A" -H "Content-Type: application/json" -d '{"name":"Café Serra"}' $U
curl -X POST -H "$A" --data-binary @exemplos/mencoes.csv $U/mentions
curl -X POST -H "$A" --data-binary @exemplos/tarefas.csv $U/tasks
curl -H "$A" "$U/queue?today=2026-12-07"
```

A última chamada devolve o caso que abre o site: o jurídico do café gelado, 4 dias de atraso e R$ 148.000 de mídia exposta.

## Rotas

| Rota | O que faz |
|---|---|
| `PUT /companies/{slug}` | Cria ou renomeia a empresa |
| `POST /companies/{slug}/mentions` | Importa a planilha de menções. O mesmo dia, enviado de novo, é corrigido |
| `POST /companies/{slug}/tasks` | Importa a planilha de tarefas. Troca as campanhas que ela cita |
| `GET /companies/{slug}/queue?today=` | Campanhas atrasadas, da maior mídia exposta para a menor, e quem segura cada uma |
| `GET /companies/{slug}/lines/{line}?until=` | Índice do dia e da semana, limite, alertas e quantos pontos vêm de cada causa |
| `POST` e `GET /companies/{slug}/ledger` | Acrescenta um registro ao livro; lê o livro e diz se algum foi alterado |

## Planilhas

CSV com vírgula ou ponto e vírgula, em UTF-8 ou no formato do Excel em português, com data `2026-12-29` ou `29/12/2026`. Modelos em [`exemplos/`](exemplos/). Se uma linha tem erro, nada entra, e a resposta lista cada linha com o motivo.

## O que ainda não faz

A mesa de decisão, a projeção sem ação e a taxa de acerto das fontes só existem no motor do site.
