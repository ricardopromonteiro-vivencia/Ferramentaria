-- =====================================================================
-- Testes de manutenção, inspeções, licenças e alertas (Task 9)
-- Executar no SQL Editor depois das migrações 0001 a 0007.
-- Corre numa transação e faz ROLLBACK no fim: não deixa dados.
-- Sucesso: termina sem erro. Falha: erro a começar por "FALHOU n".
-- =====================================================================
begin;

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000000000', 'abababab-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'resp.t9@exemplo.pt', '{"nome":"Resp T9"}'),
  ('00000000-0000-0000-0000-000000000000', 'abababab-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'util.t9@exemplo.pt', '{"nome":"Util T9"}');
update public.perfis set papel = 'responsavel' where id = 'abababab-0000-0000-0000-000000000001';

insert into public.categorias (id, nome) values ('abababab-1111-0000-0000-000000000001', 'Teste T9');
insert into public.ferramentas (id, nome, categoria_id, codigo_interno, local_fisico) values
  ('abababab-2222-0000-0000-000000000001', 'Ferramenta T9 A', 'abababab-1111-0000-0000-000000000001', 'T9-0001', 'A1'),
  ('abababab-2222-0000-0000-000000000002', 'Ferramenta T9 B', 'abababab-1111-0000-0000-000000000001', 'T9-0002', 'A2'),
  ('abababab-2222-0000-0000-000000000003', 'Ferramenta T9 C', 'abababab-1111-0000-0000-000000000001', 'T9-0003', 'A3');

-- Documentos: um certificado de A, uma foto de A e um certificado de B
insert into public.anexos (id, ferramenta_id, tipo, nome, bucket, caminho, mime, tamanho_bytes) values
  ('abababab-3333-0000-0000-000000000001', 'abababab-2222-0000-0000-000000000001', 'certificado', 'cert-a.pdf', 'anexos', 'abababab-2222-0000-0000-000000000001/c.pdf', 'application/pdf', 1000),
  ('abababab-3333-0000-0000-000000000002', 'abababab-2222-0000-0000-000000000001', 'foto', 'foto-a.webp', 'fotos', 'abababab-2222-0000-0000-000000000001/f.webp', 'image/webp', 1000),
  ('abababab-3333-0000-0000-000000000003', 'abababab-2222-0000-0000-000000000002', 'certificado', 'cert-b.pdf', 'anexos', 'abababab-2222-0000-0000-000000000002/c.pdf', 'application/pdf', 1000);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"abababab-0000-0000-0000-000000000001","role":"authenticated"}', true);

-- 1. Registar inspeção com validade e atualizar o alerta (criado com os avisos por defeito)
do $$
declare v_id uuid; e public.eventos_manutencao; a public.alertas_config;
begin
  v_id := public.registar_evento_manutencao(
    'abababab-2222-0000-0000-000000000001', 'inspecao', date '2026-12-01', date '2027-12-01',
    '  Inspeções Norte  ', ' Sem anomalias ', 'abababab-3333-0000-0000-000000000001', true);
  select * into e from public.eventos_manutencao where id = v_id;
  if e.responsavel <> 'Inspeções Norte' or e.notas <> 'Sem anomalias' or e.anexo_id is null
     or e.registado_por <> 'abababab-0000-0000-0000-000000000001' then
    raise exception 'FALHOU 1: evento incorreto';
  end if;
  select * into a from public.alertas_config where ferramenta_id = e.ferramenta_id and tipo = 'inspecao';
  if a is null or a.data_vencimento <> date '2027-12-01' or a.dias_antecedencia <> array[30, 15, 7] or not a.ativo then
    raise exception 'FALHOU 1: alerta de inspeção incorreto (%)', a.dias_antecedencia;
  end if;
  raise notice 'OK 1: inspeção com alerta';
end $$;

-- 2. Licença e renovação atualizam os alertas certos; sem a opção, o alerta não muda
do $$
begin
  perform public.registar_evento_manutencao('abababab-2222-0000-0000-000000000001', 'licenca', date '2026-12-02', date '2028-01-10', null, null, null, true);
  perform public.registar_evento_manutencao('abababab-2222-0000-0000-000000000001', 'renovacao', date '2026-12-03', date '2027-06-30', null, null, null, true);
  if (select data_vencimento from public.alertas_config where ferramenta_id = 'abababab-2222-0000-0000-000000000001' and tipo = 'licenca') <> date '2028-01-10' then
    raise exception 'FALHOU 2: alerta de licença incorreto';
  end if;
  if (select data_vencimento from public.alertas_config where ferramenta_id = 'abababab-2222-0000-0000-000000000001' and tipo = 'manutencao') <> date '2027-06-30' then
    raise exception 'FALHOU 2: alerta de manutenção incorreto';
  end if;

  perform public.registar_evento_manutencao('abababab-2222-0000-0000-000000000001', 'inspecao', date '2027-12-01', date '2028-12-01', null, null, null, false);
  if (select data_vencimento from public.alertas_config where ferramenta_id = 'abababab-2222-0000-0000-000000000001' and tipo = 'inspecao') <> date '2027-12-01' then
    raise exception 'FALHOU 2: alerta mudou sem pedido';
  end if;
  -- Reparação sem validade não toca no alerta
  perform public.registar_evento_manutencao('abababab-2222-0000-0000-000000000001', 'reparacao', date '2026-12-04', null, null, null, null, true);
  if (select data_vencimento from public.alertas_config where ferramenta_id = 'abababab-2222-0000-0000-000000000001' and tipo = 'manutencao') <> date '2027-06-30' then
    raise exception 'FALHOU 2: reparação sem validade alterou o alerta';
  end if;
  raise notice 'OK 2: alertas por tipo de evento';
