import type { Report, Risk, Team } from "../core/align.ts";
import type { Cause, Media, Source } from "../core/rules.ts";
import type { Confidence } from "../core/trust.ts";

const days = (n: number) => (Math.abs(n) === 1 ? `${n} dia` : `${n} dias`);

const tasks: Record<string, string> = {
  brief: "Briefing",
  creative: "Criação",
  page: "Página de venda",
  legal: "Revisão jurídica",
  crm: "Fluxo de CRM",
  assets: "Peças finais",
  stock: "Estoque nas lojas",
  casting: "Seleção de criadores",
  kit: "Envio de kits",
  content: "Gravação",
  deal: "Acordo com o varejo",
};
const teams: Record<Team, string> = {
  marketing: "Marketing",
  agency: "Agência",
  legal: "Jurídico",
  trade: "Comercial",
  ecommerce: "E-commerce",
  crm: "CRM",
};
const sources: Record<Source, string> = {
  schedule: "Cronograma",
  sales: "Comercial",
  listening: "Escuta de redes",
  desk: "Atendimento",
  agency: "Agência",
};
const causes: Record<Cause, string> = {
  price: "Preço",
  service: "Atendimento",
  quality: "Qualidade",
  availability: "Falta de produto",
  delivery: "Entrega",
  digital: "App e site",
  message: "Mensagem da campanha",
};
const media: Record<Media, string> = {
  tv: "TV",
  ooh: "Mídia exterior",
  store: "Ponto de venda",
  creators: "Criadores",
  digital: "Mídia digital",
  social: "Redes sociais",
};
const lines: Record<string, string> = {
  beans: "Café em grãos",
  ground: "Café moído",
  iced: "Café gelado",
  restaurants: "Restaurantes",
  grocery: "Mercado",
  pharmacy: "Farmácia",
  stores: "Lojas",
  online: "Loja online",
  card: "Cartão",
  account: "Conta",
  credit: "Crédito",
  gyms: "Academias",
  plans: "Planos",
  app: "Aplicativo",
  skincare: "Pele",
  makeup: "Maquiagem",
  hair: "Cabelo",
  cars: "Carros",
  services: "Oficina",
  parts: "Peças",
  core: "Plataforma",
  mobile: "Aplicativo",
  support: "Suporte",
};
const channels: Record<string, string> = {
  instagram: "Instagram",
  tiktok: "TikTok",
  x: "X",
  youtube: "YouTube",
  complaints: "Sites de reclamação",
  reviews: "Avaliações",
  desk: "Atendimento",
};
const campaigns: Record<string, string> = {
  launch: "Lançamento",
  creators: "Criadores",
  performance: "Performance",
  store: "Ponto de venda",
};
const plays: Record<string, string> = {
  none: "Seguir como está",
  fasttrack: "Revisar com urgência",
  split: "Entregar o estoque em dois lotes",
  scope: "Cortar versões das peças",
  price_value: "Explicar o que o preço inclui",
  price_base: "Dar condição para quem já é cliente",
  price_match: "Cobrir o preço do concorrente",
  service_team: "Reforçar a equipe no pico",
  service_script: "Trocar o roteiro de resposta",
  service_public: "Responder em público",
  quality_batch: "Recolher o lote",
  quality_swap: "Trocar o produto sem perguntar",
  quality_note: "Publicar o que aconteceu",
  stock_restock: "Antecipar a reposição",
  stock_notice: "Avisar onde ainda tem",
  stock_media: "Pausar a mídia na praça sem produto",
  delivery_peak: "Contratar entrega extra no pico",
  delivery_notice: "Avisar o prazo real",
  delivery_voucher: "Compensar quem esperou",
  digital_fix: "Voltar para a versão anterior",
  digital_status: "Publicar o status da falha",
  digital_desk: "Abrir uma fila só para a falha",
  message_reply: "Responder com o contexto",
  message_edit: "Trocar a peça",
  message_pause: "Pausar a campanha",
};
const reports: Record<Report, string> = {
  waiting: "esperando",
  on_time: "no prazo",
  late: "atrasada",
  blocked: "travada",
  done: "pronta",
};
const levels: Record<Risk["level"], string> = { low: "baixo", medium: "médio", high: "alto", critical: "crítico" };
const confidence: Record<Confidence, string> = {
  few: "poucas medições",
  good: "costuma entregar",
  weak: "costuma não entregar",
  mixed: "resultado misto",
};

