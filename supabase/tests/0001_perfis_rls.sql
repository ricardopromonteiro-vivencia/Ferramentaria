-- =====================================================================
-- Testes das regras de acesso de perfis (Task 2)
-- Executar no SQL Editor do Supabase, depois da migração.
-- Corre numa transação e faz ROLLBACK no fim: não deixa dados.
-- Resultado esperado: mensagens "OK" e, no fim, "TODOS OS TESTES PASSARAM".
-- Qualquer falha interrompe o script com uma mensagem "FALHOU".
-- =====================================================================
begin;

-- Utilizadores de teste
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'admin.teste@exemplo.pt', '{"nome":"Admin Teste"}'),
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'resp.teste@exemplo.pt', '{"nome":"Responsavel Teste"}'),
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-0000-0000-000000000003', 'authenticated', 'authenticated', 'Util.Teste@Exemplo.pt', '{}'),
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-0000-0000-000000000004', 'authenticated', 'authenticated', 'outro.teste@exemplo.pt', '{"nome":"Outro Teste"}');

-- Arranque: promoção feita pelo SQL Editor (postgres) é permitida
update public.perfis set papel = 'administrador' where id = 'aaaaaaaa-0000-0000-0000-000000000001';
update public.perfis set papel = 'responsavel'   where id = 'aaaaaaaa-0000-0000-0000-000000000002';

-- Para simular um pedido da aplicação, cada bloco usa:
--   set local role authenticated + claims JWT com o id do utilizador.

-- 1. Perfil criado automaticamente, com papel utilizador, email em minúsculas e nome por defeito
do $$
declare p public.perfis;
begin
  select * into p from public.perfis where id = 'aaaaaaaa-0000-0000-0000-000000000003';
  if p is null then raise exception 'FALHOU 1: perfil não criado no registo'; end if;
  if p.papel <> 'utilizador' then raise exception 'FALHOU 1: papel por defeito incorreto (%)', p.papel; end if;
  if p.email <> 'util.teste@exemplo.pt' then raise exception 'FALHOU 1: email não normalizado (%)', p.email; end if;
  if p.nome <> 'Util.Teste' then raise exception 'FALHOU 1: nome por defeito incorreto (%)', p.nome; end if;
  raise notice 'OK 1: perfil criado automaticamente como utilizador';
end $$;

-- 2. Utilizador lê os perfis e altera o próprio nome
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000003","role":"authenticated"}', true);
do $$
declare n integer;
begin
  select count(*) into n from public.perfis where email like '%.teste@exemplo.pt';
  if n <> 4 then raise exception 'FALHOU 2: utilizador vê % perfis em vez de 4', n; end if;
  update public.perfis set nome = 'Utilizador Teste' where id = auth.uid();
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FALHOU 2: utilizador não conseguiu alterar o próprio nome'; end if;
  raise notice 'OK 2: utilizador lê perfis e altera o próprio nome';
end $$;

-- 3. Utilizador não altera o perfil de outra pessoa
do $$
declare n integer;
begin
  update public.perfis set nome = 'Alterado' where id = 'aaaaaaaa-0000-0000-0000-000000000004';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FALHOU 3: utilizador alterou o perfil de outra pessoa'; end if;
  raise notice 'OK 3: utilizador não altera perfis de outros';
end $$;

-- 4. Utilizador não se promove a administrador
do $$
begin
  begin
    update public.perfis set papel = 'administrador' where id = auth.uid();
    raise exception 'FALHOU 4: utilizador promoveu-se a administrador';
  exception when others then
    if sqlerrm like 'FALHOU%' then raise; end if;
  end;
  raise notice 'OK 4: utilizador não se promove';
end $$;

-- 5. Utilizador não altera o email nem desativa a conta
do $$
begin
  begin
    update public.perfis set email = 'novo@exemplo.pt' where id = auth.uid();
    raise exception 'FALHOU 5: utilizador alterou o email';
  exception when others then
    if sqlerrm like 'FALHOU%' then raise; end if;
  end;
  begin
    update public.perfis set ativo = false where id = auth.uid();
    raise exception 'FALHOU 5: utilizador alterou o estado da conta';
  exception when others then
    if sqlerrm like 'FALHOU%' then raise; end if;
  end;
  raise notice 'OK 5: utilizador não altera email nem estado';
end $$;

-- 6. Responsável não promove outros nem a si próprio
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}', true);
do $$
declare n integer;
begin
  update public.perfis set papel = 'responsavel' where id = 'aaaaaaaa-0000-0000-0000-000000000003';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FALHOU 6: responsável alterou o papel de outro utilizador'; end if;
  begin
    update public.perfis set papel = 'administrador' where id = auth.uid();
    raise exception 'FALHOU 6: responsável promoveu-se a administrador';
  exception when others then
    if sqlerrm like 'FALHOU%' then raise; end if;
  end;
  raise notice 'OK 6: responsável não altera papéis';
end $$;

-- 7. Administrador promove e desativa contas
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}', true);
do $$
declare p public.perfis;
begin
  update public.perfis set papel = 'responsavel' where id = 'aaaaaaaa-0000-0000-0000-000000000003';
  update public.perfis set ativo = false where id = 'aaaaaaaa-0000-0000-0000-000000000004';
  select * into p from public.perfis where id = 'aaaaaaaa-0000-0000-0000-000000000003';
  if p.papel <> 'responsavel' then raise exception 'FALHOU 7: administrador não promoveu'; end if;
  select * into p from public.perfis where id = 'aaaaaaaa-0000-0000-0000-000000000004';
  if p.ativo then raise exception 'FALHOU 7: administrador não desativou'; end if;
  raise notice 'OK 7: administrador altera papéis e estado';
end $$;

-- 8. Conta desativada só vê o próprio perfil e não tem papel
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000004","role":"authenticated"}', true);
do $$
declare n integer;
begin
  select count(*) into n from public.perfis;
  if n <> 1 then raise exception 'FALHOU 8: conta desativada vê % perfis', n; end if;
  if public.papel_atual() is not null then raise exception 'FALHOU 8: conta desativada mantém papel'; end if;
  update public.perfis set nome = 'Tentativa' where id = auth.uid();
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FALHOU 8: conta desativada alterou o perfil'; end if;
  raise notice 'OK 8: conta desativada fica sem acesso';
end $$;

-- 9. Não é possível remover o último administrador ativo
reset role;
select set_config('request.jwt.claims', '', true);
do $$
declare n integer;
begin
  select count(*) into n from public.perfis where papel = 'administrador' and ativo and id <> 'aaaaaaaa-0000-0000-0000-000000000001';
  if n = 0 then
    -- Só testável quando o admin de teste é o único (base de dados vazia)
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}', true);
    begin
      update public.perfis set papel = 'utilizador' where id = auth.uid();
      raise exception 'FALHOU 9: último administrador foi despromovido';
    exception when others then
      if sqlerrm like 'FALHOU%' then raise; end if;
    end;
    raise notice 'OK 9: último administrador protegido';
  else
    raise notice 'IGNORADO 9: já existem outros administradores na base de dados';
  end if;
end $$;

-- 10. Pedidos anónimos não leem perfis
reset role;
select set_config('request.jwt.claims', '', true);
set local role anon;
do $$
begin
  begin
    perform 1 from public.perfis limit 1;
    raise exception 'FALHOU 10: pedido anónimo leu perfis';
  exception when others then
    if sqlerrm like 'FALHOU%' then raise; end if;
  end;
  raise notice 'OK 10: pedidos anónimos sem acesso';
end $$;

do $$ begin raise notice 'TODOS OS TESTES PASSARAM'; end $$;

rollback;
