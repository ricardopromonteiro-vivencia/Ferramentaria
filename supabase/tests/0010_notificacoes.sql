-- =====================================================================
-- Testes das notificações (Task 12)
-- Executar no SQL Editor depois das migrações 0001 a 0010.
-- Corre numa transação e faz ROLLBACK no fim: não deixa dados.
-- Sucesso: termina sem erro. Falha: erro a começar por "FALHOU n".
--
-- Os testes contam só os avisos das ferramentas e utilizadores de teste, por isso funcionam
-- também num projeto com dados reais (os outros responsáveis recebem avisos, mas não contam).
-- =====================================================================
begin;

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000000000', 'eded0000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'resp.t12@exemplo.pt', '{"nome":"Resp T12"}'),
  ('00000000-0000-0000-0000-000000000000', 'eded0000-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'ana.t12@exemplo.pt', '{"nome":"Ana T12"}'),
  ('00000000-0000-0000-0000-000000000000', 'eded0000-0000-0000-0000-000000000003', 'authenticated', 'authenticated', 'rui.t12@exemplo.pt', '{"nome":"Rui T12"}'),
  ('00000000-0000-0000-0000-000000000000', 'eded0000-0000-0000-0000-000000000004', 'authenticated', 'authenticated', 'inativo.t12@exemplo.pt', '{"nome":"Inativo T12"}');
update public.perfis set papel = 'responsavel' where id = 'eded0000-0000-0000-0000-000000000001';
update public.perfis set papel = 'administrador', ativo = false where id = 'eded0000-0000-0000-0000-000000000004';

insert into public.categorias (id, nome) values ('eded0000-1111-0000-0000-000000000001', 'Teste T12');
insert into public.ferramentas (id, nome, categoria_id, codigo_interno, local_fisico) values
  ('eded0000-2222-0000-0000-000000000001', 'Ferramenta T12 A', 'eded0000-1111-0000-0000-000000000001', 'T12-0001', 'A1'),
  ('eded0000-2222-0000-0000-000000000002', 'Ferramenta T12 B', 'eded0000-1111-0000-0000-000000000001', 'T12-0002', 'A2'),
  ('eded0000-2222-0000-0000-000000000003', 'Ferramenta T12 C', 'eded0000-1111-0000-0000-000000000001', 'T12-0003', 'A3'),
  ('eded0000-2222-0000-0000-000000000004', 'Ferramenta T12 D', 'eded0000-1111-0000-0000-000000000001', 'T12-0004', 'A4');

-- Hoje, como a função o calcula (hora de Lisboa)
create temp table t12_hoje on commit drop as select (now() at time zone 'Europe/Lisbon')::date as dia;

-- ---------------------------------------------------------------------
-- Vencimentos
-- A: daqui a 20 dias (avisos 30, 15, 7: aplica-se o dos 30); B: hoje; C: venceu há 3 dias; D: daqui a 100 dias
-- ---------------------------------------------------------------------
insert into public.alertas_config (ferramenta_id, tipo, data_vencimento, dias_antecedencia)
select 'eded0000-2222-0000-0000-000000000001', 'inspecao', dia + 20, '{30,15,7}' from t12_hoje;
insert into public.alertas_config (ferramenta_id, tipo, data_vencimento)
select 'eded0000-2222-0000-0000-000000000002', 'licenca', dia from t12_hoje;
insert into public.alertas_config (ferramenta_id, tipo, data_vencimento)
select 'eded0000-2222-0000-0000-000000000003', 'manutencao', dia - 3 from t12_hoje;
insert into public.alertas_config (ferramenta_id, tipo, data_vencimento)
select 'eded0000-2222-0000-0000-000000000004', 'inspecao', dia + 100 from t12_hoje;

-- 1. Cria os avisos certos, só para administradores e responsáveis ativos
do $$
declare r record; n integer;
begin
  perform public.gerar_notificacoes(true);

  select count(*) into n from public.notificacoes
   where tipo = 'vencimento' and destinatario_id = 'eded0000-0000-0000-0000-000000000001' and ferramenta_id::text like 'eded0000-2222-%';
  if n <> 3 then raise exception 'FALHOU 1: o responsável recebeu % avisos em vez de 3 (A, B e C; D ainda não)', n; end if;

  -- Utilizadores e contas desativadas não recebem avisos de vencimento
  if exists (
    select 1 from public.notificacoes
    where tipo = 'vencimento' and ferramenta_id::text like 'eded0000-2222-%'
      and destinatario_id in ('eded0000-0000-0000-0000-000000000002', 'eded0000-0000-0000-0000-000000000003', 'eded0000-0000-0000-0000-000000000004')
  ) then raise exception 'FALHOU 1: aviso de vencimento para quem não é gestor ativo'; end if;

  select * into r from public.notificacoes
   where ferramenta_id = 'eded0000-2222-0000-0000-000000000001' and tipo = 'vencimento' and destinatario_id = 'eded0000-0000-0000-0000-000000000001';
  if r.titulo <> 'Inspeção a vencer: Ferramenta T12 A' or r.corpo not like 'Vence em 20 dias (%' then
    raise exception 'FALHOU 1: aviso da ferramenta A incorreto (% / %)', r.titulo, r.corpo;
  end if;
  if r.url <> '/ferramentas/eded0000-2222-0000-0000-000000000001?separador=manutencao' then raise exception 'FALHOU 1: ligação incorreta (%)', r.url; end if;

  select * into r from public.notificacoes
   where ferramenta_id = 'eded0000-2222-0000-0000-000000000002' and tipo = 'vencimento' and destinatario_id = 'eded0000-0000-0000-0000-000000000001';
  if r.titulo <> 'Licença vence hoje: Ferramenta T12 B' or r.corpo not like 'Vence hoje (%' then
    raise exception 'FALHOU 1: aviso da ferramenta B incorreto (% / %)', r.titulo, r.corpo;
  end if;

  select * into r from public.notificacoes
   where ferramenta_id = 'eded0000-2222-0000-0000-000000000003' and tipo = 'vencimento' and destinatario_id = 'eded0000-0000-0000-0000-000000000001';
  if r.titulo <> 'Manutenção vencida: Ferramenta T12 C' or r.corpo not like 'Venceu há 3 dias (%' then
    raise exception 'FALHOU 1: aviso da ferramenta C incorreto (% / %)', r.titulo, r.corpo;
  end if;
  raise notice 'OK 1: avisos de vencimento';
end $$;

-- 2. Correr outra vez não repete nada
do $$
begin
  if public.gerar_notificacoes(true) <> 0 then raise exception 'FALHOU 2: repetiu avisos'; end if;
  raise notice 'OK 2: sem repetições';
end $$;

-- 3. Alertas inativos e ferramentas arquivadas não geram avisos; renovar a data recomeça o ciclo
do $$
declare n integer;
begin
  update public.alertas_config set ativo = false, data_vencimento = (select dia + 5 from t12_hoje)
   where ferramenta_id = 'eded0000-2222-0000-0000-000000000004';
  perform public.gerar_notificacoes(true);
  select count(*) into n from public.notificacoes where ferramenta_id = 'eded0000-2222-0000-0000-000000000004';
  if n <> 0 then raise exception 'FALHOU 3: alerta inativo gerou % avisos', n; end if;

  update public.alertas_config set ativo = true where ferramenta_id = 'eded0000-2222-0000-0000-000000000004';
  update public.ferramentas set arquivada = true where id = 'eded0000-2222-0000-0000-000000000004';
  perform public.gerar_notificacoes(true);
  select count(*) into n from public.notificacoes where ferramenta_id = 'eded0000-2222-0000-0000-000000000004';
  if n <> 0 then raise exception 'FALHOU 3: ferramenta arquivada gerou % avisos', n; end if;

  -- Reativada, vence daqui a 5 dias: aplica-se o aviso dos 7
  update public.ferramentas set arquivada = false where id = 'eded0000-2222-0000-0000-000000000004';
  perform public.gerar_notificacoes(true);
  select count(*) into n from public.notificacoes
   where ferramenta_id = 'eded0000-2222-0000-0000-000000000004' and destinatario_id = 'eded0000-0000-0000-0000-000000000001' and corpo like 'Vence em 5 dias%';
  if n <> 1 then raise exception 'FALHOU 3: aviso dos 7 dias não criado (%)', n; end if;

  -- Renovada para daqui a 25 dias: novo ciclo, novo aviso
  update public.alertas_config set data_vencimento = (select dia + 25 from t12_hoje) where ferramenta_id = 'eded0000-2222-0000-0000-000000000001';
  perform public.gerar_notificacoes(true);
  select count(*) into n from public.notificacoes
   where ferramenta_id = 'eded0000-2222-0000-0000-000000000001' and tipo = 'vencimento' and destinatario_id = 'eded0000-0000-0000-0000-000000000001';
  if n <> 2 then raise exception 'FALHOU 3: data renovada devia dar 2 avisos no total, tem %', n; end if;
  raise notice 'OK 3: inativos, arquivadas e datas renovadas';
end $$;

-- 4. Fora do horário (08:00 às 20:00 de Lisboa) não cria avisos, a não ser que se force
do $$
declare hora integer := extract(hour from (now() at time zone 'Europe/Lisbon'))::integer; n integer;
begin
  update public.alertas_config set data_vencimento = (select dia + 2 from t12_hoje) where ferramenta_id = 'eded0000-2222-0000-0000-000000000003';
  perform public.gerar_notificacoes();
  select count(*) into n from public.notificacoes
   where ferramenta_id = 'eded0000-2222-0000-0000-000000000003' and tipo = 'vencimento' and destinatario_id = 'eded0000-0000-0000-0000-000000000001';
  if hora < 8 or hora >= 20 then
    if n <> 1 then raise exception 'FALHOU 4: criou avisos fora do horário (%)', n; end if;
    raise notice 'OK 4: fora do horário não cria avisos (hora %)', hora;
  else
    if n <> 2 then raise exception 'FALHOU 4: dentro do horário devia ter 2 avisos no total, tem %', n; end if;
    raise notice 'OK 4: dentro do horário cria avisos (hora %)', hora;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Devoluções em atraso e reservas em conflito
-- O Rui levanta a A (com prazo) e a B (indeterminada)
-- ---------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"eded0000-0000-0000-0000-000000000003","role":"authenticated"}', true);
select public.levantar_ferramenta('eded0000-2222-0000-0000-000000000001', now() + interval '1 day', false);
select public.levantar_ferramenta('eded0000-2222-0000-0000-000000000002', null, true);
reset role;

