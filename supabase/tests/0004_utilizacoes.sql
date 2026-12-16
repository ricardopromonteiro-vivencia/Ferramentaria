-- =====================================================================
-- Testes de levantamento, devolução e atribuição (Task 6)
-- Executar no SQL Editor depois das migrações 0001 a 0005.
-- Corre numa transação e faz ROLLBACK no fim: não deixa dados.
-- Sucesso: termina sem erro. Falha: erro a começar por "FALHOU n".
-- =====================================================================
begin;

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000000000', 'dddddddd-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'resp.t6@exemplo.pt', '{"nome":"Resp T6"}'),
  ('00000000-0000-0000-0000-000000000000', 'dddddddd-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'ana.t6@exemplo.pt', '{"nome":"Ana T6"}'),
  ('00000000-0000-0000-0000-000000000000', 'dddddddd-0000-0000-0000-000000000003', 'authenticated', 'authenticated', 'rui.t6@exemplo.pt', '{"nome":"Rui T6"}'),
  ('00000000-0000-0000-0000-000000000000', 'dddddddd-0000-0000-0000-000000000004', 'authenticated', 'authenticated', 'inativo.t6@exemplo.pt', '{"nome":"Inativo T6"}');
update public.perfis set papel = 'responsavel' where id = 'dddddddd-0000-0000-0000-000000000001';
update public.perfis set ativo = false where id = 'dddddddd-0000-0000-0000-000000000004';

insert into public.categorias (id, nome) values ('dddddddd-1111-0000-0000-000000000001', 'Teste T6');
insert into public.ferramentas (id, nome, categoria_id, codigo_interno, local_fisico) values
  ('dddddddd-2222-0000-0000-000000000001', 'Ferramenta T6 A', 'dddddddd-1111-0000-0000-000000000001', 'T6-0001', 'A1'),
  ('dddddddd-2222-0000-0000-000000000002', 'Ferramenta T6 B', 'dddddddd-1111-0000-0000-000000000001', 'T6-0002', 'A2'),
  ('dddddddd-2222-0000-0000-000000000003', 'Ferramenta T6 C', 'dddddddd-1111-0000-0000-000000000001', 'T6-0003', 'A3');

set local role authenticated;

-- 1. Levantar com data prevista: fica em uso, na posse de quem levantou
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000000002","role":"authenticated"}', true);
do $$
declare f public.ferramentas; u public.utilizacoes;
begin
  perform public.levantar_ferramenta('dddddddd-2222-0000-0000-000000000001', now() + interval '2 days', false, '  Obra do cais  ');
  select * into f from public.ferramentas where id = 'dddddddd-2222-0000-0000-000000000001';
  if f.disponibilidade <> 'em_uso' or f.utilizador_em_posse <> 'dddddddd-0000-0000-0000-000000000002' then
    raise exception 'FALHOU 1: estado após levantar (% / %)', f.disponibilidade, f.utilizador_em_posse;
  end if;
  select * into u from public.utilizacoes where ferramenta_id = f.id and devolvido_em is null;
  if u is null or u.indeterminada or u.devolucao_prevista is null or u.notas <> 'Obra do cais' then
    raise exception 'FALHOU 1: utilização aberta incorreta';
  end if;
  if u.registado_por <> 'dddddddd-0000-0000-0000-000000000002' then raise exception 'FALHOU 1: registado_por incorreto'; end if;
  raise notice 'OK 1: levantar com data prevista';
end $$;

-- 2. Sem confirmar quem a tem, outra pessoa não consegue levantar uma ferramenta em uso
--    (a transferência direta com confirmação está em 0005_transferencia_direta.sql)
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000000003","role":"authenticated"}', true);
do $$
begin
  begin
    perform public.levantar_ferramenta('dddddddd-2222-0000-0000-000000000001', null, true);
    raise exception 'FALHOU 2: levantou ferramenta em uso';
  exception when others then
    if sqlerrm like 'FALHOU%' then raise; end if;
    if sqlerrm not like '%na posse de Ana T6%' then raise exception 'FALHOU 2: mensagem inesperada (%)', sqlerrm; end if;
  end;
  raise notice 'OK 2: pedido desatualizado recusado';
end $$;

-- 3. Validação da entrega: indeterminada com data, sem nada, e data passada
do $$
declare v_msg text;
begin
  begin perform public.levantar_ferramenta('dddddddd-2222-0000-0000-000000000002', now() + interval '1 day', true);
    raise exception 'FALHOU 3: aceitou data e indeterminada';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  begin perform public.levantar_ferramenta('dddddddd-2222-0000-0000-000000000002', null, false);
    raise exception 'FALHOU 3: aceitou sem entrega';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  begin perform public.levantar_ferramenta('dddddddd-2222-0000-0000-000000000002', now() - interval '1 hour', false);
    raise exception 'FALHOU 3: aceitou data passada';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  if (select disponibilidade from public.ferramentas where id = 'dddddddd-2222-0000-0000-000000000002') <> 'disponivel' then
    raise exception 'FALHOU 3: ferramenta alterada por pedido inválido';
  end if;
  raise notice 'OK 3: validação da entrega';
end $$;

-- 4. Só quem tem a ferramenta (ou um gestor) devolve
do $$
begin
  begin
    perform public.devolver_ferramenta('dddddddd-2222-0000-0000-000000000001');
    raise exception 'FALHOU 4: outro utilizador devolveu';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  raise notice 'OK 4: devolução restrita';
end $$;

select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000000002","role":"authenticated"}', true);
do $$
declare f public.ferramentas; u public.utilizacoes;
begin
  perform public.devolver_ferramenta('dddddddd-2222-0000-0000-000000000001', 'Sem problemas');
  select * into f from public.ferramentas where id = 'dddddddd-2222-0000-0000-000000000001';
  if f.disponibilidade <> 'disponivel' or f.utilizador_em_posse is not null then
    raise exception 'FALHOU 4: ferramenta não ficou disponível';
  end if;
  select * into u from public.utilizacoes where ferramenta_id = f.id;
  if u.devolvido_em is null or u.devolvido_por <> 'dddddddd-0000-0000-0000-000000000002' or u.notas_devolucao <> 'Sem problemas' then
    raise exception 'FALHOU 4: utilização não fechada corretamente';
  end if;
  begin
    perform public.devolver_ferramenta('dddddddd-2222-0000-0000-000000000001');
    raise exception 'FALHOU 4: devolveu ferramenta que não está em uso';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  raise notice 'OK 4: devolver pelo próprio';
end $$;

-- 5. Entrega indeterminada
do $$
declare u public.utilizacoes;
begin
  perform public.levantar_ferramenta('dddddddd-2222-0000-0000-000000000002', null, true);
  select * into u from public.utilizacoes where ferramenta_id = 'dddddddd-2222-0000-0000-000000000002' and devolvido_em is null;
  if not u.indeterminada or u.devolucao_prevista is not null then raise exception 'FALHOU 5: entrega indeterminada incorreta'; end if;
  raise notice 'OK 5: entrega indeterminada';
end $$;

-- 6. Utilizador não atribui a outros
do $$
begin
  begin
    perform public.atribuir_ferramenta('dddddddd-2222-0000-0000-000000000003', 'dddddddd-0000-0000-0000-000000000003', null, true);
    raise exception 'FALHOU 6: utilizador atribuiu ferramenta';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  raise notice 'OK 6: utilizador não atribui';
end $$;

-- 7. Responsável atribui, não atribui a conta desativada, e transfere de uma pessoa para outra
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000000001","role":"authenticated"}', true);
do $$
declare f public.ferramentas; n integer; u public.utilizacoes;
begin
  perform public.atribuir_ferramenta('dddddddd-2222-0000-0000-000000000003', 'dddddddd-0000-0000-0000-000000000003', now() + interval '1 day', false, 'Atribuída pelo responsável');
  select * into f from public.ferramentas where id = 'dddddddd-2222-0000-0000-000000000003';
  if f.utilizador_em_posse <> 'dddddddd-0000-0000-0000-000000000003' then raise exception 'FALHOU 7: atribuição não aplicada'; end if;

  begin
    perform public.atribuir_ferramenta('dddddddd-2222-0000-0000-000000000001', 'dddddddd-0000-0000-0000-000000000004', null, true);
    raise exception 'FALHOU 7: atribuiu a conta desativada';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;

  -- Transferência: Rui (3) -> Ana (2)
  perform public.atribuir_ferramenta('dddddddd-2222-0000-0000-000000000003', 'dddddddd-0000-0000-0000-000000000002', null, true, null, 'dddddddd-0000-0000-0000-000000000003');
  select count(*) into n from public.utilizacoes where ferramenta_id = 'dddddddd-2222-0000-0000-000000000003' and devolvido_em is null;
  if n <> 1 then raise exception 'FALHOU 7: % utilizações abertas após transferir', n; end if;
  select * into u from public.utilizacoes
   where ferramenta_id = 'dddddddd-2222-0000-0000-000000000003' and utilizador_id = 'dddddddd-0000-0000-0000-000000000003';
  if u.devolvido_em is null or u.notas_devolucao <> 'Transferida para outro utilizador.' then
    raise exception 'FALHOU 7: utilização anterior não fechada';
  end if;
  if (select utilizador_em_posse from public.ferramentas where id = 'dddddddd-2222-0000-0000-000000000003') <> 'dddddddd-0000-0000-0000-000000000002' then
    raise exception 'FALHOU 7: nova posse incorreta';
  end if;
  raise notice 'OK 7: atribuir e transferir';
end $$;

-- 8. Responsável devolve uma ferramenta de outra pessoa
do $$
begin
  perform public.devolver_ferramenta('dddddddd-2222-0000-0000-000000000002', 'Devolvida no balcão');
  if (select disponibilidade from public.ferramentas where id = 'dddddddd-2222-0000-0000-000000000002') <> 'disponivel' then
    raise exception 'FALHOU 8: responsável não devolveu';
  end if;
  raise notice 'OK 8: responsável devolve por outros';
end $$;

-- 9. Alterações diretas são recusadas
do $$
begin
  begin
    insert into public.utilizacoes (ferramenta_id, utilizador_id, indeterminada)
    values ('dddddddd-2222-0000-0000-000000000001', 'dddddddd-0000-0000-0000-000000000001', true);
    raise exception 'FALHOU 9: inseriu utilização diretamente';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  begin
    update public.utilizacoes set notas = 'x';
    raise exception 'FALHOU 9: alterou utilização diretamente';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  begin
    delete from public.utilizacoes;
    raise exception 'FALHOU 9: apagou utilizações';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  raise notice 'OK 9: utilizações só se alteram pelas funções';
end $$;

-- 10. Ferramenta arquivada e ferramenta indisponível não se levantam
reset role;
update public.ferramentas set arquivada = true where id = 'dddddddd-2222-0000-0000-000000000002';
update public.ferramentas set disponibilidade = 'indisponivel', motivo_indisponibilidade = 'em_reparacao', nota_indisponibilidade = 'Motor avariado'
 where id = 'dddddddd-2222-0000-0000-000000000001';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000000003","role":"authenticated"}', true);
do $$
begin
  begin perform public.levantar_ferramenta('dddddddd-2222-0000-0000-000000000002', null, true);
    raise exception 'FALHOU 10: levantou ferramenta arquivada';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  begin perform public.levantar_ferramenta('dddddddd-2222-0000-0000-000000000001', null, true);
    raise exception 'FALHOU 10: levantou ferramenta indisponível';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  raise notice 'OK 10: arquivada e indisponível bloqueadas';
end $$;

-- 11. Utilizações ficam na auditoria, com autor
do $$
declare n integer;
begin
  perform set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000000001","role":"authenticated"}', true);
  select count(*) into n from public.auditoria where tabela = 'utilizacoes' and autor_nome = 'Resp T6';
  if n < 2 then raise exception 'FALHOU 11: utilizações não auditadas (%)', n; end if;
  raise notice 'OK 11: auditoria das utilizações';
end $$;

-- 12. Ferramenta em uso não se remove; com histórico é arquivada
reset role;
update public.ferramentas set arquivada = false where id = 'dddddddd-2222-0000-0000-000000000002';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000000001","role":"authenticated"}', true);
do $$
begin
  begin
    perform public.remover_ferramenta('dddddddd-2222-0000-0000-000000000003');
    raise exception 'FALHOU 12: removeu ferramenta em uso';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  if public.remover_ferramenta('dddddddd-2222-0000-0000-000000000002') <> 'arquivada' then
    raise exception 'FALHOU 12: ferramenta com histórico não foi arquivada';
  end if;
  raise notice 'OK 12: remover respeita utilizações e histórico';
end $$;

-- 13. A base de dados recusa duas utilizações abertas na mesma ferramenta
reset role;
do $$
begin
  begin
    insert into public.utilizacoes (ferramenta_id, utilizador_id, indeterminada)
    values ('dddddddd-2222-0000-0000-000000000003', 'dddddddd-0000-0000-0000-000000000003', true);
    raise exception 'FALHOU 13: duas utilizações abertas';
  exception when unique_violation then null;
  end;
  raise notice 'OK 13: uma utilização aberta por ferramenta';
end $$;

do $$ begin raise notice 'TODOS OS TESTES PASSARAM'; end $$;

rollback;
