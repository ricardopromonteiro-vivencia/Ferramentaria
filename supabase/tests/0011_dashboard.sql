-- =====================================================================
-- Testes do dashboard de utilização (Task 13)
-- Executar no SQL Editor depois das migrações 0001 a 0011.
-- Corre numa transação e faz ROLLBACK no fim: não deixa dados.
-- Sucesso: termina sem erro. Falha: erro a começar por "FALHOU n".
--
-- Usa janeiro de 2020, anterior a qualquer dado real, com valores calculados à mão.
-- As partes que mostram o estado atual (indisponíveis, vencimentos, atrasos, totais) comparam
-- com o que existia antes, por isso funcionam também num projeto com dados reais.
--
-- Período: 2020-01-01 00:00 a 2020-01-11 00:00 (10 dias = 864 000 s), em UTC (em janeiro, igual a Lisboa).
-- =====================================================================
begin;

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000000000', 'f1f10000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'resp.t13@exemplo.pt', '{"nome":"Resp T13"}'),
  ('00000000-0000-0000-0000-000000000000', 'f1f10000-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'ana.t13@exemplo.pt', '{"nome":"Ana T13"}'),
  ('00000000-0000-0000-0000-000000000000', 'f1f10000-0000-0000-0000-000000000003', 'authenticated', 'authenticated', 'rui.t13@exemplo.pt', '{"nome":"Rui T13"}');
update public.perfis set papel = 'responsavel' where id = 'f1f10000-0000-0000-0000-000000000001';

-- Estado de partida, para comparar depois
create temp table t13_base on commit drop as
select (
  select set_config('request.jwt.claims', '{"sub":"f1f10000-0000-0000-0000-000000000001","role":"authenticated"}', true)
) as claims;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"f1f10000-0000-0000-0000-000000000001","role":"authenticated"}', true);
create temp table t13_antes (dados jsonb) on commit drop;
grant all on t13_antes to authenticated;
insert into t13_antes select public.dashboard_utilizacao('2020-01-01 00:00+00', '2020-01-11 00:00+00');
reset role;

-- ---------------------------------------------------------------------
-- Dados de teste
-- ---------------------------------------------------------------------
insert into public.categorias (id, nome) values
  ('f1f10000-1111-0000-0000-000000000001', 'Aço T13'),
  ('f1f10000-1111-0000-0000-000000000002', 'Elétricas T13');

insert into public.ferramentas (id, nome, categoria_id, codigo_interno, local_fisico, criado_em, arquivada) values
  ('f1f10000-2222-0000-0000-000000000001', 'Ferramenta T13 1', 'f1f10000-1111-0000-0000-000000000001', 'T13-0001', 'A1', '2019-12-01 00:00+00', false),
  ('f1f10000-2222-0000-0000-000000000002', 'Ferramenta T13 2', 'f1f10000-1111-0000-0000-000000000001', 'T13-0002', 'A2', '2019-12-01 00:00+00', false),
  ('f1f10000-2222-0000-0000-000000000003', 'Ferramenta T13 3', 'f1f10000-1111-0000-0000-000000000002', 'T13-0003', 'A3', '2019-12-01 00:00+00', false),
  ('f1f10000-2222-0000-0000-000000000004', 'Ferramenta T13 4', 'f1f10000-1111-0000-0000-000000000002', 'T13-0004', 'A4', '2019-12-01 00:00+00', false),
  ('f1f10000-2222-0000-0000-000000000005', 'Ferramenta T13 5 arquivada', 'f1f10000-1111-0000-0000-000000000002', 'T13-0005', 'A5', '2019-12-01 00:00+00', true),
  ('f1f10000-2222-0000-0000-000000000006', 'Ferramenta T13 6 sem uso', 'f1f10000-1111-0000-0000-000000000002', 'T13-0006', 'A6', '2019-12-01 00:00+00', false);