-- O prazo da A passou
update public.utilizacoes set devolucao_prevista = now() - interval '2 hours'
 where ferramenta_id = 'eded0000-2222-0000-0000-000000000001' and devolvido_em is null;

-- 5. Atraso: o utilizador recebe, e a gestão recebe uma vez
do $$
declare n integer; antes integer; r record;
begin
  perform public.gerar_notificacoes(true);

  select count(*) into n from public.notificacoes where tipo = 'atraso' and destinatario_id = 'eded0000-0000-0000-0000-000000000003';
  if n <> 1 then raise exception 'FALHOU 5: o utilizador recebeu % avisos de atraso', n; end if;
  select count(*) into n from public.notificacoes
   where tipo = 'atraso' and destinatario_id = 'eded0000-0000-0000-0000-000000000001' and ferramenta_id::text like 'eded0000-2222-%';
  if n <> 1 then raise exception 'FALHOU 5: a gestão recebeu % avisos de atraso', n; end if;
  if exists (select 1 from public.notificacoes where tipo = 'atraso' and destinatario_id = 'eded0000-0000-0000-0000-000000000002') then
    raise exception 'FALHOU 5: aviso de atraso para quem não tem a ferramenta';
  end if;

  select * into r from public.notificacoes
   where tipo = 'atraso' and destinatario_id = 'eded0000-0000-0000-0000-000000000001' and ferramenta_id = 'eded0000-2222-0000-0000-000000000001';
  if r.corpo not like 'Rui T12 devia ter devolvido até %' then raise exception 'FALHOU 5: texto da gestão incorreto (%)', r.corpo; end if;

  -- Entrega indeterminada nunca está em atraso
  if exists (select 1 from public.notificacoes where tipo = 'atraso' and ferramenta_id = 'eded0000-2222-0000-0000-000000000002') then
    raise exception 'FALHOU 5: entrega indeterminada marcada como atraso';
  end if;

  -- Repetir no mesmo dia não duplica
  select count(*) into antes from public.notificacoes where tipo = 'atraso';
  perform public.gerar_notificacoes(true);
  select count(*) into n from public.notificacoes where tipo = 'atraso';
  if n <> antes then raise exception 'FALHOU 5: repetiu avisos de atraso no mesmo dia'; end if;
  raise notice 'OK 5: devoluções em atraso';
