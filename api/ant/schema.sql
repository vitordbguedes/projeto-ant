create table if not exists company (
  id   bigint generated always as identity primary key,
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),
  name text not null
);

create table if not exists mention (
  company  bigint not null references company on delete cascade,
  day      date not null,
  line     text not null,
  channel  text not null,
  total    integer not null check (total >= 0),
  positive integer not null check (positive >= 0),
  -- Negativas por causa: {"price": 3, "service": 1}.
  causes   jsonb not null,
  primary key (company, line, day, channel)
);

create table if not exists campaign (
  company bigint not null references company on delete cascade,
  id      text not null,
  media   text not null,
  line    text not null,
  start   date not null,
  launch  date not null,
  flight  integer not null check (flight > 0),
  booked  integer not null check (booked >= 0),
  primary key (company, id)
);

create table if not exists task (
  company   bigint not null,
  campaign  text not null,
  position  integer not null,
  id        text not null,
  team      text not null,
  days      integer not null check (days > 0),
  after     text[] not null,
  started   date,
  finished  date,
  remaining integer check (remaining > 0),
  primary key (company, campaign, id),
  foreign key (company, campaign) references campaign on delete cascade,
  check (finished is null or finished >= started)
);

create table if not exists ledger (
  company bigint not null references company,
  seq     integer not null,
  day     integer not null,
  actor   text not null check (actor in ('system', 'team', 'visitor')),
  kind    text not null check (kind in ('opened', 'decided', 'measured', 'aired', 'read')),
  data    jsonb not null,
  prev    char(64) not null,
  hash    char(64) not null,
  primary key (company, seq)
);

-- O livro só cresce. O hash mostra a alteração; o gatilho impede que ela aconteça por engano.
create or replace function keep_ledger() returns trigger language plpgsql as $$
begin
  raise exception 'o livro de auditoria não aceita %', lower(tg_op);
end $$;

create or replace trigger ledger_only_grows
  before update or delete on ledger
  for each row execute function keep_ledger();

-- Contagens do dia, somadas entre os canais, e o índice de 7 dias. O índice sai das contagens
-- somadas, nunca da média de percentuais.
create or replace view daily as
with cause_sum as (
  select company, line, day, key as cause, sum(value::integer) as negative
  from mention, jsonb_each_text(causes)
  group by company, line, day, key
),
by_day as (
  select company, line, day, sum(total)::integer as total
  from mention
  group by company, line, day
),
joined as (
  select d.company, d.line, d.day, d.total,
         coalesce(sum(c.negative), 0)::integer as negative,
         coalesce(jsonb_object_agg(c.cause, c.negative) filter (where c.cause is not null), '{}') as causes
  from by_day d
  left join cause_sum c using (company, line, day)
  group by d.company, d.line, d.day, d.total
)
select *,
       100.0 * sum(negative) over week / nullif(sum(total) over week, 0) as index_7d
from joined
window week as (partition by company, line order by day range between interval '6 days' preceding and current row);