-- Utilizações (A = Ana, B = Rui). Durações entre parênteses.
insert into public.utilizacoes (ferramenta_id, utilizador_id, inicio, devolvido_em, indeterminada) values
  ('f1f10000-2222-0000-0000-000000000001', 'f1f10000-0000-0000-0000-000000000002', '2020-01-02 08:00+00', '2020-01-02 12:00+00', true), -- U1 T1 A (4 h)
  ('f1f10000-2222-0000-0000-000000000001', 'f1f10000-0000-0000-0000-000000000003', '2020-01-03 08:00+00', '2020-01-03 10:00+00', true), -- U2 T1 B (2 h)
  ('f1f10000-2222-0000-0000-000000000001', 'f1f10000-0000-0000-0000-000000000002', '2020-01-05 09:00+00', '2020-01-05 18:00+00', true), -- U3 T1 A (9 h)
  ('f1f10000-2222-0000-0000-000000000002', 'f1f10000-0000-0000-0000-000000000002', '2020-01-04 08:00+00', '2020-01-04 20:00+00', true), -- U4 T2 A (12 h)
  ('f1f10000-2222-0000-0000-000000000003', 'f1f10000-0000-0000-0000-000000000003', '2020-01-06 00:00+00', '2020-01-08 00:00+00', true), -- U5 T3 B (48 h)
  ('f1f10000-2222-0000-0000-000000000001', 'f1f10000-0000-0000-0000-000000000003', '2019-12-31 22:00+00', '2020-01-01 02:00+00', true), -- U6 T1 B: começou antes do período (2 h dentro)
  ('f1f10000-2222-0000-0000-000000000002', 'f1f10000-0000-0000-0000-000000000003', '2020-01-10 20:00+00', '2020-01-12 08:00+00', true), -- U7 T2 B (36 h; 4 h dentro do período)
  ('f1f10000-2222-0000-0000-000000000004', 'f1f10000-0000-0000-0000-000000000003', '2020-01-09 12:00+00', null, true);                  -- U8 T4 B: ainda aberta (36 h dentro do período)

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"f1f10000-0000-0000-0000-000000000001","role":"authenticated"}', true);

-- 1. Resumo do período
do $$
declare d jsonb := public.dashboard_utilizacao('2020-01-01 00:00+00', '2020-01-11 00:00+00'); r jsonb := d -> 'resumo';
begin
  -- Requisições: U1 a U5, U7 e U8 (a U6 começou antes do período)
  if (r ->> 'requisicoes')::int <> 7 then raise exception 'FALHOU 1: % requisições em vez de 7', r ->> 'requisicoes'; end if;
  if (r ->> 'concluidas')::int <> 6 or (r ->> 'em_curso')::int <> 1 then raise exception 'FALHOU 1: concluídas/em curso incorretas (%/%)', r ->> 'concluidas', r ->> 'em_curso'; end if;
  -- Tempo médio, só das concluídas: (14400 + 7200 + 32400 + 43200 + 172800 + 129600) / 6
  if abs((r ->> 'tempo_medio_segundos')::numeric - 66600) > 0.01 then raise exception 'FALHOU 1: tempo médio % em vez de 66600', r ->> 'tempo_medio_segundos'; end if;
  -- Ocupação: (14400 + 7200 + 32400 + 43200 + 172800 + 7200 + 14400 + 129600) = 421200 s em uso;
  -- 5 ferramentas (T1, T2, T3, T4, T6; a T5 está arquivada) x 864000 s = 4320000 s
  if abs((r ->> 'ocupacao')::numeric - 0.0975) > 0.000001 then raise exception 'FALHOU 1: ocupação % em vez de 0.0975', r ->> 'ocupacao'; end if;
  raise notice 'OK 1: resumo do período';
end $$;