end $$;

-- 6. Reserva em curso com a ferramenta na posse de outra pessoa: avisa quem a tem e a gestão
insert into public.reservas (ferramenta_id, utilizador_id, inicio, fim)
values ('eded0000-2222-0000-0000-000000000002', 'eded0000-0000-0000-0000-000000000002', now() - interval '1 hour', now() + interval '3 hours');
-- Reserva em curso de uma ferramenta disponível (C): não avisa
insert into public.reservas (ferramenta_id, utilizador_id, inicio, fim)
values ('eded0000-2222-0000-0000-000000000003', 'eded0000-0000-0000-0000-000000000002', now() - interval '1 hour', now() + interval '3 hours');
-- Reserva futura de uma ferramenta em uso (A): ainda não avisa
insert into public.reservas (ferramenta_id, utilizador_id, inicio, fim)
values ('eded0000-2222-0000-0000-000000000001', 'eded0000-0000-0000-0000-000000000002', now() + interval '2 hours', now() + interval '5 hours');

do $$
declare n integer; antes integer; r record;
begin
  perform public.gerar_notificacoes(true);

  select * into r from public.notificacoes
   where tipo = 'conflito_reserva' and destinatario_id = 'eded0000-0000-0000-0000-000000000003' and ferramenta_id = 'eded0000-2222-0000-0000-000000000002';
  if r is null then raise exception 'FALHOU 6: quem tem a ferramenta não foi avisado'; end if;
  if r.corpo not like 'Ana T12 reservou esta ferramenta a partir de %' or r.url <> '/minhas' then
    raise exception 'FALHOU 6: aviso a quem tem a ferramenta incorreto (%)', r.corpo;
  end if;

  select * into r from public.notificacoes
   where tipo = 'conflito_reserva' and destinatario_id = 'eded0000-0000-0000-0000-000000000001' and ferramenta_id = 'eded0000-2222-0000-0000-000000000002';
  if r is null or r.corpo <> 'Ana T12 tem a reserva em curso, mas a ferramenta está na posse de Rui T12.' then
    raise exception 'FALHOU 6: aviso à gestão incorreto (%)', r.corpo;
  end if;

  -- Quem reservou não recebe; a ferramenta disponível (C) e a reserva futura (A) não geram avisos
  if exists (select 1 from public.notificacoes where tipo = 'conflito_reserva' and destinatario_id = 'eded0000-0000-0000-0000-000000000002') then
    raise exception 'FALHOU 6: aviso de conflito para quem reservou';
  end if;
  if exists (
    select 1 from public.notificacoes
    where tipo = 'conflito_reserva' and ferramenta_id in ('eded0000-2222-0000-0000-000000000001', 'eded0000-2222-0000-0000-000000000003')
  ) then raise exception 'FALHOU 6: aviso de conflito sem conflito'; end if;

  select count(*) into antes from public.notificacoes where tipo = 'conflito_reserva';
  perform public.gerar_notificacoes(true);
  select count(*) into n from public.notificacoes where tipo = 'conflito_reserva';
  if n <> antes then raise exception 'FALHOU 6: repetiu avisos de reserva'; end if;

  -- Reserva cancelada não avisa
  insert into public.reservas (ferramenta_id, utilizador_id, inicio, fim, cancelada_em)
  values ('eded0000-2222-0000-0000-000000000002', 'eded0000-0000-0000-0000-000000000004', now() - interval '1 hour', now() + interval '3 hours', now());
  perform public.gerar_notificacoes(true);
  select count(*) into n from public.notificacoes where tipo = 'conflito_reserva';
  if n <> antes then raise exception 'FALHOU 6: reserva cancelada gerou aviso'; end if;
  raise notice 'OK 6: reservas em conflito';
