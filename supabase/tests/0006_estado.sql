-- =====================================================================
-- Testes do estado indisponível e do histórico de estado (Task 8)
-- Executar no SQL Editor depois das migrações 0001 a 0006.
-- Corre numa transação e faz ROLLBACK no fim: não deixa dados.
-- Sucesso: termina sem erro. Falha: erro a começar por "FALHOU n".
-- =====================================================================
begin;

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000000000', 'ffffffff-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'resp.t8@exemplo.pt', '{"nome":"Resp T8"}'),
  ('00000000-0000-0000-0000-000000000000', 'ffffffff-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'util.t8@exemplo.pt', '{"nome":"Util T8"}');
update public.perfis set papel = 'responsavel' where id = 'ffffffff-0000-0000-0000-000000000001';

insert into public.categorias (id, nome) values ('ffffffff-1111-0000-0000-000000000001', 'Teste T8');
insert into public.ferramentas (id, nome, categoria_id, codigo_interno, local_fisico) values
  ('ffffffff-2222-0000-0000-000000000001', 'Ferramenta T8 A', 'ffffffff-1111-0000-0000-000000000001', 'T8-0001', 'A1'),
  ('ffffffff-2222-0000-0000-000000000002', 'Ferramenta T8 B', 'ffffffff-1111-0000-0000-000000000001', 'T8-0002', 'A2'),
  ('ffffffff-2222-0000-0000-000000000003', 'Ferramenta T8 C', 'ffffffff-1111-0000-0000-000000000001', 'T8-0003', 'A3');

-- 1. Cada ferramenta nova fica com o estado inicial registado
do $$
declare n integer;
begin
  select count(*) into n from public.historico_estado
   where ferramenta_id in ('ffffffff-2222-0000-0000-000000000001', 'ffffffff-2222-0000-0000-000000000002', 'ffffffff-2222-0000-0000-000000000003')
     and tipo = 'conservacao' and estado_anterior is null and estado_novo = 'bom';
  if n <> 3 then raise exception 'FALHOU 1: % estados iniciais em vez de 3', n; end if;
  raise notice 'OK 1: estado inicial registado';
end $$;

set local role authenticated;

-- B fica na posse do utilizador
select set_config('request.jwt.claims', '{"sub":"ffffffff-0000-0000-0000-000000000002","role":"authenticated"}', true);
select public.levantar_ferramenta('ffffffff-2222-0000-0000-000000000002', null, true, null, null);

-- 2. Utilizador não altera estados
do $$
begin
  begin perform public.marcar_indisponivel('ffffffff-2222-0000-0000-000000000001', 'perdida', 'Não encontro');
    raise exception 'FALHOU 2: utilizador marcou indisponível';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  begin perform public.tornar_disponivel('ffffffff-2222-0000-0000-000000000001');
    raise exception 'FALHOU 2: utilizador tornou disponível';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  begin perform public.registar_conservacao('ffffffff-2222-0000-0000-000000000001', 'mau', 'x');
    raise exception 'FALHOU 2: utilizador registou conservação';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  raise notice 'OK 2: utilizador não altera estados';
end $$;

-- 3. A nota é obrigatória
select set_config('request.jwt.claims', '{"sub":"ffffffff-0000-0000-0000-000000000001","role":"authenticated"}', true);
do $$
begin
  begin perform public.marcar_indisponivel('ffffffff-2222-0000-0000-000000000001', 'em_reparacao', null);
    raise exception 'FALHOU 3: aceitou sem nota';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  begin perform public.marcar_indisponivel('ffffffff-2222-0000-0000-000000000001', 'em_reparacao', '   ');
    raise exception 'FALHOU 3: aceitou nota em branco';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  if (select disponibilidade from public.ferramentas where id = 'ffffffff-2222-0000-0000-000000000001') <> 'disponivel' then
    raise exception 'FALHOU 3: ferramenta alterada por pedido inválido';
  end if;
  raise notice 'OK 3: nota obrigatória';
end $$;

-- 4. Marcar indisponível: guarda motivo e nota, regista no histórico e bloqueia levantamentos
do $$
declare f public.ferramentas; e public.historico_estado;
begin
  perform public.marcar_indisponivel('ffffffff-2222-0000-0000-000000000001', 'em_reparacao', '  Motor avariado, enviado ao fornecedor  ');
  select * into f from public.ferramentas where id = 'ffffffff-2222-0000-0000-000000000001';
  if f.disponibilidade <> 'indisponivel' or f.motivo_indisponibilidade <> 'em_reparacao'
     or f.nota_indisponibilidade <> 'Motor avariado, enviado ao fornecedor' then
    raise exception 'FALHOU 4: estado da ferramenta incorreto';
  end if;
  select * into e from public.historico_estado
   where ferramenta_id = f.id and tipo = 'disponibilidade';
  if e.estado_anterior <> 'disponivel' or e.estado_novo <> 'indisponivel' or e.motivo <> 'em_reparacao'
     or e.nota <> 'Motor avariado, enviado ao fornecedor' or e.autor_id <> 'ffffffff-0000-0000-0000-000000000001' then
    raise exception 'FALHOU 4: evento de histórico incorreto';
  end if;
  raise notice 'OK 4: marcar indisponível';
end $$;

select set_config('request.jwt.claims', '{"sub":"ffffffff-0000-0000-0000-000000000002","role":"authenticated"}', true);
do $$
begin
  begin perform public.levantar_ferramenta('ffffffff-2222-0000-0000-000000000001', null, true);
    raise exception 'FALHOU 4: levantou ferramenta indisponível';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  raise notice 'OK 4: levantamento bloqueado';
end $$;

-- 5. Marcar indisponível uma ferramenta em uso força a devolução
select set_config('request.jwt.claims', '{"sub":"ffffffff-0000-0000-0000-000000000001","role":"authenticated"}', true);
do $$
declare f public.ferramentas; u public.utilizacoes; e public.historico_estado;
begin
  perform public.marcar_indisponivel('ffffffff-2222-0000-0000-000000000002', 'perdida', 'Não foi encontrada na obra');
  select * into f from public.ferramentas where id = 'ffffffff-2222-0000-0000-000000000002';
  if f.disponibilidade <> 'indisponivel' or f.utilizador_em_posse is not null then
    raise exception 'FALHOU 5: ferramenta em uso não ficou indisponível sem posse';
  end if;
  select * into u from public.utilizacoes where ferramenta_id = f.id;
  if u.devolvido_em is null or u.devolvido_por <> 'ffffffff-0000-0000-0000-000000000001'
     or u.notas_devolucao <> 'Devolução forçada: ferramenta marcada como indisponível (perdida).' then
    raise exception 'FALHOU 5: devolução forçada incorreta (%)', u.notas_devolucao;
  end if;
  select * into e from public.historico_estado where ferramenta_id = f.id and tipo = 'disponibilidade';
  if e.estado_anterior <> 'em_uso' or e.motivo <> 'perdida' then raise exception 'FALHOU 5: evento incorreto'; end if;
  raise notice 'OK 5: devolução forçada';
end $$;

-- 6. Alterar o motivo de uma ferramenta já indisponível; repetir o mesmo é recusado
do $$
declare n integer;
begin
  perform public.marcar_indisponivel('ffffffff-2222-0000-0000-000000000001', 'abatida', 'Sem reparação possível');
  if (select motivo_indisponibilidade from public.ferramentas where id = 'ffffffff-2222-0000-0000-000000000001') <> 'abatida' then
    raise exception 'FALHOU 6: motivo não alterado';
  end if;
  begin perform public.marcar_indisponivel('ffffffff-2222-0000-0000-000000000001', 'abatida', 'Sem reparação possível');
    raise exception 'FALHOU 6: aceitou o mesmo motivo e nota';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  select count(*) into n from public.historico_estado where ferramenta_id = 'ffffffff-2222-0000-0000-000000000001' and tipo = 'disponibilidade';
  if n <> 2 then raise exception 'FALHOU 6: % eventos em vez de 2', n; end if;
  raise notice 'OK 6: alterar motivo';
end $$;

-- 7. Tornar disponível limpa o motivo e a nota, e volta a permitir levantamentos
do $$
declare f public.ferramentas; e public.historico_estado;
begin
  begin perform public.tornar_disponivel('ffffffff-2222-0000-0000-000000000003');
    raise exception 'FALHOU 7: tornou disponível uma ferramenta já disponível';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;

  perform public.tornar_disponivel('ffffffff-2222-0000-0000-000000000001', 'Encontrada reparação alternativa');
  select * into f from public.ferramentas where id = 'ffffffff-2222-0000-0000-000000000001';
  if f.disponibilidade <> 'disponivel' or f.motivo_indisponibilidade is not null or f.nota_indisponibilidade is not null then
    raise exception 'FALHOU 7: motivo ou nota não limpos';
  end if;
  select * into e from public.historico_estado where ferramenta_id = f.id and tipo = 'disponibilidade' and estado_novo = 'disponivel';
  if e.motivo <> 'abatida' or e.nota <> 'Encontrada reparação alternativa' or e.estado_anterior <> 'indisponivel' then
    raise exception 'FALHOU 7: evento de histórico incorreto';
  end if;
  perform public.levantar_ferramenta('ffffffff-2222-0000-0000-000000000001', null, true);
  raise notice 'OK 7: tornar disponível';
end $$;

-- 8. Estado de conservação: só pela função, com histórico
do $$
declare e public.historico_estado;
begin
  begin update public.ferramentas set estado_conservacao = 'mau' where id = 'ffffffff-2222-0000-0000-000000000003';
    raise exception 'FALHOU 8: alterou a conservação diretamente';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;

  begin perform public.registar_conservacao('ffffffff-2222-0000-0000-000000000003', 'bom');
    raise exception 'FALHOU 8: aceitou o mesmo estado';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;

  perform public.registar_conservacao('ffffffff-2222-0000-0000-000000000003', 'razoavel', 'Desgaste nos mordentes');
  if (select estado_conservacao from public.ferramentas where id = 'ffffffff-2222-0000-0000-000000000003') <> 'razoavel' then
    raise exception 'FALHOU 8: conservação não alterada';
  end if;
  select * into e from public.historico_estado
   where ferramenta_id = 'ffffffff-2222-0000-0000-000000000003' and tipo = 'conservacao' and estado_anterior is not null;
  if e.estado_anterior <> 'bom' or e.estado_novo <> 'razoavel' or e.nota <> 'Desgaste nos mordentes' then
    raise exception 'FALHOU 8: evento de conservação incorreto';
  end if;
  raise notice 'OK 8: estado de conservação com histórico';
end $$;

-- 9. Ferramenta arquivada não muda de estado
do $$
begin
  perform public.arquivar_ferramenta('ffffffff-2222-0000-0000-000000000003');
  begin perform public.marcar_indisponivel('ffffffff-2222-0000-0000-000000000003', 'perdida', 'x');
    raise exception 'FALHOU 9: marcou ferramenta arquivada';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  perform public.restaurar_ferramenta('ffffffff-2222-0000-0000-000000000003');
  raise notice 'OK 9: arquivada não muda de estado';
end $$;

-- 10. Utilizadores leem o histórico mas não escrevem nele
select set_config('request.jwt.claims', '{"sub":"ffffffff-0000-0000-0000-000000000002","role":"authenticated"}', true);
do $$
declare n integer;
begin
  select count(*) into n from public.historico_estado where ferramenta_id = 'ffffffff-2222-0000-0000-000000000001';
  if n < 3 then raise exception 'FALHOU 10: utilizador não lê o histórico (%)', n; end if;
  begin
    insert into public.historico_estado (ferramenta_id, tipo, estado_novo) values ('ffffffff-2222-0000-0000-000000000001', 'conservacao', 'bom');
    raise exception 'FALHOU 10: utilizador escreveu no histórico';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  raise notice 'OK 10: histórico só de leitura';
end $$;

-- 11. As alterações ficam também na auditoria; remover respeita o histórico de estado
select set_config('request.jwt.claims', '{"sub":"ffffffff-0000-0000-0000-000000000001","role":"authenticated"}', true);
do $$
declare n integer; novo uuid;
begin
  select count(*) into n from public.auditoria
   where tabela = 'ferramentas' and registo_id = 'ffffffff-2222-0000-0000-000000000001'
     and 'disponibilidade' = any(campos_alterados) and autor_nome = 'Resp T8';
  if n < 2 then raise exception 'FALHOU 11: alterações de estado não auditadas (%)', n; end if;

  -- Com alterações de estado: arquiva (o utilizador tem a ferramenta, por isso devolve-se primeiro)
  perform public.devolver_ferramenta('ffffffff-2222-0000-0000-000000000001');
  if public.remover_ferramenta('ffffffff-2222-0000-0000-000000000001') <> 'arquivada' then
    raise exception 'FALHOU 11: ferramenta com histórico de estado foi apagada';
  end if;

  -- Só com o estado inicial: apaga, e o estado inicial vai com ela
  insert into public.ferramentas (nome, categoria_id, codigo_interno, local_fisico)
  values ('Ferramenta T8 nova', 'ffffffff-1111-0000-0000-000000000001', 'T8-0099', 'Z9') returning id into novo;
  if (select count(*) from public.historico_estado where ferramenta_id = novo) <> 1 then
    raise exception 'FALHOU 11: estado inicial não registado na criação';
  end if;
  if public.remover_ferramenta(novo) <> 'removida' then raise exception 'FALHOU 11: ferramenta nova não foi removida'; end if;
  raise notice 'OK 11: auditoria e remoção';
end $$;

do $$ begin raise notice 'TODOS OS TESTES PASSARAM'; end $$;

rollback;