end $$;

-- 3. Validações do registo
do $$
begin
  begin perform public.registar_evento_manutencao('abababab-2222-0000-0000-000000000001', 'inspecao', date '2026-12-10', date '2026-12-01');
    raise exception 'FALHOU 3: validade anterior à data aceite';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  begin perform public.registar_evento_manutencao('abababab-2222-0000-0000-000000000001', 'inspecao', null);
    raise exception 'FALHOU 3: sem data aceite';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  begin perform public.registar_evento_manutencao('abababab-2222-0000-0000-000000000001', 'licenca', date '2026-12-10', null, null, null, 'abababab-3333-0000-0000-000000000003');
    raise exception 'FALHOU 3: documento de outra ferramenta aceite';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  begin perform public.registar_evento_manutencao('abababab-2222-0000-0000-000000000001', 'licenca', date '2026-12-10', null, null, null, 'abababab-3333-0000-0000-000000000002');
    raise exception 'FALHOU 3: fotografia aceite como documento';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  begin perform public.registar_evento_manutencao('00000000-0000-0000-0000-00000000dead', 'licenca', date '2026-12-10');
    raise exception 'FALHOU 3: ferramenta inexistente aceite';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  raise notice 'OK 3: validações do registo';
end $$;

-- 4. Alertas: um por tipo, dias de aviso válidos e normalizados
do $$
declare a public.alertas_config;
begin
  insert into public.alertas_config (ferramenta_id, tipo, data_vencimento, dias_antecedencia)
  values ('abababab-2222-0000-0000-000000000002', 'inspecao', date '2027-03-01', array[7, 30, 7, 15]) returning * into a;
  if a.dias_antecedencia <> array[30, 15, 7] then raise exception 'FALHOU 4: dias não normalizados (%)', a.dias_antecedencia; end if;

  begin insert into public.alertas_config (ferramenta_id, tipo, data_vencimento) values ('abababab-2222-0000-0000-000000000002', 'inspecao', date '2027-04-01');
    raise exception 'FALHOU 4: dois alertas do mesmo tipo';
  exception when unique_violation then null; end;

  begin insert into public.alertas_config (ferramenta_id, tipo, data_vencimento, dias_antecedencia) values ('abababab-2222-0000-0000-000000000002', 'licenca', date '2027-04-01', array[0]);
    raise exception 'FALHOU 4: aceitou 0 dias';
  exception when check_violation then null; end;
  begin insert into public.alertas_config (ferramenta_id, tipo, data_vencimento, dias_antecedencia) values ('abababab-2222-0000-0000-000000000002', 'licenca', date '2027-04-01', array[400]);
    raise exception 'FALHOU 4: aceitou mais de 365 dias';
  exception when check_violation then null; end;
  begin insert into public.alertas_config (ferramenta_id, tipo, data_vencimento, dias_antecedencia) values ('abababab-2222-0000-0000-000000000002', 'licenca', date '2027-04-01', '{}');
    raise exception 'FALHOU 4: aceitou lista vazia';
  exception when check_violation or not_null_violation then null; end;
  begin insert into public.alertas_config (ferramenta_id, tipo, data_vencimento, dias_antecedencia) values ('abababab-2222-0000-0000-000000000002', 'licenca', date '2027-04-01', array[1,2,3,4,5,6,7]);
    raise exception 'FALHOU 4: aceitou mais de 6 avisos';
  exception when check_violation then null; end;
  raise notice 'OK 4: alertas válidos';
end $$;

-- 5. Editar e desativar o alerta
do $$
begin
  update public.alertas_config set data_vencimento = date '2027-05-01', dias_antecedencia = array[10, 3], ativo = false
   where ferramenta_id = 'abababab-2222-0000-0000-000000000002' and tipo = 'inspecao';
  if (select dias_antecedencia from public.alertas_config where ferramenta_id = 'abababab-2222-0000-0000-000000000002' and tipo = 'inspecao') <> array[10, 3] then
    raise exception 'FALHOU 5: alerta não atualizado';
  end if;
  begin update public.alertas_config set ferramenta_id = 'abababab-2222-0000-0000-000000000003' where tipo = 'inspecao';
    raise exception 'FALHOU 5: mudou a ferramenta do alerta';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  raise notice 'OK 5: editar alerta';