end $$;

-- ---------------------------------------------------------------------
-- Transferência: a Ana levanta a B, que o Rui tinha
-- ---------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"eded0000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select public.levantar_ferramenta('eded0000-2222-0000-0000-000000000002', null, true, null, 'eded0000-0000-0000-0000-000000000003');
reset role;

-- 7. O Rui recebe o aviso; a Ana, que levantou, não
do $$
declare r record;
begin
  select * into r from public.notificacoes where tipo = 'transferencia' and ferramenta_id = 'eded0000-2222-0000-0000-000000000002';
  if r is null then raise exception 'FALHOU 7: sem aviso de transferência'; end if;
  if r.destinatario_id <> 'eded0000-0000-0000-0000-000000000003' then raise exception 'FALHOU 7: aviso para a pessoa errada'; end if;
  if r.titulo <> 'Ferramenta transferida: Ferramenta T12 B' or r.corpo not like 'Ana T12 levantou esta ferramenta.%' then
    raise exception 'FALHOU 7: texto incorreto (% / %)', r.titulo, r.corpo;
  end if;
  if (select count(*) from public.notificacoes where tipo = 'transferencia' and ferramenta_id = 'eded0000-2222-0000-0000-000000000002') <> 1 then
    raise exception 'FALHOU 7: avisos a mais';
  end if;
  raise notice 'OK 7: aviso de transferência';
