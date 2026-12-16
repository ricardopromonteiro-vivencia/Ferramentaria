-- =====================================================================
-- Testes das reservas informativas (Task 10)
-- Executar no SQL Editor depois das migrações 0001 a 0008.
-- Corre numa transação e faz ROLLBACK no fim: não deixa dados.
-- Sucesso: termina sem erro. Falha: erro a começar por "FALHOU n".
-- =====================================================================
begin;

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000000000', 'bcbcbcbc-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'resp.t10@exemplo.pt', '{"nome":"Resp T10"}'),
  ('00000000-0000-0000-0000-000000000000', 'bcbcbcbc-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'ana.t10@exemplo.pt', '{"nome":"Ana T10"}'),
  ('00000000-0000-0000-0000-000000000000', 'bcbcbcbc-0000-0000-0000-000000000003', 'authenticated', 'authenticated', 'rui.t10@exemplo.pt', '{"nome":"Rui T10"}'),
  ('00000000-0000-0000-0000-000000000000', 'bcbcbcbc-0000-0000-0000-000000000004', 'authenticated', 'authenticated', 'inativo.t10@exemplo.pt', '{"nome":"Inativo T10"}');
update public.perfis set papel = 'responsavel' where id = 'bcbcbcbc-0000-0000-0000-000000000001';
update public.perfis set ativo = false where id = 'bcbcbcbc-0000-0000-0000-000000000004';

insert into public.categorias (id, nome) values ('bcbcbcbc-1111-0000-0000-000000000001', 'Teste T10');
insert into public.ferramentas (id, nome, categoria_id, codigo_interno, local_fisico, arquivada) values
  ('bcbcbcbc-2222-0000-0000-000000000001', 'Ferramenta T10 A', 'bcbcbcbc-1111-0000-0000-000000000001', 'T10-0001', 'A1', false),
  ('bcbcbcbc-2222-0000-0000-000000000002', 'Ferramenta T10 B', 'bcbcbcbc-1111-0000-0000-000000000001', 'T10-0002', 'A2', false),
  ('bcbcbcbc-2222-0000-0000-000000000003', 'Ferramenta T10 arquivada', 'bcbcbcbc-1111-0000-0000-000000000001', 'T10-0003', 'A3', true);

set local role authenticated;

-- 1. Qualquer utilizador reserva para si
select set_config('request.jwt.claims', '{"sub":"bcbcbcbc-0000-0000-0000-000000000002","role":"authenticated"}', true);
do $$
declare r public.reservas;
begin
  perform public.criar_reserva('bcbcbcbc-2222-0000-0000-000000000001', now() + interval '1 day', now() + interval '2 days', '  Obra do cais  ');
  select * into r from public.reservas where ferramenta_id = 'bcbcbcbc-2222-0000-0000-000000000001';
  if r.utilizador_id <> 'bcbcbcbc-0000-0000-0000-000000000002' or r.notas <> 'Obra do cais' or r.cancelada_em is not null then
    raise exception 'FALHOU 1: reserva incorreta';
  end if;
  raise notice 'OK 1: criar reserva';
end $$;

-- 2. Reservas sobrepostas são permitidas (é só informativo)
select set_config('request.jwt.claims', '{"sub":"bcbcbcbc-0000-0000-0000-000000000003","role":"authenticated"}', true);
do $$
declare n integer;
begin
  perform public.criar_reserva('bcbcbcbc-2222-0000-0000-000000000001', now() + interval '1 day 6 hours', now() + interval '1 day 12 hours');
  select count(*) into n from public.reservas where ferramenta_id = 'bcbcbcbc-2222-0000-0000-000000000001';
  if n <> 2 then raise exception 'FALHOU 2: % reservas em vez de 2', n; end if;
  raise notice 'OK 2: reservas sobrepostas permitidas';
end $$;

-- 3. Uma reserva não bloqueia levantamentos, nem de outra pessoa nem de quem reservou
select set_config('request.jwt.claims', '{"sub":"bcbcbcbc-0000-0000-0000-000000000003","role":"authenticated"}', true);
do $$
begin
  -- A reserva da Ana começa daqui a 1 dia; o Rui levanta agora e fica com a ferramenta
  perform public.levantar_ferramenta('bcbcbcbc-2222-0000-0000-000000000001', now() + interval '3 days', false);
  if (select utilizador_em_posse from public.ferramentas where id = 'bcbcbcbc-2222-0000-0000-000000000001') <> 'bcbcbcbc-0000-0000-0000-000000000003' then
    raise exception 'FALHOU 3: levantamento bloqueado por reserva';
  end if;
  raise notice 'OK 3: reservas não bloqueiam levantamentos';
end $$;

-- 4. Validações
do $$
begin
  begin perform public.criar_reserva('bcbcbcbc-2222-0000-0000-000000000002', now() + interval '2 days', now() + interval '1 day');
    raise exception 'FALHOU 4: fim antes do início aceite';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  begin perform public.criar_reserva('bcbcbcbc-2222-0000-0000-000000000002', now() + interval '1 day', now() + interval '1 day');
    raise exception 'FALHOU 4: período vazio aceite';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  begin perform public.criar_reserva('bcbcbcbc-2222-0000-0000-000000000002', now() - interval '3 days', now() - interval '2 days');
    raise exception 'FALHOU 4: reserva no passado aceite';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  begin perform public.criar_reserva('bcbcbcbc-2222-0000-0000-000000000002', now(), now() + interval '400 days');
    raise exception 'FALHOU 4: reserva de mais de 366 dias aceite';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  begin perform public.criar_reserva('bcbcbcbc-2222-0000-0000-000000000003', now() + interval '1 day', now() + interval '2 days');
    raise exception 'FALHOU 4: reserva de ferramenta arquivada aceite';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  begin perform public.criar_reserva('00000000-0000-0000-0000-00000000dead', now() + interval '1 day', now() + interval '2 days');
    raise exception 'FALHOU 4: ferramenta inexistente aceite';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  begin perform public.criar_reserva('bcbcbcbc-2222-0000-0000-000000000002', null, now() + interval '2 days');
    raise exception 'FALHOU 4: sem início aceite';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  -- Uma reserva que já começou mas ainda não terminou é válida
  perform public.criar_reserva('bcbcbcbc-2222-0000-0000-000000000002', now() - interval '1 hour', now() + interval '2 hours');
  raise notice 'OK 4: validações';
end $$;

-- 5. Conta desativada não reserva
select set_config('request.jwt.claims', '{"sub":"bcbcbcbc-0000-0000-0000-000000000004","role":"authenticated"}', true);
do $$
begin
  begin perform public.criar_reserva('bcbcbcbc-2222-0000-0000-000000000002', now() + interval '1 day', now() + interval '2 days');
    raise exception 'FALHOU 5: conta desativada reservou';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  raise notice 'OK 5: conta desativada não reserva';
end $$;

-- 6. Todos leem as reservas, mas nada se altera por escrita direta
select set_config('request.jwt.claims', '{"sub":"bcbcbcbc-0000-0000-0000-000000000003","role":"authenticated"}', true);
do $$
declare n integer;
begin
  select count(*) into n from public.reservas where ferramenta_id = 'bcbcbcbc-2222-0000-0000-000000000001';
  if n <> 2 then raise exception 'FALHOU 6: utilizador não vê as reservas de outros (%)', n; end if;
  begin insert into public.reservas (ferramenta_id, utilizador_id, inicio, fim) values ('bcbcbcbc-2222-0000-0000-000000000002', 'bcbcbcbc-0000-0000-0000-000000000003', now(), now() + interval '1 day');
    raise exception 'FALHOU 6: inseriu diretamente';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  begin update public.reservas set cancelada_em = now();
    raise exception 'FALHOU 6: alterou diretamente';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  begin delete from public.reservas;
    raise exception 'FALHOU 6: apagou diretamente';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  raise notice 'OK 6: leitura para todos, escrita só pelas funções';
end $$;

-- 7. Só o autor, ou um responsável, cancela
do $$
declare v_ana uuid; v_rui uuid;
begin
  select id into v_ana from public.reservas where utilizador_id = 'bcbcbcbc-0000-0000-0000-000000000002';
  select id into v_rui from public.reservas where utilizador_id = 'bcbcbcbc-0000-0000-0000-000000000003' and ferramenta_id = 'bcbcbcbc-2222-0000-0000-000000000001';

  -- O Rui não cancela a da Ana
  begin perform public.cancelar_reserva(v_ana);
    raise exception 'FALHOU 7: cancelou reserva de outra pessoa';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;

  -- Cancela a sua
  perform public.cancelar_reserva(v_rui);
  if (select cancelada_em from public.reservas where id = v_rui) is null
     or (select cancelada_por from public.reservas where id = v_rui) <> 'bcbcbcbc-0000-0000-0000-000000000003' then
    raise exception 'FALHOU 7: cancelamento pelo autor incorreto';
  end if;
  -- Não cancela duas vezes
  begin perform public.cancelar_reserva(v_rui);
    raise exception 'FALHOU 7: cancelou duas vezes';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;

  -- O responsável cancela a da Ana
  perform set_config('request.jwt.claims', '{"sub":"bcbcbcbc-0000-0000-0000-000000000001","role":"authenticated"}', true);
  perform public.cancelar_reserva(v_ana);
  if (select cancelada_por from public.reservas where id = v_ana) <> 'bcbcbcbc-0000-0000-0000-000000000001' then
    raise exception 'FALHOU 7: cancelamento pelo responsável incorreto';
  end if;
  raise notice 'OK 7: cancelar reservas';
end $$;

-- 8. Reserva já terminada não se cancela
reset role;
insert into public.reservas (id, ferramenta_id, utilizador_id, inicio, fim)
values ('bcbcbcbc-3333-0000-0000-000000000001', 'bcbcbcbc-2222-0000-0000-000000000002', 'bcbcbcbc-0000-0000-0000-000000000002', now() - interval '3 days', now() - interval '2 days');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"bcbcbcbc-0000-0000-0000-000000000002","role":"authenticated"}', true);
do $$
begin
  begin perform public.cancelar_reserva('bcbcbcbc-3333-0000-0000-000000000001');
    raise exception 'FALHOU 8: cancelou reserva terminada';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  begin perform public.cancelar_reserva('00000000-0000-0000-0000-00000000dead');
    raise exception 'FALHOU 8: cancelou reserva inexistente';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  raise notice 'OK 8: reserva terminada não se cancela';
end $$;

-- 9. Auditoria, e ferramentas com reservas são arquivadas em vez de apagadas
select set_config('request.jwt.claims', '{"sub":"bcbcbcbc-0000-0000-0000-000000000001","role":"authenticated"}', true);
do $$
declare n integer;
begin
  select count(*) into n from public.auditoria where tabela = 'reservas';
  if n < 5 then raise exception 'FALHOU 9: reservas não auditadas (%)', n; end if;
  -- B só tem reservas (sem utilizações, anexos ou manutenção): as reservas bastam para arquivar
  if public.remover_ferramenta('bcbcbcbc-2222-0000-0000-000000000002') <> 'arquivada' then
    raise exception 'FALHOU 9: ferramenta com reservas foi apagada';
  end if;
  raise notice 'OK 9: auditoria e remoção';
end $$;

do $$ begin raise notice 'TODOS OS TESTES PASSARAM'; end $$;

rollback;
