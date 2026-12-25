-- =====================================================================
-- Testes das ferramentas pessoais (posse permanente)
-- Executar no SQL Editor depois das migrações 0001 a 20261215000013.
-- Corre numa transação e faz ROLLBACK no fim: não deixa dados.
-- Sucesso: termina sem erro. Falha: erro a começar por "FALHOU n".
-- =====================================================================
begin;
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000000000', 'cdcdcdcd-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'resp.t13@exemplo.pt', '{"nome":"Resp T13"}'),
  ('00000000-0000-0000-0000-000000000000', 'cdcdcdcd-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'ana.t13@exemplo.pt', '{"nome":"Ana T13"}'),
  ('00000000-0000-0000-0000-000000000000', 'cdcdcdcd-0000-0000-0000-000000000003', 'authenticated', 'authenticated', 'rui.t13@exemplo.pt', '{"nome":"Rui T13"}'),
  ('00000000-0000-0000-0000-000000000000', 'cdcdcdcd-0000-0000-0000-000000000004', 'authenticated', 'authenticated', 'inativo.t13@exemplo.pt', '{"nome":"Inativo T13"}');
update public.perfis set papel = 'responsavel' where id = 'cdcdcdcd-0000-0000-0000-000000000001';
update public.perfis set ativo = false where id = 'cdcdcdcd-0000-0000-0000-000000000004';
insert into public.categorias (id, nome) values ('cdcdcdcd-1111-0000-0000-000000000001', 'Teste T13');
-- A: da ferramentaria. P: pessoal da Ana, com alerta de vencimento e um evento
insert into public.ferramentas (id, nome, categoria_id, codigo_interno, local_fisico, dono_id) values
  ('cdcdcdcd-2222-0000-0000-000000000001', 'Ferramenta T13 A', 'cdcdcdcd-1111-0000-0000-000000000001', 'T13-0001', 'A1', null),
  ('cdcdcdcd-2222-0000-0000-000000000002', 'Ferramenta T13 Pessoal', 'cdcdcdcd-1111-0000-0000-000000000001', 'T13-0002', 'Posse permanente', 'cdcdcdcd-0000-0000-0000-000000000002');
insert into public.alertas_config (ferramenta_id, tipo, data_vencimento)
values ('cdcdcdcd-2222-0000-0000-000000000002', 'manutencao', current_date + 3);
insert into public.eventos_manutencao (ferramenta_id, tipo, data, validade)
values ('cdcdcdcd-2222-0000-0000-000000000002', 'calibracao', current_date, current_date + 365);
-- 1. O aviso de vencimento vai para o dono e para o responsável, e não para outros utilizadores
do $$
begin
  perform public.gerar_notificacoes(true);
  if not exists (select 1 from public.notificacoes where destinatario_id = 'cdcdcdcd-0000-0000-0000-000000000002' and tipo = 'vencimento' and ferramenta_id = 'cdcdcdcd-2222-0000-0000-000000000002') then
    raise exception 'FALHOU 1: o dono não recebeu o aviso de vencimento';
  end if;
  if not exists (select 1 from public.notificacoes where destinatario_id = 'cdcdcdcd-0000-0000-0000-000000000001' and tipo = 'vencimento' and ferramenta_id = 'cdcdcdcd-2222-0000-0000-000000000002') then
    raise exception 'FALHOU 1: o responsável não recebeu o aviso de vencimento';
  end if;
  if exists (select 1 from public.notificacoes where destinatario_id = 'cdcdcdcd-0000-0000-0000-000000000003' and ferramenta_id = 'cdcdcdcd-2222-0000-0000-000000000002') then
    raise exception 'FALHOU 1: um utilizador sem ligação à ferramenta recebeu o aviso';
  end if;
  raise notice 'OK 1: avisos de vencimento';
end $$;
set local role authenticated;
-- 2. O dono vê a sua ferramenta, o histórico e os alertas; outro utilizador não vê nada disso
select set_config('request.jwt.claims', '{"sub":"cdcdcdcd-0000-0000-0000-000000000002","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.ferramentas where id = 'cdcdcdcd-2222-0000-0000-000000000002') <> 1
     or (select count(*) from public.eventos_manutencao where ferramenta_id = 'cdcdcdcd-2222-0000-0000-000000000002') <> 1
     or (select count(*) from public.alertas_config where ferramenta_id = 'cdcdcdcd-2222-0000-0000-000000000002') <> 1 then
    raise exception 'FALHOU 2: o dono não vê a sua ferramenta pessoal';
  end if;
  raise notice 'OK 2: dono vê a ferramenta';
end $$;
select set_config('request.jwt.claims', '{"sub":"cdcdcdcd-0000-0000-0000-000000000003","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.ferramentas where id = 'cdcdcdcd-2222-0000-0000-000000000001') <> 1 then
    raise exception 'FALHOU 3: a ferramenta da ferramentaria deixou de ser visível';
  end if;
  if (select count(*) from public.ferramentas where id = 'cdcdcdcd-2222-0000-0000-000000000002') <> 0
     or (select count(*) from public.eventos_manutencao where ferramenta_id = 'cdcdcdcd-2222-0000-0000-000000000002') <> 0
     or (select count(*) from public.alertas_config where ferramenta_id = 'cdcdcdcd-2222-0000-0000-000000000002') <> 0 then
    raise exception 'FALHOU 3: outro utilizador vê a ferramenta pessoal';
  end if;
  raise notice 'OK 3: outros utilizadores não veem';
end $$;
-- 4. Ninguém levanta nem reserva uma ferramenta pessoal (nem o próprio dono)
do $$
begin
  begin perform public.levantar_ferramenta('cdcdcdcd-2222-0000-0000-000000000002', now() + interval '1 day', false, null);
    raise exception 'FALHOU 4: levantamento aceite';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  raise notice 'OK 4: sem levantamento por outro utilizador';
end $$;
select set_config('request.jwt.claims', '{"sub":"cdcdcdcd-0000-0000-0000-000000000002","role":"authenticated"}', true);
do $$
begin
  begin perform public.criar_reserva('cdcdcdcd-2222-0000-0000-000000000002', now() + interval '1 day', now() + interval '2 days');
    raise exception 'FALHOU 4: reserva aceite';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  -- O dono não altera a ferramenta nem os registos
  begin update public.ferramentas set local_fisico = 'Outro' where id = 'cdcdcdcd-2222-0000-0000-000000000002';
    if found then raise exception 'FALHOU 4: o dono alterou a ferramenta'; end if;
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  begin perform public.definir_dono_ferramenta('cdcdcdcd-2222-0000-0000-000000000002', null);
    raise exception 'FALHOU 4: o dono mudou o dono da ferramenta';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  raise notice 'OK 4: sem reservas nem alterações pelo dono';
end $$;
-- 5. O responsável vê tudo, atribui donos e regista manutenção; o dashboard ignora as pessoais
select set_config('request.jwt.claims', '{"sub":"cdcdcdcd-0000-0000-0000-000000000001","role":"authenticated"}', true);
do $$
declare r jsonb;
begin
  if (select count(*) from public.ferramentas where id in ('cdcdcdcd-2222-0000-0000-000000000001', 'cdcdcdcd-2222-0000-0000-000000000002')) <> 2 then
    raise exception 'FALHOU 5: o responsável não vê todas as ferramentas';
  end if;
  perform public.registar_evento_manutencao('cdcdcdcd-2222-0000-0000-000000000002', 'licenca', current_date, current_date + 100, null, null, null, false);
  begin perform public.atribuir_ferramenta('cdcdcdcd-2222-0000-0000-000000000002', 'cdcdcdcd-0000-0000-0000-000000000003', now() + interval '1 day', false, null);
    raise exception 'FALHOU 5: atribuição de ferramenta pessoal aceite';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  r := public.dashboard_utilizacao(now() - interval '30 days', now() + interval '1 day');
  if (r -> 'resumo' ->> 'ferramentas_total')::integer <> (select count(*) from public.ferramentas where not arquivada and dono_id is null) then
    raise exception 'FALHOU 5: o dashboard conta ferramentas pessoais';
  end if;
  raise notice 'OK 5: gestão e dashboard';
end $$;
-- 6. Passar a pessoal e voltar à ferramentaria; conta inativa não pode ser dona
do $$
begin
  perform public.definir_dono_ferramenta('cdcdcdcd-2222-0000-0000-000000000001', 'cdcdcdcd-0000-0000-0000-000000000003');
  if (select dono_id from public.ferramentas where id = 'cdcdcdcd-2222-0000-0000-000000000001') is distinct from 'cdcdcdcd-0000-0000-0000-000000000003'::uuid then
    raise exception 'FALHOU 6: dono não definido';
  end if;
  perform public.definir_dono_ferramenta('cdcdcdcd-2222-0000-0000-000000000001', null);
  if (select dono_id from public.ferramentas where id = 'cdcdcdcd-2222-0000-0000-000000000001') is not null then
    raise exception 'FALHOU 6: ferramenta não voltou à ferramentaria';
  end if;
  begin perform public.definir_dono_ferramenta('cdcdcdcd-2222-0000-0000-000000000001', 'cdcdcdcd-0000-0000-0000-000000000004');
    raise exception 'FALHOU 6: conta inativa aceite como dona';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  -- Em uso: não passa a pessoal
  perform public.atribuir_ferramenta('cdcdcdcd-2222-0000-0000-000000000001', 'cdcdcdcd-0000-0000-0000-000000000003', now() + interval '1 day', false, null);
  begin perform public.definir_dono_ferramenta('cdcdcdcd-2222-0000-0000-000000000001', 'cdcdcdcd-0000-0000-0000-000000000002');
    raise exception 'FALHOU 6: ferramenta em uso passou a pessoal';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  raise notice 'OK 6: mudança de dono';
end $$;
do $$ begin raise notice 'TODOS OS TESTES PASSARAM'; end $$;
rollback;
