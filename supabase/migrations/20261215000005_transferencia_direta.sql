-- =====================================================================
-- Task 6 (complemento): transferência direta entre utilizadores
-- Qualquer utilizador pode levantar uma ferramenta que está na posse de outra
-- pessoa: a posse passa para si, sem passar pela ferramentaria.
-- Executar no SQL Editor depois de 20261215000004_utilizacoes.sql
-- =====================================================================

-- As funções mudam de assinatura (novo parâmetro): remove as versões anteriores
drop function if exists public.levantar_ferramenta(uuid, timestamptz, boolean, text);
drop function if exists public.atribuir_ferramenta(uuid, uuid, timestamptz, boolean, text);
drop function if exists public.abrir_utilizacao(uuid, uuid, timestamptz, boolean, text, boolean);

-- ---------------------------------------------------------------------
-- Função interna: abre uma utilização, transferindo se a ferramenta estiver em uso.
--
-- p_posse_esperada é quem a aplicação mostrou como detentor no momento do pedido
-- (null se estava disponível). Se a ferramenta tiver mudado de mãos entretanto,
-- o pedido é recusado, para ninguém tirar a ferramenta a outra pessoa sem querer.
-- ---------------------------------------------------------------------
create or replace function public.abrir_utilizacao(
  p_ferramenta     uuid,
  p_utilizador     uuid,
  p_prevista       timestamptz,
  p_indeterminada  boolean,
  p_notas          text,
  p_posse_esperada uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_f      public.ferramentas;
  v_id     uuid;
  v_atual  text;
  v_novo   text;
begin
  if p_indeterminada and p_prevista is not null then
    raise exception 'Escolha uma data prevista de entrega ou entrega indeterminada, não ambas.' using errcode = 'P0001';
  end if;
  if not p_indeterminada and p_prevista is null then
    raise exception 'Indique a data prevista de entrega ou escolha entrega indeterminada.' using errcode = 'P0001';
  end if;
  if p_prevista is not null and p_prevista <= now() then
    raise exception 'A data prevista de entrega tem de ser futura.' using errcode = 'P0001';
  end if;

  -- Bloqueia a linha: pedidos simultâneos para a mesma ferramenta ficam em fila
  select * into v_f from public.ferramentas where id = p_ferramenta for update;
  if not found then
    raise exception 'A ferramenta não existe.' using errcode = 'P0001';
  end if;
  if v_f.arquivada then
    raise exception 'A ferramenta está arquivada.' using errcode = 'P0001';
  end if;
  if v_f.disponibilidade = 'indisponivel' then
    raise exception 'A ferramenta está indisponível e não pode ser levantada.' using errcode = 'P0001';
  end if;

  if v_f.disponibilidade = 'em_uso' then
    if v_f.utilizador_em_posse = p_utilizador then
      raise exception 'A ferramenta já está na posse deste utilizador.' using errcode = 'P0001';
    end if;
    if v_f.utilizador_em_posse is distinct from p_posse_esperada then
      select nome into v_atual from public.perfis where id = v_f.utilizador_em_posse;
      raise exception 'A ferramenta mudou de mãos entretanto e está agora na posse de %. Atualize a página e confirme.',
        coalesce(v_atual, 'outro utilizador') using errcode = 'P0001';
    end if;

    -- Transferência: fecha a utilização anterior e abre a nova
    select nome into v_novo from public.perfis where id = p_utilizador;
    update public.utilizacoes
    set devolvido_em = now(),
        devolvido_por = (select auth.uid()),
        notas_devolucao = 'Transferida para ' || coalesce(v_novo, 'outro utilizador') || '.'
    where ferramenta_id = p_ferramenta and devolvido_em is null;
  end if;

  insert into public.utilizacoes (ferramenta_id, utilizador_id, registado_por, devolucao_prevista, indeterminada, notas)
  values (p_ferramenta, p_utilizador, (select auth.uid()), p_prevista, p_indeterminada, nullif(trim(p_notas), ''))
  returning id into v_id;

  update public.ferramentas
  set disponibilidade = 'em_uso', utilizador_em_posse = p_utilizador
  where id = p_ferramenta;

  return v_id;
end;
$$;

-- ---------------------------------------------------------------------
-- Levantar: qualquer utilizador ativo, para si próprio (mesmo que a ferramenta
-- esteja na posse de outra pessoa)
-- ---------------------------------------------------------------------
create or replace function public.levantar_ferramenta(
  p_ferramenta         uuid,
  p_devolucao_prevista timestamptz default null,
  p_indeterminada      boolean default false,
  p_notas              text default null,
  p_posse_esperada     uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.e_ativo() then
    raise exception 'Não tem permissão para levantar ferramentas.' using errcode = '42501';
  end if;
  return public.abrir_utilizacao(
    p_ferramenta, (select auth.uid()), p_devolucao_prevista, p_indeterminada, p_notas, p_posse_esperada
  );
end;
$$;

-- ---------------------------------------------------------------------
-- Atribuir: administrador e responsável, a qualquer utilizador ativo
-- ---------------------------------------------------------------------
create or replace function public.atribuir_ferramenta(
  p_ferramenta         uuid,
  p_utilizador         uuid,
  p_devolucao_prevista timestamptz default null,
  p_indeterminada      boolean default false,
  p_notas              text default null,
  p_posse_esperada     uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.e_gestor() then
    raise exception 'Apenas administradores e responsáveis podem atribuir ferramentas.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.perfis where id = p_utilizador and ativo) then
    raise exception 'O utilizador não existe ou a conta está desativada.' using errcode = 'P0001';
  end if;
  return public.abrir_utilizacao(
    p_ferramenta, p_utilizador, p_devolucao_prevista, p_indeterminada, p_notas, p_posse_esperada
  );
end;
$$;

revoke execute on function public.abrir_utilizacao(uuid, uuid, timestamptz, boolean, text, uuid) from public, anon, authenticated;
revoke execute on function public.levantar_ferramenta(uuid, timestamptz, boolean, text, uuid) from public, anon;
revoke execute on function public.atribuir_ferramenta(uuid, uuid, timestamptz, boolean, text, uuid) from public, anon;
grant execute on function public.levantar_ferramenta(uuid, timestamptz, boolean, text, uuid) to authenticated;
grant execute on function public.atribuir_ferramenta(uuid, uuid, timestamptz, boolean, text, uuid) to authenticated;