end $$;

-- ---------------------------------------------------------------------
-- Acesso do utilizador (Rui)
-- ---------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"eded0000-0000-0000-0000-000000000003","role":"authenticated"}', true);

-- 8. Cada um lê só as suas notificações e não escreve diretamente
do $$
declare n integer;
begin
  select count(*) into n from public.notificacoes;
  if n < 3 then raise exception 'FALHOU 8: o utilizador vê % avisos (esperava atraso, reserva e transferência)', n; end if;
  if exists (select 1 from public.notificacoes where destinatario_id <> 'eded0000-0000-0000-0000-000000000003') then
    raise exception 'FALHOU 8: viu avisos de outros';
  end if;
  begin
    insert into public.notificacoes (destinatario_id, tipo, titulo, corpo, chave) values ('eded0000-0000-0000-0000-000000000003', 'teste', 'x', 'y', 'k');
    raise exception 'FALHOU 8: inseriu aviso diretamente';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  begin update public.notificacoes set lida_em = now();
    raise exception 'FALHOU 8: alterou avisos diretamente';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  begin delete from public.notificacoes;
    raise exception 'FALHOU 8: apagou avisos diretamente';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  raise notice 'OK 8: leitura própria, sem escrita direta';
end $$;

-- 9. Marcar como lidas: uma, ou todas as próprias
do $$
declare primeiro uuid; n integer; por_ler integer;
begin
  select id into primeiro from public.notificacoes order by criada_em, id limit 1;
  if public.marcar_notificacoes_lidas(array[primeiro]) <> 1 then raise exception 'FALHOU 9: não marcou a escolhida'; end if;
  if public.marcar_notificacoes_lidas(array[primeiro]) <> 0 then raise exception 'FALHOU 9: voltou a marcar a mesma'; end if;

  select count(*) into por_ler from public.notificacoes where lida_em is null;
  n := public.marcar_notificacoes_lidas();
  if n <> por_ler then raise exception 'FALHOU 9: marcou % de % por ler', n, por_ler; end if;
  if exists (select 1 from public.notificacoes where lida_em is null) then raise exception 'FALHOU 9: ficaram avisos por ler'; end if;
  raise notice 'OK 9: marcar como lidas';
end $$;

reset role;
do $$
begin
  if not exists (select 1 from public.notificacoes where destinatario_id = 'eded0000-0000-0000-0000-000000000001' and lida_em is null) then
    raise exception 'FALHOU 9: marcou avisos de outra pessoa';
  end if;
  raise notice 'OK 9: os avisos dos outros ficam por ler';
end $$;

-- 10. Aviso de teste e funções internas protegidas
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"eded0000-0000-0000-0000-000000000003","role":"authenticated"}', true);
do $$
declare id1 uuid; id2 uuid;
begin
  id1 := public.enviar_notificacao_teste();
  id2 := public.enviar_notificacao_teste();
  if id1 = id2 then raise exception 'FALHOU 10: avisos de teste repetidos'; end if;
  if (select count(*) from public.notificacoes where tipo = 'teste') <> 2 then raise exception 'FALHOU 10: avisos de teste em falta'; end if;

  begin perform public.gerar_notificacoes(true);
    raise exception 'FALHOU 10: utilizador executou gerar_notificacoes';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  begin perform public.limpar_notificacoes();
    raise exception 'FALHOU 10: utilizador executou limpar_notificacoes';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  begin perform public.reservar_notificacoes_push(10);
    raise exception 'FALHOU 10: utilizador executou reservar_notificacoes_push';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  begin perform public.concluir_envio_push(array[]::uuid[], array[]::uuid[]);
    raise exception 'FALHOU 10: utilizador executou concluir_envio_push';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  raise notice 'OK 10: teste e funções internas protegidas';
