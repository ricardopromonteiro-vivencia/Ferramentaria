-- =====================================================================
-- Testes de ferramentas, categorias e auditoria (Task 4)
-- Executar no SQL Editor depois das migrações 0001 e 0002.
-- Corre numa transação e faz ROLLBACK no fim: não deixa dados.
-- Sucesso: termina sem erro. Falha: erro a começar por "FALHOU n".
-- =====================================================================
begin;

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000000000', 'bbbbbbbb-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'resp.t4@exemplo.pt', '{"nome":"Resp T4"}'),
  ('00000000-0000-0000-0000-000000000000', 'bbbbbbbb-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'util.t4@exemplo.pt', '{"nome":"Util T4"}');
update public.perfis set papel = 'responsavel' where id = 'bbbbbbbb-0000-0000-0000-000000000001';

-- 1. Responsável cria categoria e ferramenta; fica auditado
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-0000-0000-000000000001","role":"authenticated"}', true);
do $$
declare v_cat uuid; v_fer uuid; a public.auditoria;
begin
  insert into public.categorias (nome) values ('Teste T4 Elétricas') returning id into v_cat;
  insert into public.ferramentas (nome, categoria_id, codigo_interno, id_rastreamento, tipo_identificacao, local_fisico, peso_kg)
  values ('  Berbequim T4  ', v_cat, 'T4-0001', 'QR-T4-0001', 'qr', 'Armário A1', 2.5)
  returning id into v_fer;

  if (select nome from public.ferramentas where id = v_fer) <> 'Berbequim T4' then
    raise exception 'FALHOU 1: nome não normalizado';
  end if;
  if (select disponibilidade from public.ferramentas where id = v_fer) <> 'disponivel' then
    raise exception 'FALHOU 1: disponibilidade inicial incorreta';
  end if;
  select * into a from public.auditoria where tabela = 'ferramentas' and registo_id = v_fer::text;
  if a is null or a.acao <> 'inserir' or a.autor_nome <> 'Resp T4' then
    raise exception 'FALHOU 1: criação não auditada corretamente';
  end if;
  raise notice 'OK 1: responsável cria e fica auditado';
end $$;

-- 2. Código interno duplicado (sem distinguir maiúsculas) é recusado
do $$
begin
  begin
    insert into public.ferramentas (nome, categoria_id, codigo_interno, local_fisico)
    select 'Duplicada', id, 't4-0001', 'A2' from public.categorias where nome = 'Teste T4 Elétricas';
    raise exception 'FALHOU 2: código interno duplicado aceite';
  exception when unique_violation then
    null;
  end;
  begin
    insert into public.ferramentas (nome, categoria_id, codigo_interno, id_rastreamento, local_fisico)
    select 'Duplicada', id, 'T4-0002', 'qr-t4-0001', 'A2' from public.categorias where nome = 'Teste T4 Elétricas';
    raise exception 'FALHOU 2: ID de rastreamento duplicado aceite';
  exception when unique_violation then
    null;
  end;
  raise notice 'OK 2: códigos únicos';
end $$;

-- 3. Edição regista apenas os campos alterados
do $$
declare v_fer uuid; a public.auditoria;
begin
  select id into v_fer from public.ferramentas where codigo_interno = 'T4-0001';
  update public.ferramentas set local_fisico = 'Armário B2' where id = v_fer;
  select * into a from public.auditoria
  where tabela = 'ferramentas' and registo_id = v_fer::text and acao = 'alterar'
  order by id desc limit 1;
  if a is null or a.campos_alterados <> array['local_fisico'] then
    raise exception 'FALHOU 3: campos alterados incorretos (%)', a.campos_alterados;
  end if;
  if a.antes ->> 'local_fisico' <> 'Armário A1' or a.depois ->> 'local_fisico' <> 'Armário B2' then
    raise exception 'FALHOU 3: valores antes/depois incorretos';
  end if;
  raise notice 'OK 3: alteração auditada com antes e depois';
end $$;

-- 4. Disponibilidade e posse não se alteram diretamente
do $$
begin
  begin
    update public.ferramentas set disponibilidade = 'indisponivel' where codigo_interno = 'T4-0001';
    raise exception 'FALHOU 4: disponibilidade alterada diretamente';
  exception when others then
    if sqlerrm like 'FALHOU%' then raise; end if;
  end;
  raise notice 'OK 4: disponibilidade protegida';
end $$;

-- 5. Utilizador lê ferramentas mas não cria, não altera e não lê auditoria
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}', true);
do $$
declare n integer;
begin
  select count(*) into n from public.ferramentas where codigo_interno = 'T4-0001';
  if n <> 1 then raise exception 'FALHOU 5: utilizador não lê ferramentas'; end if;

  begin
    insert into public.ferramentas (nome, categoria_id, codigo_interno, local_fisico)
    select 'Intrusa', id, 'T4-9999', 'A9' from public.categorias where nome = 'Teste T4 Elétricas';
    raise exception 'FALHOU 5: utilizador criou ferramenta';
  exception when others then
    if sqlerrm like 'FALHOU%' then raise; end if;
  end;

  update public.ferramentas set nome = 'Alterada' where codigo_interno = 'T4-0001';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FALHOU 5: utilizador alterou ferramenta'; end if;

  begin
    insert into public.categorias (nome) values ('Intrusa T4');
    raise exception 'FALHOU 5: utilizador criou categoria';
  exception when others then
    if sqlerrm like 'FALHOU%' then raise; end if;
  end;

  select count(*) into n from public.auditoria;
  if n <> 0 then raise exception 'FALHOU 5: utilizador lê auditoria'; end if;

  begin
    perform public.remover_ferramenta((select id from public.ferramentas where codigo_interno = 'T4-0001'));
    raise exception 'FALHOU 5: utilizador removeu ferramenta';
  exception when others then
    if sqlerrm like 'FALHOU%' then raise; end if;
  end;
  raise notice 'OK 5: utilizador só lê ferramentas';