-- 2. Ferramentas mais requisitadas: ordenadas, com tempos
do $$
declare d jsonb := public.dashboard_utilizacao('2020-01-01 00:00+00', '2020-01-11 00:00+00'); m jsonb := d -> 'mais_requisitadas';
begin
  if jsonb_array_length(m) <> 4 then raise exception 'FALHOU 2: % ferramentas em vez de 4', jsonb_array_length(m); end if;
  if m -> 0 ->> 'nome' <> 'Ferramenta T13 1' or (m -> 0 ->> 'requisicoes')::int <> 3 then raise exception 'FALHOU 2: 1.ª incorreta'; end if;
  if abs((m -> 0 ->> 'tempo_medio_segundos')::numeric - 18000) > 0.01 or abs((m -> 0 ->> 'tempo_total_segundos')::numeric - 54000) > 0.01 then
    raise exception 'FALHOU 2: tempos da 1.ª incorretos (% / %)', m -> 0 ->> 'tempo_medio_segundos', m -> 0 ->> 'tempo_total_segundos';
  end if;
  if m -> 0 ->> 'categoria' <> 'Aço T13' or m -> 0 ->> 'codigo_interno' <> 'T13-0001' then raise exception 'FALHOU 2: dados da 1.ª incorretos'; end if;
  if m -> 1 ->> 'nome' <> 'Ferramenta T13 2' or (m -> 1 ->> 'requisicoes')::int <> 2 or abs((m -> 1 ->> 'tempo_medio_segundos')::numeric - 86400) > 0.01 then
    raise exception 'FALHOU 2: 2.ª incorreta';
  end if;
  -- T3 e T4 empatam em 1 requisição: desempata o maior tempo total (a T3)
  if m -> 2 ->> 'nome' <> 'Ferramenta T13 3' or m -> 3 ->> 'nome' <> 'Ferramenta T13 4' then raise exception 'FALHOU 2: desempate incorreto'; end if;
  -- T4 ainda não foi devolvida: sem tempo médio
  if m -> 3 -> 'tempo_medio_segundos' <> 'null'::jsonb then raise exception 'FALHOU 2: tempo médio da utilização aberta devia ser nulo'; end if;
  raise notice 'OK 2: ferramentas mais requisitadas';
end $$;

-- 3. Por categoria e por utilizador
do $$
declare d jsonb := public.dashboard_utilizacao('2020-01-01 00:00+00', '2020-01-11 00:00+00'); c jsonb := d -> 'por_categoria'; u jsonb := d -> 'por_utilizador';
begin
  if jsonb_array_length(c) <> 2 then raise exception 'FALHOU 3: % categorias', jsonb_array_length(c); end if;
  -- Aço: U1, U2, U3, U4, U7 -> (14400 + 7200 + 32400 + 43200 + 129600) / 5 = 45360
  if c -> 0 ->> 'categoria' <> 'Aço T13' or (c -> 0 ->> 'requisicoes')::int <> 5 or abs((c -> 0 ->> 'tempo_medio_segundos')::numeric - 45360) > 0.01 then
    raise exception 'FALHOU 3: categoria Aço incorreta (%)', c -> 0;
  end if;
  -- Elétricas: U5 (concluída, 172800) e U8 (aberta)
  if c -> 1 ->> 'categoria' <> 'Elétricas T13' or (c -> 1 ->> 'requisicoes')::int <> 2 or abs((c -> 1 ->> 'tempo_medio_segundos')::numeric - 172800) > 0.01 then
    raise exception 'FALHOU 3: categoria Elétricas incorreta (%)', c -> 1;
  end if;

  -- Rui: U2, U5, U7, U8 (4); Ana: U1, U3, U4 (3)
  if u -> 0 ->> 'nome' <> 'Rui T13' or (u -> 0 ->> 'requisicoes')::int <> 4 or abs((u -> 0 ->> 'tempo_total_segundos')::numeric - 309600) > 0.01 then
    raise exception 'FALHOU 3: 1.º utilizador incorreto (%)', u -> 0;
  end if;
  if u -> 1 ->> 'nome' <> 'Ana T13' or (u -> 1 ->> 'requisicoes')::int <> 3 or abs((u -> 1 ->> 'tempo_total_segundos')::numeric - 90000) > 0.01 then
    raise exception 'FALHOU 3: 2.º utilizador incorreto (%)', u -> 1;
  end if;
  raise notice 'OK 3: por categoria e por utilizador';
end $$;