end $$;

-- 11. Dispositivos push: guardar, ver só os próprios, passar de um utilizador para outro, remover
do $$
declare n integer;
begin
  perform public.guardar_subscricao_push('https://fcm.googleapis.com/fcm/send/abc123', repeat('A', 87), repeat('B', 22), 'Chrome em Android');
  perform public.guardar_subscricao_push('https://fcm.googleapis.com/fcm/send/abc123', repeat('A', 87), repeat('B', 22), 'Chrome em Android');
  select count(*) into n from public.push_subscricoes;
  if n <> 1 then raise exception 'FALHOU 11: % dispositivos em vez de 1', n; end if;

  begin perform public.guardar_subscricao_push('http://inseguro.exemplo.pt/x', repeat('A', 87), repeat('B', 22));
    raise exception 'FALHOU 11: aceitou endpoint sem HTTPS';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  begin perform public.guardar_subscricao_push('https://fcm.googleapis.com/fcm/send/y', 'curta', repeat('B', 22));
    raise exception 'FALHOU 11: aceitou chave p256dh inválida';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;

  -- As chaves e o endereço nunca são visíveis para o cliente
  begin perform p256dh from public.push_subscricoes;
    raise exception 'FALHOU 11: leu a chave p256dh';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  begin perform endpoint from public.push_subscricoes;
    raise exception 'FALHOU 11: leu o endereço do dispositivo';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  raise notice 'OK 11: guardar dispositivos';
end $$;

-- A Ana usa o mesmo browser: o dispositivo passa a ser dela
select set_config('request.jwt.claims', '{"sub":"eded0000-0000-0000-0000-000000000002","role":"authenticated"}', true);
do $$
begin
  perform public.guardar_subscricao_push('https://fcm.googleapis.com/fcm/send/abc123', repeat('A', 87), repeat('B', 22), 'Chrome em Android');
  if (select count(*) from public.push_subscricoes) <> 1 then raise exception 'FALHOU 11: o dispositivo não passou para a Ana'; end if;
end $$;

