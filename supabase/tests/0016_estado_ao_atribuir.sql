-- =====================================================================
-- Testes do estado do equipamento ao atribuir e ao transferir
-- Executar no SQL Editor depois das migrações 0001 a 0016.
-- Corre numa transação e faz ROLLBACK no fim: não deixa dados.
-- Sucesso: termina sem erro. Falha: erro a começar por "FALHOU n".
-- =====================================================================
begin;

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000000000', 'f6f60000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'resp.t16@exemplo.pt', '{"nome":"Resp T16"}'),
  ('00000000-0000-0000-0000-000000000000', 'f6f60000-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'ana.t16@exemplo.pt', '{"nome":"Ana T16"}'),
  ('00000000-0000-0000-0000-000000000000', 'f6f60000-0000-0000-0000-000000000003', 'authenticated', 'authenticated', 'rui.t16@exemplo.pt', '{"nome":"Rui T16"}');
update public.perfis set papel = 'responsavel' where id = 'f6f60000-0000-0000-0000-000000000001';

insert into public.categorias (id, nome) values ('f6f60000-1111-0000-0000-000000000001', 'Teste T16');
insert into public.ferramentas (id, nome, categoria_id, codigo_interno, local_fisico) values
  ('f6f60000-2222-0000-0000-000000000001', 'Ferramenta T16 A', 'f6f60000-1111-0000-0000-000000000001', 'T16-0001', 'A1'),
  ('f6f60000-2222-0000-0000-000000000002', 'Ferramenta T16 B', 'f6f60000-1111-0000-0000-000000000001', 'T16-0002', 'A2');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"f6f60000-0000-0000-0000-000000000001","role":"authenticated"}', true);

-- 1. Atribuir com um estado diferente atualiza a ferramenta e regista no histórico
select public.atribuir_ferramenta('f6f60000-2222-0000-0000-000000000001', 'f6f60000-0000-0000-0000-000000000002', null, true, null, null, 'razoavel');
do $$
declare n integer;
begin
  if (select estado_conservacao from public.ferramentas where id = 'f6f60000-2222-0000-0000-000000000001') <> 'razoavel' then
    raise exception 'FALHOU 1: o estado de conservação não foi atualizado';
  end if;
  select count(*) into n from public.historico_estado
   where ferramenta_id = 'f6f60000-2222-0000-0000-000000000001' and tipo = 'conservacao'
     and estado_anterior = 'bom' and estado_novo = 'razoavel'
     and autor_id = 'f6f60000-0000-0000-0000-000000000001';
  if n <> 1 then raise exception 'FALHOU 1: % entradas no histórico em vez de 1', n; end if;
  raise notice 'OK 1: estado registado ao atribuir';
end $$;

-- 2. Transferir (atribuir a quem já tem outra pessoa) com um estado diferente
select public.atribuir_ferramenta('f6f60000-2222-0000-0000-000000000001', 'f6f60000-0000-0000-0000-000000000003', null, true, null,
                                  'f6f60000-0000-0000-0000-000000000002', 'mau');
do $$
begin
  if (select estado_conservacao from public.ferramentas where id = 'f6f60000-2222-0000-0000-000000000001') <> 'mau' then
    raise exception 'FALHOU 2: o estado não foi atualizado na transferência';
  end if;
  if (select utilizador_em_posse from public.ferramentas where id = 'f6f60000-2222-0000-0000-000000000001') <> 'f6f60000-0000-0000-0000-000000000003' then
    raise exception 'FALHOU 2: a posse não passou para o novo utilizador';
  end if;
  raise notice 'OK 2: estado registado ao transferir';
end $$;

-- 3. Mesmo estado: não cria entrada no histórico
select public.atribuir_ferramenta('f6f60000-2222-0000-0000-000000000002', 'f6f60000-0000-0000-0000-000000000002', null, true, null, null, 'bom');
do $$
declare n integer;
begin
  select count(*) into n from public.historico_estado
   where ferramenta_id = 'f6f60000-2222-0000-0000-000000000002' and tipo = 'conservacao' and estado_anterior is not null;
  if n <> 0 then raise exception 'FALHOU 3: % entradas no histórico com o mesmo estado', n; end if;
  raise notice 'OK 3: mesmo estado não gera histórico';
end $$;

-- 4. Quem não é gestor continua sem poder atribuir
select set_config('request.jwt.claims', '{"sub":"f6f60000-0000-0000-0000-000000000002","role":"authenticated"}', true);
do $$
begin
  begin
    perform public.atribuir_ferramenta('f6f60000-2222-0000-0000-000000000002', 'f6f60000-0000-0000-0000-000000000003', null, true, null, 'f6f60000-0000-0000-0000-000000000002', 'mau');
    raise exception 'FALHOU 4: um utilizador atribuiu uma ferramenta';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  if (select estado_conservacao from public.ferramentas where id = 'f6f60000-2222-0000-0000-000000000002') <> 'bom' then
    raise exception 'FALHOU 4: o estado mudou apesar de a atribuição ter sido recusada';
  end if;
  raise notice 'OK 4: só a gestão atribui';
end $$;

-- 5. A função interna não é chamável pelos utilizadores
do $$
begin
  begin
    perform public.aplicar_estado_conservacao_na_posse('f6f60000-2222-0000-0000-000000000002', 'mau', 'x');
    raise exception 'FALHOU 5: a função interna é chamável por utilizadores';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  raise notice 'OK 5: função interna protegida';
end $$;

reset role;
rollback;
