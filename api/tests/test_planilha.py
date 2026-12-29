import pytest

from ant.align import Campaign, Task, schedule
from ant.importer import SheetError, read_mentions, read_tasks

from .conftest import ROOT

EXAMPLES = ROOT / "api" / "exemplos"
MENTIONS = "data,linha,canal,total,positivas,preco,atendimento,qualidade,falta_de_produto,entrega,app_e_site,mensagem"
TASKS = (EXAMPLES / "tarefas.csv").read_text("utf-8")


def problems(read: object, text: str) -> list[str]:
    with pytest.raises(SheetError) as caught:
        read(text)  # type: ignore[operator]
    return caught.value.problems


def test_exemplos_entram() -> None:
    mentions = read_mentions((EXAMPLES / "mencoes.csv").read_text("utf-8"))
    assert {row.line for row in mentions} == {"beans", "ground", "iced"}
    assert len({row.campaign for row in read_tasks(TASKS)}) >= 1


def test_aceita_data_brasileira_virgula_e_marca_do_excel() -> None:
    [row] = read_mentions(f"\ufeff{MENTIONS}\n29/12/2026,iced,x,50,10,1,2,,0,0,0,3\n")
    assert (row.day.isoformat(), row.causes["price"], row.causes["quality"]) == ("2026-12-29", 1, 0)


def test_cada_erro_diz_a_linha() -> None:
    text = f"{MENTIONS}\n31/02/2026,iced,x,50,10,0,0,0,0,0,0,0\n2026-01-02,iced,x,5,4,2,0,0,0,0,0,0\n"
    assert problems(read_mentions, text) == [
        "linha 2: data inválida: '31/02/2026'. Use 2026-12-29 ou 29/12/2026",
        "linha 3: positivas e negativas somam mais que o total",
    ]


def test_recusa_planilha_sem_coluna_vazia_ou_repetida() -> None:
    assert problems(read_mentions, "data;linha\n")[0].startswith("faltam colunas: canal")
    assert problems(read_mentions, f"{MENTIONS}\n") == ["a planilha não tem nenhuma linha de dados"]
    line = "2026-01-02,iced,x,50,4,2,0,0,0,0,0,0\n"
    assert problems(read_mentions, f"{MENTIONS}\n{line}{line}") == ["linha 3: dia, linha e canal repetidos"]


def test_recusa_ciclo_e_dependencia_inexistente() -> None:
    header = TASKS.partition("\n")[0]
    base = "c;tv;iced;2026-01-01;2026-02-01;10;1000"
    cycle = f"{header}\n{base};a;x;2;b;;;\n{base};b;x;2;a;;;\n"
    assert problems(read_tasks, cycle) == ["campanha c: dependência circular no cronograma"]
    lost = f"{header}\n{base};a;x;2;z;;;\n"
    assert problems(read_tasks, lost) == ["campanha c: dependência inexistente: a depende de z"]


def test_tarefa_que_nao_comecou_usa_a_duracao_revista() -> None:
    def ready(remaining: int | None) -> int:
        tasks = (Task("a", "x", 9, (), remaining=remaining),)
        return schedule(Campaign("c", "tv", "iced", 0, 9, 7, 700, tasks), 0).end

    assert (ready(None), ready(4)) == (9, 4)