-- O Rui deixa de o ver e não o consegue remover
select set_config('request.jwt.claims', '{"sub":"eded0000-0000-0000-0000-000000000003","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.push_subscricoes) <> 0 then raise exception 'FALHOU 11: o Rui ainda vê o dispositivo'; end if;
  perform public.remover_subscricao_push('https://fcm.googleapis.com/fcm/send/abc123');
end $$;
reset role;
do $$
begin
  if (select count(*) from public.push_subscricoes where endpoint = 'https://fcm.googleapis.com/fcm/send/abc123') <> 1 then
    raise exception 'FALHOU 11: removeu o dispositivo de outra pessoa';
  end if;
end $$;

-- A Ana remove o seu
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"eded0000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select public.remover_subscricao_push('https://fcm.googleapis.com/fcm/send/abc123');
reset role;
do $$
begin
  if exists (select 1 from public.push_subscricoes where endpoint = 'https://fcm.googleapis.com/fcm/send/abc123') then
    raise exception 'FALHOU 11: não removeu o próprio dispositivo';
  end if;
  raise notice 'OK 11: dispositivos passam de um utilizador para outro e só o dono remove';
end $$;

-- ---------------------------------------------------------------------
-- Fila de envio de push
-- ---------------------------------------------------------------------
-- 12. Reservar avisos: leva os dispositivos, conta tentativas, ignora o que é antigo
do $$
declare linhas integer; sem_dispositivo integer; tentativas integer;
begin
  insert into public.push_subscricoes (utilizador_id, endpoint, p256dh, auth)
  values ('eded0000-0000-0000-0000-000000000003', 'https://fcm.googleapis.com/fcm/send/rui-1', repeat('C', 87), repeat('D', 22)),
         ('eded0000-0000-0000-0000-000000000003', 'https://fcm.googleapis.com/fcm/send/rui-2', repeat('C', 87), repeat('D', 22));

  -- Isola o teste: tudo o que não é do Rui conta como já enviado
  update public.notificacoes set push_enviado_em = now() where destinatario_id <> 'eded0000-0000-0000-0000-000000000003';
  -- O aviso de atraso do Rui é de há 3 dias: já não se envia
  update public.notificacoes set criada_em = now() - interval '3 days' where tipo = 'atraso' and destinatario_id = 'eded0000-0000-0000-0000-000000000003';

  select count(*), count(*) filter (where subscricao_id is null) into linhas, sem_dispositivo from public.reservar_notificacoes_push(200);
  -- Do Rui: conflito de reserva, transferência e 2 testes, cada um com 2 dispositivos
  if linhas <> 8 or sem_dispositivo <> 0 then raise exception 'FALHOU 12: % linhas e % sem dispositivo (esperava 8 e 0)', linhas, sem_dispositivo; end if;

  select min(push_tentativas) into tentativas from public.notificacoes
   where destinatario_id = 'eded0000-0000-0000-0000-000000000003' and criada_em > now() - interval '2 days';
  if tentativas <> 1 then raise exception 'FALHOU 12: tentativas % em vez de 1', tentativas; end if;

  -- Um aviso de quem não tem dispositivos aparece com a subscrição vazia
  update public.notificacoes set push_enviado_em = null, push_tentativas = 0
   where destinatario_id = 'eded0000-0000-0000-0000-000000000001' and tipo = 'atraso' and ferramenta_id = 'eded0000-2222-0000-0000-000000000001';
  select count(*) filter (where subscricao_id is null) into sem_dispositivo from public.reservar_notificacoes_push(200);
  if sem_dispositivo <> 1 then raise exception 'FALHOU 12: aviso sem dispositivos não apareceu (%)', sem_dispositivo; end if;
  raise notice 'OK 12: reservar avisos por enviar';
end $$;

-- 13. Concluir: marca os enviados, apaga os dispositivos expirados, e deixa de reservar ao fim de 3 tentativas
do $$
declare ids uuid[]; expirado uuid; transf uuid; tentativas integer;
begin
  select array_agg(id) into ids from public.notificacoes where destinatario_id = 'eded0000-0000-0000-0000-000000000003' and tipo = 'teste';
  select id into expirado from public.push_subscricoes where endpoint = 'https://fcm.googleapis.com/fcm/send/rui-1';
  perform public.concluir_envio_push(ids, array[expirado]);

  if exists (select 1 from public.notificacoes where id = any(ids) and push_enviado_em is null) then raise exception 'FALHOU 13: avisos não marcados como enviados'; end if;
  if exists (select 1 from public.push_subscricoes where id = expirado) then raise exception 'FALHOU 13: dispositivo expirado não foi apagado'; end if;
  if (select count(*) from public.push_subscricoes where utilizador_id = 'eded0000-0000-0000-0000-000000000003') <> 1 then
    raise exception 'FALHOU 13: apagou dispositivos a mais';
  end if;

  -- O aviso da transferência nunca é concluído: ao fim de 3 tentativas deixa de ser reservado
  select id into transf from public.notificacoes where destinatario_id = 'eded0000-0000-0000-0000-000000000003' and tipo = 'transferencia';
  for i in 1..6 loop perform public.reservar_notificacoes_push(200); end loop;
  select push_tentativas into tentativas from public.notificacoes where id = transf;
  if tentativas <> 3 then raise exception 'FALHOU 13: % tentativas em vez de 3', tentativas; end if;
  raise notice 'OK 13: concluir envio e limite de tentativas';
end $$;

-- 14. Limpeza dos avisos com mais de 180 dias
do $$
declare envelhecidos integer; apagados integer;
begin
  update public.notificacoes set criada_em = now() - interval '200 days' where tipo = 'vencimento' and ferramenta_id::text like 'eded0000-2222-%';
  get diagnostics envelhecidos = row_count;
  apagados := public.limpar_notificacoes();
  if apagados <> envelhecidos then raise exception 'FALHOU 14: apagou % avisos em vez de %', apagados, envelhecidos; end if;
  if exists (select 1 from public.notificacoes where criada_em < now() - interval '180 days') then raise exception 'FALHOU 14: ficaram avisos antigos'; end if;
  raise notice 'OK 14: limpeza';
end $$;

do $$ begin raise notice 'TODOS OS TESTES PASSARAM'; end $$;

rollback;
