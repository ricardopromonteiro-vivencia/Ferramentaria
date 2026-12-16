-- =====================================================================
-- Testes da consulta da auditoria (Task 11)
-- Executar no SQL Editor depois das migrações 0001 a 0009.
-- Corre numa transação e faz ROLLBACK no fim: não deixa dados.
-- Sucesso: termina sem erro. Falha: erro a começar por "FALHOU n".
-- =====================================================================
begin;

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000000000', 'cdcdcdcd-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'admin.t11@exemplo.pt', '{"nome":"Admin T11"}'),
  ('00000000-0000-0000-0000-000000000000', 'cdcdcdcd-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'resp.t11@exemplo.pt', '{"nome":"Resp T11"}'),
  ('00000000-0000-0000-0000-000000000000', 'cdcdcdcd-0000-0000-0000-000000000003', 'authenticated', 'authenticated', 'util.t11@exemplo.pt', '{"nome":"Util T11"}');
update public.perfis set papel = 'administrador' where id = 'cdcdcdcd-0000-0000-0000-000000000001';
update public.perfis set papel = 'responsavel' where id = 'cdcdcdcd-0000-0000-0000-000000000002';

set local role authenticated;

-- Atividade auditada: o responsável cria categoria e duas ferramentas e edita uma; o utilizador levanta uma;
-- o administrador promove o utilizador.
select set_config('request.jwt.claims', '{"sub":"cdcdcdcd-0000-0000-0000-000000000002","role":"authenticated"}', true);
do $$
declare cat uuid; fa uuid; fb uuid;
begin
  insert into public.categorias (nome) values ('Teste T11') returning id into cat;
  insert into public.ferramentas (nome, categoria_id, codigo_interno, local_fisico) values ('Ferramenta T11 A', cat, 'T11-0001', 'A1') returning id into fa;
  insert into public.ferramentas (nome, categoria_id, codigo_interno, local_fisico) values ('Ferramenta T11 B', cat, 'T11-0002', 'A2') returning id into fb;
  update public.ferramentas set local_fisico = 'Armário B7' where id = fa;
  perform set_config('app.t11_fa', fa::text, true);
  perform set_config('app.t11_fb', fb::text, true);
end $$;

select set_config('request.jwt.claims', '{"sub":"cdcdcdcd-0000-0000-0000-000000000003","role":"authenticated"}', true);
select public.levantar_ferramenta(current_setting('app.t11_fa')::uuid, null, true);

select set_config('request.jwt.claims', '{"sub":"cdcdcdcd-0000-0000-0000-000000000001","role":"authenticated"}', true);
update public.perfis set papel = 'responsavel' where id = 'cdcdcdcd-0000-0000-0000-000000000003';

-- 1. O responsável consulta tudo, do mais recente para o mais antigo, com o total
select set_config('request.jwt.claims', '{"sub":"cdcdcdcd-0000-0000-0000-000000000002","role":"authenticated"}', true);
do $$
declare n integer; t bigint; ids bigint[]; ordenados bigint[];
begin
  select count(*), max(total) into n, t from public.listar_auditoria();
  if n < 8 or t < 8 then raise exception 'FALHOU 1: % linhas, total % (esperava pelo menos 8)', n, t; end if;
  if n <> t then raise exception 'FALHOU 1: total (%) diferente das linhas devolvidas (%)', t, n; end if;

  -- Dentro da mesma transação a hora é igual, por isso a ordem é a do identificador, do mais recente para o mais antigo
  select array_agg(id) into ids from public.listar_auditoria(null, null, null, null, null, null, 100, 0);
  select array_agg(x order by x desc) into ordenados from unnest(ids) as x;
  if ids <> ordenados then raise exception 'FALHOU 1: resultado não está do mais recente para o mais antigo'; end if;
  raise notice 'OK 1: consulta geral';
end $$;

-- 2. Filtros por entidade, ação e autor
do $$
declare n integer;
begin
  select count(*) into n from public.listar_auditoria(null, null, 'categorias');
  if n <> 1 then raise exception 'FALHOU 2: % categorias em vez de 1', n; end if;

  select count(*) into n from public.listar_auditoria(null, null, 'ferramentas', 'inserir');
  if n <> 2 then raise exception 'FALHOU 2: % criações de ferramentas em vez de 2', n; end if;

  select count(*) into n from public.listar_auditoria(null, null, 'ferramentas', 'alterar', 'cdcdcdcd-0000-0000-0000-000000000002');
  if n < 1 then raise exception 'FALHOU 2: edição de ferramenta pelo responsável não encontrada'; end if;

  select count(*) into n from public.listar_auditoria(null, null, null, null, 'cdcdcdcd-0000-0000-0000-000000000001');
  if n < 1 then raise exception 'FALHOU 2: ações do administrador não encontradas'; end if;
  if exists (select 1 from public.listar_auditoria(null, null, null, null, 'cdcdcdcd-0000-0000-0000-000000000001') where autor_id <> 'cdcdcdcd-0000-0000-0000-000000000001') then
    raise exception 'FALHOU 2: filtro por autor devolveu ações de outros';
  end if;
  raise notice 'OK 2: filtros por entidade, ação e autor';
end $$;

-- 3. Filtro por ferramenta: ela própria e o que lhe pertence (utilizações)
do $$
declare fa uuid := current_setting('app.t11_fa')::uuid; fb uuid := current_setting('app.t11_fb')::uuid; n integer;
begin
  select count(*) into n from public.listar_auditoria(null, null, null, null, null, fa);
  if n < 4 then raise exception 'FALHOU 3: auditoria da ferramenta A tem % linhas (esperava criação, edição, estado e utilização)', n; end if;
  if not exists (select 1 from public.listar_auditoria(null, null, 'utilizacoes', null, null, fa)) then
    raise exception 'FALHOU 3: utilização da ferramenta A não aparece';
  end if;
  if exists (select 1 from public.listar_auditoria(null, null, null, null, null, fa) where tabela = 'categorias') then
    raise exception 'FALHOU 3: apareceu um registo que não é da ferramenta';
  end if;
  select count(*) into n from public.listar_auditoria(null, null, null, null, null, fb);
  if n <> 1 then raise exception 'FALHOU 3: auditoria da ferramenta B tem % linhas em vez de 1', n; end if;
  raise notice 'OK 3: filtro por ferramenta';
end $$;

-- 4. Alterações de papéis ficam registadas, com antes e depois
do $$
declare e record;
begin
  select * into e from public.listar_auditoria(null, null, 'perfis', 'alterar', 'cdcdcdcd-0000-0000-0000-000000000001') limit 1;
  if e is null then raise exception 'FALHOU 4: alteração de papel não encontrada'; end if;
  if e.antes ->> 'papel' <> 'utilizador' or e.depois ->> 'papel' <> 'responsavel' or not ('papel' = any(e.campos_alterados)) then
    raise exception 'FALHOU 4: antes e depois do papel incorretos';
  end if;
  if e.autor_nome <> 'Admin T11' then raise exception 'FALHOU 4: autor incorreto (%)', e.autor_nome; end if;
  raise notice 'OK 4: alteração de papel auditada';
end $$;

-- 5. Filtro por datas
do $$
declare n integer;
begin
  select count(*) into n from public.listar_auditoria(now() + interval '1 hour');
  if n <> 0 then raise exception 'FALHOU 5: % linhas no futuro', n; end if;
  select count(*) into n from public.listar_auditoria(null, now() - interval '1 day');
  if n <> 0 then raise exception 'FALHOU 5: % linhas de ontem', n; end if;
  select count(*) into n from public.listar_auditoria(now() - interval '1 hour', now() + interval '1 hour');
  if n < 8 then raise exception 'FALHOU 5: período atual devolveu % linhas', n; end if;
  raise notice 'OK 5: filtro por datas';
end $$;

-- 6. Paginação: limite, desvio, total e limites máximo e mínimo
do $$
declare n integer; t bigint; id1 bigint; id2 bigint;
begin
  select count(*), max(total) into n, t from public.listar_auditoria(null, null, null, null, null, null, 3, 0);
  if n <> 3 or t < 8 then raise exception 'FALHOU 6: página de % linhas com total % ', n, t; end if;

  select min(id) into id1 from public.listar_auditoria(null, null, null, null, null, null, 3, 0);
  select max(id) into id2 from public.listar_auditoria(null, null, null, null, null, null, 3, 3);
  if id2 >= id1 then raise exception 'FALHOU 6: a segunda página repete ou precede a primeira'; end if;

  select count(*) into n from public.listar_auditoria(null, null, null, null, null, null, 100000, 0);
  if n > 100 then raise exception 'FALHOU 6: limite máximo ultrapassado (%)', n; end if;
  select count(*) into n from public.listar_auditoria(null, null, null, null, null, null, 0, 0);
  if n <> 1 then raise exception 'FALHOU 6: limite mínimo incorreto (%)', n; end if;
  raise notice 'OK 6: paginação';
end $$;

-- 7. O utilizador (sem papel de gestão) não obtém nada, e ninguém altera nem apaga a auditoria
select set_config('request.jwt.claims', '{"sub":"cdcdcdcd-0000-0000-0000-000000000003","role":"authenticated"}', true);
reset role;
update public.perfis set papel = 'utilizador' where id = 'cdcdcdcd-0000-0000-0000-000000000003';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cdcdcdcd-0000-0000-0000-000000000003","role":"authenticated"}', true);
do $$
declare n integer;
begin
  select count(*) into n from public.listar_auditoria();
  if n <> 0 then raise exception 'FALHOU 7: utilizador consultou % linhas da auditoria', n; end if;
  begin update public.auditoria set acao = 'remover';
    raise exception 'FALHOU 7: utilizador alterou a auditoria';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  begin delete from public.auditoria;
    raise exception 'FALHOU 7: utilizador apagou a auditoria';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  raise notice 'OK 7: utilizador sem acesso, auditoria imutável';
end $$;

-- 8. Nem o responsável nem o administrador alteram a auditoria
select set_config('request.jwt.claims', '{"sub":"cdcdcdcd-0000-0000-0000-000000000001","role":"authenticated"}', true);
do $$
begin
  begin update public.auditoria set acao = 'remover';
    raise exception 'FALHOU 8: administrador alterou a auditoria';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  begin delete from public.auditoria;
    raise exception 'FALHOU 8: administrador apagou a auditoria';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  raise notice 'OK 8: auditoria imutável para a gestão';
end $$;

do $$ begin raise notice 'TODOS OS TESTES PASSARAM'; end $$;

rollback;
