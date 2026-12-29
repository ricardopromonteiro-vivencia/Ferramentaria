-- =====================================================================
-- Testes do estado do equipamento ao levantar
-- Executar no SQL Editor depois das migrações 0001 a 0015.
-- Corre numa transação e faz ROLLBACK no fim: não deixa dados.
-- Sucesso: termina sem erro. Falha: erro a começar por "FALHOU n".
-- =====================================================================
begin;

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000000000', 'f5f50000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'util.t15@exemplo.pt', '{"nome":"Util T15"}');

insert into public.categorias (id, nome) values ('f5f50000-1111-0000-0000-000000000001', 'Teste T15');
insert into public.ferramentas (id, nome, categoria_id, codigo_interno, local_fisico) values
  ('f5f50000-2222-0000-0000-000000000001', 'Ferramenta T15 A', 'f5f50000-1111-0000-0000-000000000001', 'T15-0001', 'A1'),
  ('f5f50000-2222-0000-0000-000000000002', 'Ferramenta T15 B', 'f5f50000-1111-0000-0000-000000000001', 'T15-0002', 'A2');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"f5f50000-0000-0000-0000-000000000001","role":"authenticated"}', true);

-- 1. Levantar com um estado diferente atualiza a ferramenta e regista no histórico
select public.levantar_ferramenta('f5f50000-2222-0000-0000-000000000001', null, true, null, null, 'mau');
do $$
declare n integer;
begin
  if (select estado_conservacao from public.ferramentas where id = 'f5f50000-2222-0000-0000-000000000001') <> 'mau' then
    raise exception 'FALHOU 1: o estado de conservação não foi atualizado';
  end if;
  select count(*) into n from public.historico_estado
   where ferramenta_id = 'f5f50000-2222-0000-0000-000000000001' and tipo = 'conservacao'
     and estado_anterior = 'bom' and estado_novo = 'mau'
     and autor_id = 'f5f50000-0000-0000-0000-000000000001';
  if n <> 1 then raise exception 'FALHOU 1: % entradas no histórico em vez de 1', n; end if;
  if not exists (select 1 from public.utilizacoes
                 where ferramenta_id = 'f5f50000-2222-0000-0000-000000000001' and devolvido_em is null) then
    raise exception 'FALHOU 1: a utilização não foi aberta';
  end if;
  raise notice 'OK 1: estado diferente registado ao levantar';
end $$;

-- 2. Levantar com o mesmo estado não cria entrada no histórico
select public.levantar_ferramenta('f5f50000-2222-0000-0000-000000000002', null, true, null, null, 'bom');
do $$
declare n integer;
begin
  select count(*) into n from public.historico_estado
   where ferramenta_id = 'f5f50000-2222-0000-0000-000000000002' and tipo = 'conservacao' and estado_anterior is not null;
  if n <> 0 then raise exception 'FALHOU 2: % entradas no histórico com o mesmo estado', n; end if;
  raise notice 'OK 2: mesmo estado não gera histórico';
end $$;

-- 3. Um levantamento recusado não deixa o estado alterado
select public.devolver_ferramenta('f5f50000-2222-0000-0000-000000000002');
do $$
begin
  begin
    perform public.levantar_ferramenta('f5f50000-2222-0000-0000-000000000002', now() - interval '1 hour', false, null, null, 'mau');
    raise exception 'FALHOU 3: aceitou uma data no passado';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  if (select estado_conservacao from public.ferramentas where id = 'f5f50000-2222-0000-0000-000000000002') <> 'bom' then
    raise exception 'FALHOU 3: o estado mudou apesar de o levantamento ter falhado';
  end if;
  raise notice 'OK 3: levantamento recusado não altera o estado';
end $$;

reset role;
rollback;
