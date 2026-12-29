-- =====================================================================
-- Testes de segurança (migração 0017) e verificação da configuração da base de dados
-- Executar no SQL Editor depois da migração 0017. Pode ser repetido em produção.
-- Corre numa transação e faz ROLLBACK no fim: não deixa dados.
-- Sucesso: termina sem erro. Falha: erro a começar por "FALHOU n".
-- =====================================================================
begin;

-- 1. Todas as tabelas do schema public têm RLS ligado
do $$
declare t text;
begin
  select string_agg(c.relname, ', ') into t
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity;
  if t is not null then raise exception 'FALHOU 1: tabelas sem RLS: %', t; end if;
  raise notice 'OK 1: RLS ligado em todas as tabelas';
end $$;

-- 2. O papel anon (sem sessão) não tem acesso a nenhuma tabela
do $$
declare t text;
begin
  select string_agg(distinct table_name, ', ') into t
  from information_schema.role_table_grants
  where grantee = 'anon' and table_schema = 'public';
  if t is not null then raise exception 'FALHOU 2: o anon tem privilégios nas tabelas: %', t; end if;
  raise notice 'OK 2: anon sem acesso às tabelas';
end $$;

-- 3. O papel anon não pode executar nenhuma função do schema public
do $$
declare t text;
begin
  select string_agg(p.oid::regprocedure::text, ', ') into t
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prokind = 'f'
    and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
    and has_function_privilege('anon', p.oid, 'execute');
  if t is not null then raise exception 'FALHOU 3: o anon pode executar: %', t; end if;
  raise notice 'OK 3: anon sem acesso às funções';
end $$;

-- 4. Funções security definer têm search_path fixo (evita sequestro de funções e tabelas)
do $$
declare t text;
begin
  select string_agg(p.oid::regprocedure::text, ', ') into t
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef
    and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%');
  if t is not null then raise exception 'FALHOU 4: security definer sem search_path: %', t; end if;
  raise notice 'OK 4: search_path fixo nas funções security definer';
end $$;

-- 5. Os buckets da aplicação (fotos e anexos) são privados.
-- Outros buckets públicos (por exemplo, criados à mão no painel) não falham o teste, mas são avisados:
-- um bucket público é legível por qualquer pessoa na internet que conheça o endereço, sem sessão.
do $$
declare t text; o text;
begin
  select string_agg(id, ', ') into t from storage.buckets where public and id in ('fotos', 'anexos');
  if t is not null then raise exception 'FALHOU 5: buckets da aplicação públicos: %', t; end if;
  select string_agg(id, ', ') into o from storage.buckets where public and id not in ('fotos', 'anexos');
  if o is not null then
    raise warning 'ATENÇÃO 5: buckets públicos fora da aplicação: %. Confirme que só têm ficheiros que podem ser vistos por qualquer pessoa.', o;
  end if;
  raise notice 'OK 5: buckets da aplicação privados';
end $$;

-- 6. Funções de trigger e de limite não são chamáveis pela API
do $$
begin
  if has_function_privilege('authenticated', 'public.proteger_perfil()', 'execute')
     or has_function_privilege('authenticated', 'public.definir_atualizado_em()', 'execute')
     or has_function_privilege('authenticated', 'public.impedir_alteracao_auditoria()', 'execute') then
    raise exception 'FALHOU 6: funções de trigger executáveis por utilizadores';
  end if;
  if has_function_privilege('authenticated', 'public.consumir_limite(text, integer, interval)', 'execute')
     or has_function_privilege('anon', 'public.consumir_limite(text, integer, interval)', 'execute') then
    raise exception 'FALHOU 6: consumir_limite executável por utilizadores';
  end if;
  if has_table_privilege('authenticated', 'public.limites_pedidos', 'select')
     or has_table_privilege('anon', 'public.limites_pedidos', 'select') then
    raise exception 'FALHOU 6: limites_pedidos legível por utilizadores';
  end if;
  raise notice 'OK 6: funções internas protegidas';