-- 4. Requisições por dia
do $$
declare d jsonb := public.dashboard_utilizacao('2020-01-01 00:00+00', '2020-01-11 00:00+00'); s jsonb := d -> 'serie' -> 'pontos'; soma integer; ordem text;
begin
  if d -> 'serie' ->> 'granularidade' <> 'dia' then raise exception 'FALHOU 4: granularidade %', d -> 'serie' ->> 'granularidade'; end if;
  if jsonb_array_length(s) <> 10 then raise exception 'FALHOU 4: % dias em vez de 10', jsonb_array_length(s); end if;
  if s -> 0 ->> 'dia' <> '2020-01-01' or s -> 9 ->> 'dia' <> '2020-01-10' then raise exception 'FALHOU 4: limites da série incorretos'; end if;
  select sum((p ->> 'requisicoes')::int) into soma from jsonb_array_elements(s) p;
  if soma <> 7 then raise exception 'FALHOU 4: a série soma % em vez de 7', soma; end if;
  -- 1 requisição em 2, 3, 4, 5, 6, 9 e 10 de janeiro; nenhuma nos outros dias
  select string_agg(p ->> 'requisicoes', '') into ordem from jsonb_array_elements(s) p;
  if ordem <> '0111110011' then raise exception 'FALHOU 4: série %, esperava 0111110011', ordem; end if;
  raise notice 'OK 4: série diária';
end $$;

-- 5. Série semanal em períodos longos (mais de 92 dias): semanas a começar à segunda-feira
do $$
declare d jsonb := public.dashboard_utilizacao('2019-12-02 00:00+00', '2020-03-30 00:00 Europe/Lisbon'); s jsonb := d -> 'serie' -> 'pontos'; soma integer;
begin
  if d -> 'serie' ->> 'granularidade' <> 'semana' then raise exception 'FALHOU 5: granularidade %', d -> 'serie' ->> 'granularidade'; end if;
  if jsonb_array_length(s) <> 17 then raise exception 'FALHOU 5: % semanas em vez de 17', jsonb_array_length(s); end if;
  if exists (select 1 from jsonb_array_elements(s) p where extract(isodow from (p ->> 'dia')::date) <> 1) then raise exception 'FALHOU 5: semana que não começa à segunda-feira'; end if;
  if s -> 0 ->> 'dia' <> '2019-12-02' then raise exception 'FALHOU 5: primeira semana %', s -> 0 ->> 'dia'; end if;
  select sum((p ->> 'requisicoes')::int) into soma from jsonb_array_elements(s) p;
  if soma <> 8 then raise exception 'FALHOU 5: a série soma % em vez de 8 (as 7 do período e a U6)', soma; end if;
  raise notice 'OK 5: série semanal';
end $$;

-- 6. Ferramentas sem uso: a T6 (a T4 tem uma utilização aberta e a T5 está arquivada)
do $$
declare d jsonb := public.dashboard_utilizacao('2020-01-01 00:00+00', '2020-01-11 00:00+00'); s jsonb := d -> 'sem_uso';
begin
  if (s ->> 'total')::int <> 1 or jsonb_array_length(s -> 'lista') <> 1 then raise exception 'FALHOU 6: % sem uso', s ->> 'total'; end if;
  if s -> 'lista' -> 0 ->> 'nome' <> 'Ferramenta T13 6 sem uso' then raise exception 'FALHOU 6: ferramenta errada (%)', s -> 'lista' -> 0 ->> 'nome'; end if;
  if s -> 'lista' -> 0 -> 'ultimo_uso' <> 'null'::jsonb then raise exception 'FALHOU 6: devia nunca ter sido usada'; end if;

  -- Num período em que ninguém usou nada (antes da criação das ferramentas) não há ferramentas "sem uso"
  d := public.dashboard_utilizacao('2019-01-01 00:00+00', '2019-01-11 00:00+00');
  if (d -> 'sem_uso' ->> 'total')::int <> 0 then raise exception 'FALHOU 6: ferramentas que ainda não existiam contam como sem uso'; end if;
  if (d -> 'resumo' ->> 'requisicoes')::int <> 0 or d -> 'resumo' -> 'ocupacao' <> 'null'::jsonb or d -> 'resumo' -> 'tempo_medio_segundos' <> 'null'::jsonb then
    raise exception 'FALHOU 6: período vazio devia ter 0 requisições e ocupação e tempo médio nulos';
  end if;
  raise notice 'OK 6: ferramentas sem uso';
end $$;

