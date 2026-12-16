-- =====================================================================
-- Testes de fotos e anexos (Task 5)
-- Executar no SQL Editor depois das migrações 0001, 0002 e 0003.
-- Corre numa transação e faz ROLLBACK no fim: não deixa dados.
-- Sucesso: termina sem erro. Falha: erro a começar por "FALHOU n".
-- Nota: as políticas do Storage são verificadas manualmente na aplicação
-- (ver docs/configuracao-supabase.md).
-- =====================================================================
begin;

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000000000', 'cccccccc-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'resp.t5@exemplo.pt', '{"nome":"Resp T5"}'),
  ('00000000-0000-0000-0000-000000000000', 'cccccccc-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'util.t5@exemplo.pt', '{"nome":"Util T5"}');
update public.perfis set papel = 'responsavel' where id = 'cccccccc-0000-0000-0000-000000000001';

insert into public.categorias (id, nome) values ('cccccccc-1111-0000-0000-000000000001', 'Teste T5');
insert into public.ferramentas (id, nome, categoria_id, codigo_interno, local_fisico)
values ('cccccccc-2222-0000-0000-000000000001', 'Ferramenta T5', 'cccccccc-1111-0000-0000-000000000001', 'T5-0001', 'A1');

-- 1. A primeira foto passa a principal; a segunda não a substitui
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-000000000001","role":"authenticated"}', true);
do $$
declare v_foto text;
begin
  insert into public.anexos (ferramenta_id, tipo, nome, bucket, caminho, caminho_miniatura, mime, tamanho_bytes, largura, altura)
  values ('cccccccc-2222-0000-0000-000000000001', 'foto', 'frente.jpg', 'fotos',
          'cccccccc-2222-0000-0000-000000000001/a.webp', 'cccccccc-2222-0000-0000-000000000001/a_mini.webp', 'image/webp', 120000, 1280, 960);
  select foto_path into v_foto from public.ferramentas where id = 'cccccccc-2222-0000-0000-000000000001';
  if v_foto is distinct from 'cccccccc-2222-0000-0000-000000000001/a.webp' then
    raise exception 'FALHOU 1: primeira foto não ficou principal (%)', v_foto;
  end if;

  insert into public.anexos (ferramenta_id, tipo, nome, bucket, caminho, mime, tamanho_bytes)
  values ('cccccccc-2222-0000-0000-000000000001', 'foto', 'lado.jpg', 'fotos',
          'cccccccc-2222-0000-0000-000000000001/b.webp', 'image/webp', 90000);
  select foto_path into v_foto from public.ferramentas where id = 'cccccccc-2222-0000-0000-000000000001';
  if v_foto <> 'cccccccc-2222-0000-0000-000000000001/a.webp' then
    raise exception 'FALHOU 1: segunda foto substituiu a principal';
  end if;
  raise notice 'OK 1: primeira foto principal';
end $$;

-- 2. Definir outra foto como principal
do $$
begin
  perform public.definir_foto_principal((select id from public.anexos where caminho = 'cccccccc-2222-0000-0000-000000000001/b.webp'));
  if (select foto_path from public.ferramentas where id = 'cccccccc-2222-0000-0000-000000000001')
     <> 'cccccccc-2222-0000-0000-000000000001/b.webp' then
    raise exception 'FALHOU 2: foto principal não alterada';
  end if;
  raise notice 'OK 2: definir foto principal';
end $$;

-- 3. A foto principal não se altera diretamente
do $$
begin
  begin
    update public.ferramentas set foto_path = 'outro/caminho.webp' where id = 'cccccccc-2222-0000-0000-000000000001';
    raise exception 'FALHOU 3: foto_path alterada diretamente';
  exception when others then
    if sqlerrm like 'FALHOU%' then raise; end if;
  end;
  raise notice 'OK 3: foto_path protegida';
end $$;

-- 4. Ficheiros fora da pasta da ferramenta e fotos no bucket errado são recusados
do $$
begin
  begin
    insert into public.anexos (ferramenta_id, tipo, nome, bucket, caminho, mime, tamanho_bytes)
    values ('cccccccc-2222-0000-0000-000000000001', 'manual', 'manual.pdf', 'anexos', 'outra-pasta/manual.pdf', 'application/pdf', 1000);
    raise exception 'FALHOU 4: caminho fora da pasta aceite';
  exception when check_violation then null;
  end;
  begin
    insert into public.anexos (ferramenta_id, tipo, nome, bucket, caminho, mime, tamanho_bytes)
    values ('cccccccc-2222-0000-0000-000000000001', 'foto', 'x.webp', 'anexos', 'cccccccc-2222-0000-0000-000000000001/x.webp', 'image/webp', 1000);
    raise exception 'FALHOU 4: foto no bucket de anexos aceite';
  exception when check_violation then null;
  end;
  insert into public.anexos (ferramenta_id, tipo, nome, bucket, caminho, mime, tamanho_bytes)
  values ('cccccccc-2222-0000-0000-000000000001', 'certificado', 'certificado.pdf', 'anexos',
          'cccccccc-2222-0000-0000-000000000001/cert.pdf', 'application/pdf', 250000);
  raise notice 'OK 4: regras de caminho e bucket';
end $$;

-- 5. Utilizador lê anexos mas não cria, não apaga e não define a foto principal
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-000000000002","role":"authenticated"}', true);
do $$
declare n integer;
begin
  select count(*) into n from public.anexos where ferramenta_id = 'cccccccc-2222-0000-0000-000000000001';
  if n <> 3 then raise exception 'FALHOU 5: utilizador vê % anexos em vez de 3', n; end if;

  begin
    insert into public.anexos (ferramenta_id, tipo, nome, bucket, caminho, mime, tamanho_bytes)
    values ('cccccccc-2222-0000-0000-000000000001', 'outro', 'x.txt', 'anexos', 'cccccccc-2222-0000-0000-000000000001/x.txt', 'text/plain', 10);
    raise exception 'FALHOU 5: utilizador criou anexo';
  exception when others then
    if sqlerrm like 'FALHOU%' then raise; end if;
  end;

  delete from public.anexos where ferramenta_id = 'cccccccc-2222-0000-0000-000000000001';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FALHOU 5: utilizador apagou anexos'; end if;

  begin
    perform public.definir_foto_principal((select id from public.anexos where caminho = 'cccccccc-2222-0000-0000-000000000001/a.webp'));
    raise exception 'FALHOU 5: utilizador definiu a foto principal';
  exception when others then
    if sqlerrm like 'FALHOU%' then raise; end if;
  end;
  raise notice 'OK 5: utilizador só lê anexos';
end $$;

-- 6. Remover a foto principal promove a restante; remover a última limpa a principal
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-000000000001","role":"authenticated"}', true);
do $$
declare v_foto text;
begin
  delete from public.anexos where caminho = 'cccccccc-2222-0000-0000-000000000001/b.webp';
  select foto_path into v_foto from public.ferramentas where id = 'cccccccc-2222-0000-0000-000000000001';
  if v_foto is distinct from 'cccccccc-2222-0000-0000-000000000001/a.webp' then
    raise exception 'FALHOU 6: foto restante não promovida (%)', v_foto;
  end if;
  delete from public.anexos where caminho = 'cccccccc-2222-0000-0000-000000000001/a.webp';
  select foto_path into v_foto from public.ferramentas where id = 'cccccccc-2222-0000-0000-000000000001';
  if v_foto is not null then raise exception 'FALHOU 6: foto principal não limpa'; end if;
  raise notice 'OK 6: foto principal atualizada ao remover';
end $$;

-- 7. Ferramenta com anexos é arquivada em vez de apagada
do $$
declare v_res text;
begin
  v_res := public.remover_ferramenta('cccccccc-2222-0000-0000-000000000001');
  if v_res <> 'arquivada' then raise exception 'FALHOU 7: resultado % em vez de arquivada', v_res; end if;
  if not (select arquivada from public.ferramentas where id = 'cccccccc-2222-0000-0000-000000000001') then
    raise exception 'FALHOU 7: ferramenta não arquivada';
  end if;
  raise notice 'OK 7: ferramenta com anexos arquivada';
end $$;

do $$ begin raise notice 'TODOS OS TESTES PASSARAM'; end $$;

rollback;