end $$;

-- 7. Limite de pedidos: respeita o máximo e recomeça quando a janela acaba
do $$
declare r1 boolean; r2 boolean; r3 boolean; r4 boolean;
begin
  r1 := public.consumir_limite('t17:a', 2, interval '1 hour');
  r2 := public.consumir_limite('t17:a', 2, interval '1 hour');
  r3 := public.consumir_limite('t17:a', 2, interval '1 hour');
  if not (r1 and r2) or r3 then raise exception 'FALHOU 7: limite de 2 não respeitado (% % %)', r1, r2, r3; end if;
  -- Chaves diferentes não se misturam
  if not public.consumir_limite('t17:b', 2, interval '1 hour') then raise exception 'FALHOU 7: chaves misturadas'; end if;
  -- Janela terminada: recomeça
  update public.limites_pedidos set janela_inicio = now() - interval '2 hours' where chave = 't17:a';
  r4 := public.consumir_limite('t17:a', 2, interval '1 hour');
  if not r4 then raise exception 'FALHOU 7: a janela não recomeçou'; end if;
  begin
    perform public.consumir_limite('t17:c', 0, interval '1 hour');
    raise exception 'FALHOU 7: aceitou máximo 0';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  raise notice 'OK 7: limite de pedidos';
end $$;

-- Utilizador de teste
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data)
values ('00000000-0000-0000-0000-000000000000', 'f7f70000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'util.t17@exemplo.pt', '{"nome":"Util T17"}');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"f7f70000-0000-0000-0000-000000000001","role":"authenticated"}', true);

-- 8. Push: só serviços de push conhecidos
do $$
begin
  perform public.guardar_subscricao_push('https://fcm.googleapis.com/fcm/send/t17-ok', repeat('A', 87), repeat('B', 22));
  perform public.guardar_subscricao_push('https://updates.push.services.mozilla.com/wpush/v2/t17', repeat('A', 87), repeat('B', 22));

  begin perform public.guardar_subscricao_push('https://push.exemplo.pt/x', repeat('A', 87), repeat('B', 22));
    raise exception 'FALHOU 8: aceitou um endereço desconhecido';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;

  begin perform public.guardar_subscricao_push('https://fcm.googleapis.com@servidor-interno.local/x', repeat('A', 87), repeat('B', 22));
    raise exception 'FALHOU 8: aceitou um endereço com @';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;

  begin perform public.guardar_subscricao_push('https://169.254.169.254/latest/meta-data/', repeat('A', 87), repeat('B', 22));
    raise exception 'FALHOU 8: aceitou um endereço interno';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;

  -- O mesmo endereço atualiza-se, não conta duas vezes
  perform public.guardar_subscricao_push('https://fcm.googleapis.com/fcm/send/t17-ok', repeat('A', 87), repeat('B', 22));
  raise notice 'OK 8: endereços de push validados';
end $$;

-- 9. Push: no máximo 10 dispositivos por utilizador (já tem 2)
do $$
begin
  for i in 3..10 loop
    perform public.guardar_subscricao_push('https://fcm.googleapis.com/fcm/send/t17-' || i, repeat('A', 87), repeat('B', 22));
  end loop;
  begin perform public.guardar_subscricao_push('https://fcm.googleapis.com/fcm/send/t17-11', repeat('A', 87), repeat('B', 22));
    raise exception 'FALHOU 9: aceitou o 11.º dispositivo';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  raise notice 'OK 9: máximo de 10 dispositivos';
end $$;

-- 10. Notificação de teste: 5 por hora
do $$
begin
  for i in 1..5 loop
    perform public.enviar_notificacao_teste();
  end loop;
  begin perform public.enviar_notificacao_teste();
    raise exception 'FALHOU 10: aceitou a 6.ª notificação de teste';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  raise notice 'OK 10: limite das notificações de teste';
end $$;

reset role;
rollback;