-- 7. O fim do período no futuro não conta tempo que ainda não aconteceu
do $$
declare d jsonb := public.dashboard_utilizacao(now() + interval '1 day', now() + interval '10 days');
begin
  if (d -> 'resumo' ->> 'requisicoes')::int <> 0 or d -> 'resumo' -> 'ocupacao' <> 'null'::jsonb then raise exception 'FALHOU 7: período futuro incorreto'; end if;
  raise notice 'OK 7: período futuro';
end $$;

-- 8. Períodos inválidos e permissões
do $$
begin
  begin perform public.dashboard_utilizacao('2020-01-11 00:00+00', '2020-01-01 00:00+00');
    raise exception 'FALHOU 8: aceitou fim antes do início';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  begin perform public.dashboard_utilizacao('2020-01-01 00:00+00', '2020-01-01 00:00+00');
    raise exception 'FALHOU 8: aceitou período vazio';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  begin perform public.dashboard_utilizacao('2019-01-01 00:00+00', '2020-03-01 00:00+00');
    raise exception 'FALHOU 8: aceitou mais de 400 dias';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  begin perform public.dashboard_utilizacao(null, '2020-03-01 00:00+00');
    raise exception 'FALHOU 8: aceitou datas nulas';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  perform public.dashboard_utilizacao('2019-01-01 00:00+00', '2020-02-05 00:00+00'); -- 400 dias: aceite
  raise notice 'OK 8: validação do período';
end $$;

select set_config('request.jwt.claims', '{"sub":"f1f10000-0000-0000-0000-000000000002","role":"authenticated"}', true);
do $$
begin
  begin perform public.dashboard_utilizacao('2020-01-01 00:00+00', '2020-01-11 00:00+00');
    raise exception 'FALHOU 8: utilizador viu o dashboard';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  raise notice 'OK 8: utilizador sem acesso';
end $$;
reset role;
set local role anon;
do $$
begin
  begin perform public.dashboard_utilizacao('2020-01-01 00:00+00', '2020-01-11 00:00+00');
    raise exception 'FALHOU 8: pedido anónimo viu o dashboard';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  raise notice 'OK 8: pedido anónimo sem acesso';
end $$;
reset role;

-- ---------------------------------------------------------------------
-- Estado atual (compara com o que existia antes)
-- ---------------------------------------------------------------------
-- T2 em reparação e T6 perdida; T3 na posse da Ana com a devolução em atraso
update public.ferramentas set disponibilidade = 'indisponivel', motivo_indisponibilidade = 'em_reparacao', nota_indisponibilidade = 'x'
 where id = 'f1f10000-2222-0000-0000-000000000002';
update public.ferramentas set disponibilidade = 'indisponivel', motivo_indisponibilidade = 'perdida', nota_indisponibilidade = 'x'
 where id = 'f1f10000-2222-0000-0000-000000000006';
update public.ferramentas set disponibilidade = 'em_uso', utilizador_em_posse = 'f1f10000-0000-0000-0000-000000000002'
 where id = 'f1f10000-2222-0000-0000-000000000003';
insert into public.utilizacoes (ferramenta_id, utilizador_id, inicio, devolucao_prevista, indeterminada)
values ('f1f10000-2222-0000-0000-000000000003', 'f1f10000-0000-0000-0000-000000000002', now() - interval '3 days', now() - interval '1 day', false);

-- Alertas: T1 vencido há 3 dias, T2 vence daqui a 5 (avisos 30, 15, 7: a vencer), T3 daqui a 200 dias (em dia)
insert into public.alertas_config (ferramenta_id, tipo, data_vencimento)
select 'f1f10000-2222-0000-0000-000000000001', 'inspecao', (now() at time zone 'Europe/Lisbon')::date - 3;
insert into public.alertas_config (ferramenta_id, tipo, data_vencimento)
select 'f1f10000-2222-0000-0000-000000000002', 'licenca', (now() at time zone 'Europe/Lisbon')::date + 5;
insert into public.alertas_config (ferramenta_id, tipo, data_vencimento)
select 'f1f10000-2222-0000-0000-000000000003', 'manutencao', (now() at time zone 'Europe/Lisbon')::date + 200;
-- Um alerta inativo e outro de uma ferramenta arquivada não contam
insert into public.alertas_config (ferramenta_id, tipo, data_vencimento, ativo)
select 'f1f10000-2222-0000-0000-000000000004', 'inspecao', (now() at time zone 'Europe/Lisbon')::date - 10, false;
insert into public.alertas_config (ferramenta_id, tipo, data_vencimento)
select 'f1f10000-2222-0000-0000-000000000005', 'inspecao', (now() at time zone 'Europe/Lisbon')::date - 10;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"f1f10000-0000-0000-0000-000000000001","role":"authenticated"}', true);