export const pt = {
  meta: {
    title: "Projeto ANT: sala de operação para marketing",
    description:
      "O atraso de uma área, a reclamação do cliente e o resultado de cada decisão na mesma linha do tempo. MVP de Vitor Guedes, com dados simulados.",
  },
  names: { tasks, teams, sources, causes, media, lines, channels, campaigns, plays, reports, levels, confidence },
  unit: {
    days,
    points: (value: number, text: string) => `${text} ${Math.abs(value) < 2 ? "ponto" : "pontos"}`,
  },
  top: {
    project: "Projeto ANT",
    language: "Idioma",
    code: "Código",
    room: "Operação completa",
    case: "Estudo de caso",
    skip: "Pular para o conteúdo",
  },
  hero: {
    title: "O jurídico atrasou quatro dias. O que você faz?",
    lead: "O ANT é uma sala de operação para marketing: mostra quem o atraso atinge, espera a sua decisão e mede o que ela entregou. A marca de café é fictícia e os dados são simulados.",
  },
  board: {
    align: "cronograma do lançamento, com o caminho crítico em vermelho",
    nest: (line: string) => `${line}: menções negativas por dia, em %`,
    trust: "decisões e o que cada uma entregou",
    launch: (name: string, date: string) => `${name} no ar em ${date}`,
    late: (n: number) => `+${days(n)}`,
    limit: "limite",
    onAir: (name: string) => `${name} no ar`,
    got: (effect: string, promised: string) => `${effect} de ${promised}`,
    twin: "sem a sua decisão",
    projection: "projeção sem ação",
    mentions: "menções",
    index: "índice",
    main: "maior causa",
    table: "Ver os números em tabela",
    date: "Data",
    label: (date: string, index: string, limit: string) =>
      `Linha do tempo em ${date}. Índice de menções negativas em ${index}, com limite em ${limit}.`,
  },
  desk: {
    opened: (date: string) => `Caso aberto em ${date}`,
    align: (task: string) => `${task}: passou do prazo`,
    alignText: (left: number, launch: string, ready: string, name: string) =>
      `Ainda faltam ${days(left)} para terminar. ${name} entra no ar em ${launch} e o produto só chega às lojas em ${ready}.`,
    nest: (line: string) => `${line}: índice acima do limite`,
    nestText: (value: string, center: string, cause: string, points: string, ahead: string) =>
      `${value} das menções de hoje são negativas, contra ${center} num dia normal. ${cause} responde por ${points} da alta. Sem agir, a projeção dos próximos 7 dias é ${ahead}.`,
    risk: "Risco",
    exposed: "Mídia exposta",
    choose: "O que fazer",
    recovers: (n: number) => `recupera ${days(n)}`,
    removes: (points: string) => `tira ${points}`,
    free: "sem custo",
    record: (source: string, hits: number, measured: number) => `${source} acertou ${hits} de ${measured}`,
    unmeasured: (source: string) => `${source} ainda sem medição`,
    few: "pouco para confiar",
    noneText: "nada muda e nada custa",
    suggested: "sugestão do ANT",
    running: "A operação está andando",
    ledger: "Livro de auditoria",
    again: "Voltar e escolher outra",
    open: "Abrir a operação completa",
    outcome: "O que aconteceu",
  },
  log: {
    aired: (name: string, late: number, empty: number) =>
      `${name}: no ar ${late > 0 ? `com ${days(late)} de atraso` : "na data"}${empty > 0 ? `, ${days(empty)} antes de o produto chegar` : ""}`,
    openedAlign: (task: string, delay: number) => `Caso aberto: ${task}, ${days(delay)} de atraso`,
    openedNest: (cause: string, index: string) => `Alerta aberto: índice em ${index}, causa ${cause}`,
    decided: (option: string) => `Decisão: ${option}`,
    measuredDays: (effect: number, promised: number) => `Medido: ${effect} de ${days(promised)} recuperados`,
    measuredPoints: (effect: string, promised: string) => `Medido: ${effect} de ${promised} pontos prometidos`,
    measuredNone: "Medido: sem ação para conferir",
  },
  outcome: {
    aligned: (done: number, promised: number) =>
      done >= promised
        ? `A decisão recuperou ${days(done)}, como prometido.`
        : `A decisão recuperou ${days(done)} dos ${promised} prometidos.`,
    cost: (value: string) => `Custou ${value}.`,
    empty: (n: number) => `O anúncio rodou ${days(n)} sem produto na loja.`,
    calm: (peak: string) => `O índice chegou a ${peak} e não ficou acima do limite.`,
    crisis: (n: number, peak: string) => `O índice passou ${days(n)} acima do limite, com pico de ${peak}.`,
    twin: (n: number, peak: string) => `Sem a sua primeira decisão, seriam ${days(n)} acima do limite, com pico de ${peak}.`,
    nest: (effect: string, promised: string) => `A segunda decisão tirou ${effect} pontos do índice, de ${promised} prometidos.`,
  },
  problem: {
    title: "Três falhas que se repetem numa operação de marketing",
    lead: "Trabalhando com CRM, eu via três falhas de decisão que se repetiam. Cada uma virou um módulo, e o nome junta as três: Align, Nest e Trust. ANT também é formiga em inglês, que carrega mais que o próprio peso porque trabalha em rede.",
    head: ["A falha", "Como ela aparece", "O que o ANT faz"],
    rows: [
      [
        "O atraso aparece tarde",
        "Uma aprovação escorrega e só vira assunto quando já comeu a mídia comprada.",
        "Align refaz o caminho crítico todo dia e mostra quem vai ser atingido, em dias e em dinheiro.",
      ],
      [
        "O painel mostra a crise e não a causa",
        "A reclamação sobe, todo mundo vê a linha subir e ninguém sabe o que mudou.",
        "Nest separa oscilação de sinal e diz quantos pontos da alta vieram de cada causa.",
      ],
      [
        "Ninguém confere a recomendação",
        "Decide-se, a semana passa e não se volta para ver se funcionou.",
        "Trust guarda a projeção antes da decisão, mede sete dias depois e cobra a fonte.",
      ],
    ],
  },
  align: {
    title: "Align: quem paga por um dia de atraso",
    text: "Cada campanha é uma rede de tarefas. O código refaz a rede com o que já terminou e com o que cada time diz que falta. Escolha uma tarefa, atrase e veja até onde o atraso anda.",
    task: "Tarefa",
    more: "Dias a mais",
    airs: "Produto pronto em",
    exposed: "Mídia exposta",
    risk: "Risco",
    hit: "Quem é atingido",
    nobody: "Ninguém: a tarefa tem folga e absorve o atraso.",
    slack: (n: number) => (n > 0 ? `folga de ${days(n)}` : "sem folga"),
    moved: (team: string, task: string, n: number) => `${team}: ${task}, ${days(n)} depois`,
    how: "Como o risco é calculado",
    parts: ["Atraso", "Canal", "Prazo"],
    gap: "Dois times, duas histórias",
    gapText: (up: string, down: string, n: number) =>
      `${up} já avisou que atrasou. ${down} depende dessa entrega e ainda diz que está no prazo, sem saber que vai perder ${days(n)}.`,
  },
  nest: {
    title: "Nest: de onde vem a alta",
    text: "O limite muda com o volume do dia, porque 30 reclamações em 60 menções e 30 em 600 não dizem a mesma coisa. O alerta só abre com dois dias seguidos acima dele. Quando abre, a alta é dividida entre as causas e a conta fecha sem sobra.",
    pick: "Alerta",
    alert: (line: string, date: string) => `${line}, ${date}`,
    points: "Pontos do índice por causa",
    total: "Alta total",
    channels: "Falaram pior ou falaram mais?",
    channelsText:
      "O índice também sobe quando cresce o canal que já era o mais negativo. A tabela separa as duas coisas, para ninguém tratar mudança de volume como piora.",
    channel: "Canal",
    worse: "Ficou mais negativo",
    louder: "Ganhou peso",
  },
  trust: {
    title: "Trust: a recomendação presta contas",
    text: "Toda recomendação traz a fonte e quanto essa fonte já entregou do que prometeu. A ordem usa o pior caso do intervalo de confiança, por isso quem acertou 2 de 2 não passa na frente de quem acertou 8 de 9.",
    source: "Fonte",
    record: "Acertos",
    interval: "Taxa de acerto, com intervalo de 90%",
    reading: "Leitura",
    range: (low: string, high: string) => `de ${low} a ${high}`,
    ledger: "O livro não aceita rasura",
    ledgerText: "Cada registro carrega o hash do anterior. Mude o custo de uma decisão antiga e confira o livro de novo.",
    tamper: (seq: number) => `Mudar o custo no registro ${seq}`,
    undo: "Desfazer",
    ok: (n: number) => `${n} registros conferidos, nenhum alterado.`,
    broken: (seq: number) => `O registro ${seq} foi alterado depois de escrito. O livro recusa tudo o que vem depois dele.`,
    seq: "Registro",
    event: "O que foi escrito",
  },
  rule: {
    title: "A IA não calcula nenhum número",
    text: "Escrevi essa regra antes do código. O modelo recebe os números prontos e só escreve a frase. Depois o código relê o texto e reprova número que não está na lista, unidade trocada, direção invertida e conta escondida em palavra. Se o modelo erra duas vezes, entra um texto escrito por código.",
    play: "Faça o papel da IA",
    playText: "Este é o resumo da semana, escrito por código. Edite o texto e tente publicar um erro.",
    tricks: {
      number: "Inventar um número",
      unit: "Trocar a unidade",
      direction: "Inverter a direção",
      math: "Esconder uma conta",
      reset: "Voltar ao original",
    },
    /** O texto de verdade usa pontos; a troca escreve por cento no lugar, que é outra medida. */
    unitTrick: [/ pontos?/, "%"] as [RegExp, string],
    mathTrick: "É quase o dobro de um dia normal.",
    pass: "Pode publicar: todos os números vieram do cálculo.",
    fail: "Não publica",
    issues: {
      number: (text: string) => `"${text}" não está entre os números calculados.`,
      unit: (text: string) => `"${text}" está com a unidade errada.`,
      direction: (text: string) => `"${text}" foi para o lado contrário do que a frase diz.`,
      math: (text: string) => `"${text}" é uma conta feita pelo texto.`,
      missing: (text: string) => `Falta citar a causa: ${text}.`,
      length: (text: string) => `Texto com ${text} palavras, acima do limite.`,
    },
    formulas: "As contas, abertas",
    formula: [
      ["Risco do atraso", "atraso × 0,40 + criticidade do canal × 0,35 + proximidade do prazo × 0,25"],
      ["Índice de detração", "menções negativas ÷ total de menções × 100, somando as contagens de 7 dias"],
      ["Prioridade", "impacto ÷ esforço × 10, com desconto pelo histórico da fonte"],
      ["Acerto", "a recomendação entregou ao menos 70% do que estimou"],
      ["Efeito", "projeção sem ação, registrada antes, menos o que aconteceu"],
    ],
  },
  evidence: {
    title: "O que eu testei, e onde o método falha",
    text: "Com dados simulados eu conheço a verdade de cada operação e posso conferir o método contra ela. Isso testa a regra. Não prova resultado em nenhuma empresa.",
    how: "Como os testes foram feitos",
    alarm: {
      question: "Quando vale a pena avisar?",
      answer: (n: { crises: string; operations: string; fixed: string; first: string; right: string }) =>
        `Foram ${n.crises} crises em ${n.operations} operações simuladas. Um limite fixo em 30% quase nunca erra, mas percebe só ${n.fixed} das crises em três dias. Avisar no primeiro dia fora do normal percebe ${n.first}, e apenas ${n.right} desses alertas são crise de verdade.`,
      changed: (caught: string, right: string) =>
        `O ANT espera o segundo dia seguido acima do limite. Percebe ${caught} das crises em três dias e ${right} dos alertas são reais.`,
      x: "alertas que eram crise de verdade",
      y: "crises percebidas em até 3 dias",
      rules: { fixo: "limite fixo em 30%", semana: "30% acima da semana anterior", um_dia: "um dia fora do normal", ant: "dois dias seguidos (ANT)" },
      read: (caught: string, right: string) => `percebe ${caught}, acerta ${right}`,
    },
    queue: {
      question: "Por onde começar quando não dá para cuidar de tudo?",
      answer: (n: { queues: string; score: string; budget: string }) =>
        `Em ${n.queues} filas de 12 campanhas, agi só nas três primeiras. O meu score de risco protegeu ${n.score} da mídia que se perderia, menos do que ordenar pela verba (${n.budget}), porque ele não olha para dinheiro.`,
      changed: (value: string, best: string) =>
        `O score passou a decidir só o que entra na fila. A ordem vem da mídia exposta, que protege ${value}. Quem soubesse o futuro chegaria a ${best}.`,
      caption: "Mídia protegida ao agir em 3 de cada 12 campanhas",
      orders: {
        perfeita: "Sabendo o futuro",
        exposta: "Mídia exposta (ANT)",
        verba: "Maior verba",
        risco: "Score de risco",
        quem_reclama: "Quem avisou atraso",
        sem_ordem: "Sorteio",
        prazo: "O que vence antes",
      },
    },
    effect: {
      question: "Comparar antes e depois diz se a ação funcionou?",
      answer: (n: { cases: string; before: string }) =>
        `Não. Em ${n.cases} crises em que ninguém fez nada, comparar antes e depois diria que a ação funcionou em ${n.before}. A crise esfria sozinha e a melhora parece mérito de alguém.`,
      changed: (lucky: string) =>
        `O ANT registra a projeção antes da decisão e mede contra ela. Ainda aprova ${lucky} por acaso, então um acerto isolado não serve de prova.`,
      caption: "Casos em que o método diz que a ação funcionou",
      method: "Método",
      idle: "Ninguém agiu",
      acted: "Alguém agiu",
      rows: {
        verdade: "O que aconteceu de verdade",
        projecao: "Projeção registrada (ANT)",
        semana_seguinte: "Uma semana depois",
        antes_e_depois: "Antes e depois",
      },
    },
    sources: {
      question: "Quando dá para confiar numa fonte?",
      answer: (n: { ten: string; luck: string; most: string }) =>
        `Com 10 decisões medidas, a fonte em primeiro lugar está entre as melhores em ${n.ten} das vezes. No sorteio seriam ${n.luck}. Para chegar a ${n.most} são precisas 40.`,
      changed: "O ANT mostra o intervalo inteiro e escreve “poucas medições” enquanto não dá para concluir. A ordem usa o pior caso, para não premiar quem só foi medido duas vezes.",
      caption: "Vezes em que o primeiro lugar está entre as melhores fontes",
      x: "decisões medidas",
      lines: { intervalo: "pior caso do intervalo (ANT)", simples: "taxa simples", acaso: "sorteio" },
    },
    guard: {
      question: "A conferência pega número errado de verdade?",
      answer: (n: { used: string; fresh: string; caught: string }) =>
        `Escrevi ${n.used} frases erradas em cinco línguas para montar a regra e outras ${n.fresh} depois, sem mexer mais nela. Das novas, ${n.caught} foram barradas. Passaram as que escondem a quantidade em palavra, como “a maioria”.`,
      changed: "Número certo numa frase com o sentido errado também passa. Por isso o texto sai como rascunho e alguém lê antes de publicar.",
      caption: "Frases barradas pela conferência",
      type: "Tipo de frase",
      used: "Usadas na regra",
      fresh: "Escritas depois",
      count: (caught: string, total: string) => `${caught} de ${total}`,
      kinds: {
        inventado: "Número inventado",
        unidade: "Unidade trocada",
        direcao: "Direção invertida",
        conta: "Conta escondida",
        sentido: "Número certo, sentido errado",
        certo: "Frase correta",
      },
    },
  },
  limits: {
    title: "Limites",
    items: [
      "Os dados são simulados. Nenhuma empresa usa o ANT e nenhum número desta página é resultado de mercado.",
      "A projeção erra em casos isolados. Por isso a taxa de acerto de uma fonte só ganha peso depois de várias medições.",
      "A causa de cada menção chega classificada na importação. Ler o texto e classificar ainda não faz parte do produto.",
      "Rede social mostra quem fala, e quem fala não representa todos os clientes.",
      "Os pesos do risco são uma hipótese de negócio minha. Ficam abertos num arquivo para cada operação ajustar.",
    ],
    next: "Próximo passo",
    nextText:
      "Rodar 30 dias em silêncio ao lado de uma operação real: o ANT registra os alertas, ninguém age por causa dele, e no fim comparo o que ele viu com o que o time percebeu, e quando.",
  },
  sheet: {
    title: "Ficha do projeto",
    rows: {
      state: ["Estado", "MVP em desenvolvimento"],
      period: ["Período", "Desde janeiro de 2025"],
      role: ["Papel", "Conceito, regra de negócio, decisão de produto e construção com Claude Code"],
      stack: ["Stack", "React, TypeScript, Python, FastAPI e PostgreSQL"],
      data: ["Dados", "Simulados, com empresas fictícias"],
      tests: ["Testes", "Tipos, lint, testes de unidade, paridade entre as duas linguagens e navegador, a cada envio"],
      code: ["Código", "github.com/vitordbguedes/projeto-ant"],
    },
    footer:
      "Projeto autoral de Vitor Guedes. Construído com Claude Code; a regra de negócio, a decisão de produto e a validação são minhas.",
  },
};

export type Dictionary = typeof pt;