end $$;

-- 6. Utilizador lê tudo mas não escreve
select set_config('request.jwt.claims', '{"sub":"abababab-0000-0000-0000-000000000002","role":"authenticated"}', true);
do $$
declare n integer;
begin
  select count(*) into n from public.eventos_manutencao where ferramenta_id = 'abababab-2222-0000-0000-000000000001';
  if n < 4 then raise exception 'FALHOU 6: utilizador não lê eventos (%)', n; end if;
  select count(*) into n from public.alertas_config where ferramenta_id = 'abababab-2222-0000-0000-000000000001';
  if n <> 3 then raise exception 'FALHOU 6: utilizador não lê alertas (%)', n; end if;

  begin perform public.registar_evento_manutencao('abababab-2222-0000-0000-000000000001', 'inspecao', date '2026-12-10');
    raise exception 'FALHOU 6: utilizador registou evento';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  begin insert into public.alertas_config (ferramenta_id, tipo, data_vencimento) values ('abababab-2222-0000-0000-000000000003', 'inspecao', date '2027-01-01');
    raise exception 'FALHOU 6: utilizador criou alerta';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  update public.alertas_config set ativo = false where ferramenta_id = 'abababab-2222-0000-0000-000000000001';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FALHOU 6: utilizador alterou alertas'; end if;
  delete from public.eventos_manutencao;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FALHOU 6: utilizador apagou eventos'; end if;
  raise notice 'OK 6: utilizador só lê';
end $$;

-- 7. Responsável corrige e apaga eventos; mas não muda o documento nem insere diretamente
select set_config('request.jwt.claims', '{"sub":"abababab-0000-0000-0000-000000000001","role":"authenticated"}', true);
do $$
declare v_id uuid; n integer;
begin
  select id into v_id from public.eventos_manutencao where ferramenta_id = 'abababab-2222-0000-0000-000000000001' and tipo = 'reparacao';
  update public.eventos_manutencao set notas = 'Substituída a escova do motor', responsavel = 'Oficina Sul' where id = v_id;
  if (select notas from public.eventos_manutencao where id = v_id) <> 'Substituída a escova do motor' then
    raise exception 'FALHOU 7: evento não corrigido';
  end if;
  begin update public.eventos_manutencao set anexo_id = 'abababab-3333-0000-0000-000000000003' where id = v_id;
    raise exception 'FALHOU 7: mudou o documento';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  begin insert into public.eventos_manutencao (ferramenta_id, tipo, data) values ('abababab-2222-0000-0000-000000000001', 'inspecao', date '2026-12-10');
    raise exception 'FALHOU 7: inseriu evento diretamente';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  delete from public.eventos_manutencao where id = v_id;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FALHOU 7: evento não apagado'; end if;
  raise notice 'OK 7: corrigir e apagar eventos';
end $$;

-- 8. Tudo fica na auditoria
do $$
declare n integer;
begin
  select count(*) into n from public.auditoria where tabela = 'eventos_manutencao' and autor_nome = 'Resp T9';
  if n < 5 then raise exception 'FALHOU 8: eventos não auditados (%)', n; end if;
  select count(*) into n from public.auditoria where tabela = 'alertas_config' and autor_nome = 'Resp T9';
  if n < 3 then raise exception 'FALHOU 8: alertas não auditados (%)', n; end if;
  raise notice 'OK 8: auditoria';
end $$;

-- 9. Remover: com registos de manutenção arquiva; só com alertas apaga (e leva os alertas)
do $$
begin
  if public.remover_ferramenta('abababab-2222-0000-0000-000000000001') <> 'arquivada' then
    raise exception 'FALHOU 9: ferramenta com manutenção foi apagada';
  end if;
  if public.remover_ferramenta('abababab-2222-0000-0000-000000000002') <> 'arquivada' then
    -- B tem um certificado (anexo): arquiva
    raise exception 'FALHOU 9: ferramenta com anexo foi apagada';
  end if;
  insert into public.alertas_config (ferramenta_id, tipo, data_vencimento) values ('abababab-2222-0000-0000-000000000003', 'licenca', date '2027-01-01');
  if public.remover_ferramenta('abababab-2222-0000-0000-000000000003') <> 'removida' then
    raise exception 'FALHOU 9: ferramenta só com alerta não foi removida';
  end if;
  if exists (select 1 from public.alertas_config where ferramenta_id = 'abababab-2222-0000-0000-000000000003') then
    raise exception 'FALHOU 9: alerta ficou órfão';
  end if;
  raise notice 'OK 9: remover respeita a manutenção';
end $$;

do $$ begin raise notice 'TODOS OS TESTES PASSARAM'; end $$;

rollback;