-- 9. Totais atuais, indisponíveis por motivo, vencimentos e atrasos
do $$
declare
  a jsonb := (select dados from t13_antes);
  d jsonb := public.dashboard_utilizacao('2020-01-01 00:00+00', '2020-01-11 00:00+00');
  n integer;
  delta integer;
begin
  -- Totais: +5 ferramentas ativas (T1, T2, T3, T4, T6): 1 em uso, 2 indisponíveis, 2 disponíveis
  if (d -> 'resumo' ->> 'ferramentas_total')::int - (a -> 'resumo' ->> 'ferramentas_total')::int <> 5 then raise exception 'FALHOU 9: total de ferramentas'; end if;
  if (d -> 'resumo' ->> 'ferramentas_em_uso')::int - (a -> 'resumo' ->> 'ferramentas_em_uso')::int <> 1 then raise exception 'FALHOU 9: em uso'; end if;
  if (d -> 'resumo' ->> 'ferramentas_indisponiveis')::int - (a -> 'resumo' ->> 'ferramentas_indisponiveis')::int <> 2 then raise exception 'FALHOU 9: indisponíveis'; end if;
  if (d -> 'resumo' ->> 'ferramentas_disponiveis')::int - (a -> 'resumo' ->> 'ferramentas_disponiveis')::int <> 2 then raise exception 'FALHOU 9: disponíveis'; end if;

  -- Indisponíveis por motivo
  delta := coalesce((d -> 'indisponiveis_por_motivo' ->> 'em_reparacao')::int, 0) - coalesce((a -> 'indisponiveis_por_motivo' ->> 'em_reparacao')::int, 0);
  if delta <> 1 then raise exception 'FALHOU 9: em reparação %', delta; end if;
  delta := coalesce((d -> 'indisponiveis_por_motivo' ->> 'perdida')::int, 0) - coalesce((a -> 'indisponiveis_por_motivo' ->> 'perdida')::int, 0);
  if delta <> 1 then raise exception 'FALHOU 9: perdida %', delta; end if;

  -- Vencimentos: +1 vencido, +1 a vencer, +1 em dia
  if (d -> 'vencimentos' ->> 'vencidos')::int - (a -> 'vencimentos' ->> 'vencidos')::int <> 1 then raise exception 'FALHOU 9: vencidos'; end if;
  if (d -> 'vencimentos' ->> 'a_vencer')::int - (a -> 'vencimentos' ->> 'a_vencer')::int <> 1 then raise exception 'FALHOU 9: a vencer'; end if;
  if (d -> 'vencimentos' ->> 'em_dia')::int - (a -> 'vencimentos' ->> 'em_dia')::int <> 1 then raise exception 'FALHOU 9: em dia'; end if;

  -- Atrasos: +1, e aparece com a ferramenta e a pessoa
  if (d -> 'atrasos' ->> 'total')::int - (a -> 'atrasos' ->> 'total')::int <> 1 then raise exception 'FALHOU 9: atrasos'; end if;
  select count(*) into n from jsonb_array_elements(d -> 'atrasos' -> 'lista') e
   where e ->> 'ferramenta_id' = 'f1f10000-2222-0000-0000-000000000003' and e ->> 'utilizador' = 'Ana T13' and e ->> 'codigo_interno' = 'T13-0003';
  if n <> 1 then raise exception 'FALHOU 9: a utilização em atraso não aparece na lista'; end if;
  raise notice 'OK 9: estado atual';
end $$;

do $$ begin raise notice 'TODOS OS TESTES PASSARAM'; end $$;

rollback;