end $$;

-- 6. Auditoria não pode ser alterada nem apagada (nem pelo dono da base de dados)
reset role;
select set_config('request.jwt.claims', '', true);
do $$
begin
  begin
    update public.auditoria set acao = 'remover';
    raise exception 'FALHOU 6: auditoria alterada';
  exception when others then
    if sqlerrm like 'FALHOU%' then raise; end if;
  end;
  begin
    delete from public.auditoria;
    raise exception 'FALHOU 6: auditoria apagada';
  exception when others then
    if sqlerrm like 'FALHOU%' then raise; end if;
  end;
  raise notice 'OK 6: auditoria imutável';
end $$;

-- 7. Indisponível exige motivo e nota
do $$
begin
  begin
    update public.ferramentas set disponibilidade = 'indisponivel', motivo_indisponibilidade = 'em_reparacao', nota_indisponibilidade = '  '
    where codigo_interno = 'T4-0001';
    raise exception 'FALHOU 7: indisponível sem nota aceite';
  exception when check_violation then
    null;
  end;
  raise notice 'OK 7: indisponível exige nota';
end $$;

-- 8. Responsável arquiva, restaura e remove; categoria com ferramentas não pode ser apagada
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-0000-0000-000000000001","role":"authenticated"}', true);
do $$
declare v_fer uuid; v_res text;
begin
  select id into v_fer from public.ferramentas where codigo_interno = 'T4-0001';

  perform public.arquivar_ferramenta(v_fer);
  if not (select arquivada from public.ferramentas where id = v_fer) then raise exception 'FALHOU 8: não arquivou'; end if;
  if (select arquivada_em from public.ferramentas where id = v_fer) is null then raise exception 'FALHOU 8: sem data de arquivo'; end if;
  perform public.restaurar_ferramenta(v_fer);
  if (select arquivada from public.ferramentas where id = v_fer) then raise exception 'FALHOU 8: não restaurou'; end if;

  begin
    delete from public.categorias where nome = 'Teste T4 Elétricas';
    raise exception 'FALHOU 8: categoria com ferramentas apagada';
  exception when foreign_key_violation or restrict_violation then
    null;
  end;

  v_res := public.remover_ferramenta(v_fer);
  if v_res <> 'removida' then raise exception 'FALHOU 8: resultado inesperado (%)', v_res; end if;
  if exists (select 1 from public.ferramentas where id = v_fer) then raise exception 'FALHOU 8: ferramenta não removida'; end if;
  if not exists (select 1 from public.auditoria where registo_id = v_fer::text and acao = 'remover') then
    raise exception 'FALHOU 8: remoção não auditada';
  end if;

  delete from public.categorias where nome = 'Teste T4 Elétricas';
  raise notice 'OK 8: arquivar, restaurar, remover e proteção de categorias';
end $$;

do $$ begin raise notice 'TODOS OS TESTES PASSARAM'; end $$;

rollback;
