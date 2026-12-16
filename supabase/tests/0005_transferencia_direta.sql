-- =====================================================================
-- Testes da transferência direta entre utilizadores (Task 6, complemento)
-- Executar no SQL Editor depois das migrações 0001 a 0005.
-- Corre numa transação e faz ROLLBACK no fim: não deixa dados.
-- Sucesso: termina sem erro. Falha: erro a começar por "FALHOU n".
-- =====================================================================
begin;

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000000000', 'eeeeeeee-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'ana.t7@exemplo.pt', '{"nome":"Ana T7"}'),
  ('00000000-0000-0000-0000-000000000000', 'eeeeeeee-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'rui.t7@exemplo.pt', '{"nome":"Rui T7"}'),
  ('00000000-0000-0000-0000-000000000000', 'eeeeeeee-0000-0000-0000-000000000003', 'authenticated', 'authenticated', 'eva.t7@exemplo.pt', '{"nome":"Eva T7"}');

insert into public.categorias (id, nome) values ('eeeeeeee-1111-0000-0000-000000000001', 'Teste T7');
insert into public.ferramentas (id, nome, categoria_id, codigo_interno, local_fisico)
values ('eeeeeeee-2222-0000-0000-000000000001', 'Ferramenta T7', 'eeeeeeee-1111-0000-0000-000000000001', 'T7-0001', 'A1');

set local role authenticated;

-- 1. A levanta a ferramenta
select set_config('request.jwt.claims', '{"sub":"eeeeeeee-0000-0000-0000-000000000001","role":"authenticated"}', true);
select public.levantar_ferramenta('eeeeeeee-2222-0000-0000-000000000001', now() + interval '1 day', false, null, null);

-- 2. B levanta a ferramenta que está com A: a posse passa para B, sem passar pela ferramentaria
select set_config('request.jwt.claims', '{"sub":"eeeeeeee-0000-0000-0000-000000000002","role":"authenticated"}', true);
do $$
declare f public.ferramentas; antiga public.utilizacoes; nova public.utilizacoes; n integer;
begin
  perform public.levantar_ferramenta('eeeeeeee-2222-0000-0000-000000000001', null, true, 'Preciso para a obra B', 'eeeeeeee-0000-0000-0000-000000000001');

  select * into f from public.ferramentas where id = 'eeeeeeee-2222-0000-0000-000000000001';
  if f.disponibilidade <> 'em_uso' or f.utilizador_em_posse <> 'eeeeeeee-0000-0000-0000-000000000002' then
    raise exception 'FALHOU 2: posse não passou para B (% / %)', f.disponibilidade, f.utilizador_em_posse;
  end if;

  select * into antiga from public.utilizacoes
   where ferramenta_id = f.id and utilizador_id = 'eeeeeeee-0000-0000-0000-000000000001';
  if antiga.devolvido_em is null then raise exception 'FALHOU 2: utilização de A não foi fechada'; end if;
  if antiga.devolvido_por <> 'eeeeeeee-0000-0000-0000-000000000002' then raise exception 'FALHOU 2: devolvido_por incorreto'; end if;
  if antiga.notas_devolucao <> 'Transferida para Rui T7.' then raise exception 'FALHOU 2: nota de transferência incorreta (%)', antiga.notas_devolucao; end if;

  select * into nova from public.utilizacoes
   where ferramenta_id = f.id and utilizador_id = 'eeeeeeee-0000-0000-0000-000000000002' and devolvido_em is null;
  if nova is null or not nova.indeterminada or nova.notas <> 'Preciso para a obra B' then
    raise exception 'FALHOU 2: utilização de B incorreta';
  end if;

  select count(*) into n from public.utilizacoes where ferramenta_id = f.id and devolvido_em is null;
  if n <> 1 then raise exception 'FALHOU 2: % utilizações abertas', n; end if;
  raise notice 'OK 2: transferência direta entre utilizadores';
end $$;

-- 3. O pedido é recusado se a ferramenta mudou de mãos desde que o utilizador a viu
select set_config('request.jwt.claims', '{"sub":"eeeeeeee-0000-0000-0000-000000000003","role":"authenticated"}', true);
do $$
begin
  -- C viu a ferramenta disponível (esperava ninguém), mas agora está com B
  begin
    perform public.levantar_ferramenta('eeeeeeee-2222-0000-0000-000000000001', null, true, null, null);
    raise exception 'FALHOU 3: levantou sem confirmar quem a tinha';
  exception when others then
    if sqlerrm like 'FALHOU%' then raise; end if;
    if sqlerrm not like '%mudou de mãos%Rui T7%' then raise exception 'FALHOU 3: mensagem inesperada (%)', sqlerrm; end if;
  end;
  -- C viu a ferramenta com A (desatualizado): agora está com B
  begin
    perform public.levantar_ferramenta('eeeeeeee-2222-0000-0000-000000000001', null, true, null, 'eeeeeeee-0000-0000-0000-000000000001');
    raise exception 'FALHOU 3: levantou com informação desatualizada';
  exception when others then
    if sqlerrm like 'FALHOU%' then raise; end if;
  end;
  if (select utilizador_em_posse from public.ferramentas where id = 'eeeeeeee-2222-0000-0000-000000000001') <> 'eeeeeeee-0000-0000-0000-000000000002' then
    raise exception 'FALHOU 3: a posse foi alterada por um pedido recusado';
  end if;
  raise notice 'OK 3: pedido desatualizado recusado';
end $$;

-- 4. Não se transfere para quem já tem a ferramenta
select set_config('request.jwt.claims', '{"sub":"eeeeeeee-0000-0000-0000-000000000002","role":"authenticated"}', true);
do $$
begin
  begin
    perform public.levantar_ferramenta('eeeeeeee-2222-0000-0000-000000000001', null, true, null, 'eeeeeeee-0000-0000-0000-000000000002');
    raise exception 'FALHOU 4: transferiu para o próprio detentor';
  exception when others then
    if sqlerrm like 'FALHOU%' then raise; end if;
    if sqlerrm not like '%já está na posse deste utilizador%' then raise exception 'FALHOU 4: mensagem inesperada (%)', sqlerrm; end if;
  end;
  raise notice 'OK 4: não transfere para o próprio';
end $$;

-- 5. Com a informação certa, C leva a ferramenta a B; e as ferramentas devolvidas entretanto levantam-se normalmente
select set_config('request.jwt.claims', '{"sub":"eeeeeeee-0000-0000-0000-000000000003","role":"authenticated"}', true);
do $$
begin
  perform public.levantar_ferramenta('eeeeeeee-2222-0000-0000-000000000001', null, true, null, 'eeeeeeee-0000-0000-0000-000000000002');
  if (select utilizador_em_posse from public.ferramentas where id = 'eeeeeeee-2222-0000-0000-000000000001') <> 'eeeeeeee-0000-0000-0000-000000000003' then
    raise exception 'FALHOU 5: segunda transferência não aplicada';
  end if;
  perform public.devolver_ferramenta('eeeeeeee-2222-0000-0000-000000000001');

  -- A viu a ferramenta com C, mas C devolveu entretanto: A pode levantá-la
  perform set_config('request.jwt.claims', '{"sub":"eeeeeeee-0000-0000-0000-000000000001","role":"authenticated"}', true);
  perform public.levantar_ferramenta('eeeeeeee-2222-0000-0000-000000000001', null, true, null, 'eeeeeeee-0000-0000-0000-000000000003');
  if (select utilizador_em_posse from public.ferramentas where id = 'eeeeeeee-2222-0000-0000-000000000001') <> 'eeeeeeee-0000-0000-0000-000000000001' then
    raise exception 'FALHOU 5: levantamento após devolução não aplicado';
  end if;
  raise notice 'OK 5: transferências em cadeia e levantamento após devolução';
end $$;

-- 6. O histórico fica completo e auditado
reset role;
do $$
declare n integer;
begin
  select count(*) into n from public.utilizacoes where ferramenta_id = 'eeeeeeee-2222-0000-0000-000000000001';
  if n <> 4 then raise exception 'FALHOU 6: % utilizações em vez de 4', n; end if;
  select count(*) into n from public.utilizacoes
   where ferramenta_id = 'eeeeeeee-2222-0000-0000-000000000001' and notas_devolucao like 'Transferida para %';
  if n <> 2 then raise exception 'FALHOU 6: % transferências registadas em vez de 2', n; end if;
  select count(*) into n from public.auditoria where tabela = 'utilizacoes' and autor_nome = 'Rui T7';
  if n < 2 then raise exception 'FALHOU 6: transferência não auditada'; end if;
  raise notice 'OK 6: histórico e auditoria da transferência';
end $$;

do $$ begin raise notice 'TODOS OS TESTES PASSARAM'; end $$;

rollback;
