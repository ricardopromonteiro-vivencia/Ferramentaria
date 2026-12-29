-- =====================================================================
-- Atribuir a uma filial, agente ou departamento (destino externo)
-- Executar no SQL Editor depois de 20261215000018_anexos_por_link.sql
--
-- Regras:
--   * Quem atribui (administrador ou responsável) fica registado como o responsável
--     pela ferramenta: utilizacoes.utilizador_id = quem atribuiu, externo = true.
--   * As notas são obrigatórias (para onde vai e ao cuidado de quem).
--   * A data prevista de devolução é obrigatória (não pode ser indeterminada).
--   * No dia da devolução prevista, o responsável e a gestão recebem um aviso.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Colunas
-- ---------------------------------------------------------------------
alter table public.utilizacoes add column externo boolean not null default false;
alter table public.ferramentas add column posse_externa boolean not null default false;

alter table public.utilizacoes add constraint utilizacoes_externo_coerente check (
  not externo or (not indeterminada and char_length(trim(coalesce(notas, ''))) > 0)
);

comment on column public.utilizacoes.externo is
  'Verdadeiro quando a ferramenta foi para uma filial, agente ou departamento. utilizador_id é quem a atribuiu.';

-- Quando a ferramenta deixa de estar na posse de alguém, deixa de estar numa posse externa
create or replace function public.limpar_posse_externa()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.utilizador_em_posse is null then
    new.posse_externa := false;
  end if;
  return new;
end;
$$;

create trigger ferramentas_limpar_posse_externa
  before insert or update on public.ferramentas
  for each row execute function public.limpar_posse_externa();

-- ---------------------------------------------------------------------
-- Avisos: novo tipo
-- ---------------------------------------------------------------------
alter table public.notificacoes drop constraint notificacoes_tipo_check;
alter table public.notificacoes add constraint notificacoes_tipo_check
  check (tipo in ('vencimento', 'atraso', 'conflito_reserva', 'transferencia', 'teste', 'devolucao_prevista'));

-- ---------------------------------------------------------------------
-- abrir_utilizacao: ganha p_externo (versão da 0010 com o destino externo)
-- ---------------------------------------------------------------------
drop function if exists public.abrir_utilizacao(uuid, uuid, timestamptz, boolean, text, uuid);

create or replace function public.abrir_utilizacao(
  p_ferramenta     uuid,
  p_utilizador     uuid,
  p_prevista       timestamptz,
  p_indeterminada  boolean,
  p_notas          text,
  p_posse_esperada uuid,
  p_externo        boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_f       public.ferramentas;
  v_id      uuid;
  v_antiga  uuid;
  v_atual   text;
  v_novo    text;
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
  if p_externo and p_indeterminada then
    raise exception 'Para uma filial, agente ou departamento, a data prevista de devolução é obrigatória.' using errcode = 'P0001';
  end if;
  if p_externo and char_length(trim(coalesce(p_notas, ''))) = 0 then
    raise exception 'Nas notas, indique para onde vai a ferramenta e ao cuidado de quem.' using errcode = 'P0001';
  end if;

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
    -- Uma nova atribuição a uma entidade externa pode ser feita por quem já tem a ferramenta
    if v_f.utilizador_em_posse = p_utilizador and not p_externo then
      raise exception 'A ferramenta já está na posse deste utilizador.' using errcode = 'P0001';
    end if;
    if v_f.utilizador_em_posse is distinct from p_posse_esperada then
      select nome into v_atual from public.perfis where id = v_f.utilizador_em_posse;
      raise exception 'A ferramenta mudou de mãos entretanto e está agora na posse de %. Atualize a página e confirme.',
        coalesce(v_atual, 'outro utilizador') using errcode = 'P0001';
    end if;

    -- Transferência: fecha a utilização anterior e avisa quem tinha a ferramenta
    if p_externo then
      v_novo := 'uma filial, agente ou departamento';
    else
      select nome into v_novo from public.perfis where id = p_utilizador;
    end if;
    update public.utilizacoes
    set devolvido_em = now(),
        devolvido_por = (select auth.uid()),
        notas_devolucao = 'Transferida para ' || coalesce(v_novo, 'outro utilizador') || '.'
    where ferramenta_id = p_ferramenta and devolvido_em is null
    returning id into v_antiga;

    if v_f.utilizador_em_posse is distinct from (select auth.uid()) then
      insert into public.notificacoes (destinatario_id, tipo, titulo, corpo, url, ferramenta_id, chave)
      values (
        v_f.utilizador_em_posse, 'transferencia', 'Ferramenta transferida: ' || v_f.nome,
        case when p_externo then 'A ferramenta foi enviada para ' || v_novo
             else coalesce(v_novo, 'Outro utilizador') || ' levantou esta ferramenta' end
          || '. Deixa de a ter registada em seu nome.',
        '/minhas', v_f.id, 'transf:' || v_antiga
      )
      on conflict (destinatario_id, chave) do nothing;
    end if;
  end if;

  insert into public.utilizacoes (ferramenta_id, utilizador_id, registado_por, devolucao_prevista, indeterminada, notas, externo)
  values (p_ferramenta, p_utilizador, (select auth.uid()), p_prevista, p_indeterminada, nullif(trim(p_notas), ''), p_externo)
  returning id into v_id;

  update public.ferramentas
  set disponibilidade = 'em_uso', utilizador_em_posse = p_utilizador, posse_externa = p_externo
  where id = p_ferramenta;

  return v_id;
end;
$$;

revoke execute on function public.abrir_utilizacao(uuid, uuid, timestamptz, boolean, text, uuid, boolean) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- atribuir_ferramenta: p_externo. Com p_externo, p_utilizador é ignorado:
-- o responsável é quem atribui.
-- ---------------------------------------------------------------------
drop function if exists public.atribuir_ferramenta(uuid, uuid, timestamptz, boolean, text, uuid, public.estado_conservacao);

create or replace function public.atribuir_ferramenta(
  p_ferramenta         uuid,
  p_utilizador         uuid default null,
  p_devolucao_prevista timestamptz default null,
  p_indeterminada      boolean default false,
  p_notas              text default null,
  p_posse_esperada     uuid default null,
  p_estado_conservacao public.estado_conservacao default null,
  p_externo            boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id          uuid;
  v_utilizador  uuid := p_utilizador;
begin
  if not public.e_gestor() then
    raise exception 'Apenas administradores e responsáveis podem atribuir ferramentas.' using errcode = '42501';
  end if;
  if p_externo then
    v_utilizador := (select auth.uid());
  elsif v_utilizador is null or not exists (select 1 from public.perfis where id = v_utilizador and ativo) then
    raise exception 'O utilizador não existe ou a conta está desativada.' using errcode = 'P0001';
  end if;
  v_id := public.abrir_utilizacao(
    p_ferramenta, v_utilizador, p_devolucao_prevista, p_indeterminada, p_notas, p_posse_esperada, p_externo
  );
  perform public.aplicar_estado_conservacao_na_posse(p_ferramenta, p_estado_conservacao, 'Indicado ao atribuir a ferramenta.');
  return v_id;
end;
$$;

revoke execute on function public.atribuir_ferramenta(uuid, uuid, timestamptz, boolean, text, uuid, public.estado_conservacao, boolean) from public, anon;
grant execute on function public.atribuir_ferramenta(uuid, uuid, timestamptz, boolean, text, uuid, public.estado_conservacao, boolean) to authenticated;

-- ---------------------------------------------------------------------
-- Aviso automático no dia da devolução prevista
--
-- gerar_notificacoes passa a chamar também esta parte. A função anterior mantém-se
-- (renomeada) para não duplicar o seu código.
-- ---------------------------------------------------------------------
alter function public.gerar_notificacoes(boolean) rename to gerar_notificacoes_base;

create or replace function public.gerar_notificacoes(p_forcar boolean default false)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hoje  date := (now() at time zone 'Europe/Lisbon')::date;
  v_hora  integer := extract(hour from (now() at time zone 'Europe/Lisbon'))::integer;
  v_total integer;
  v_n     integer;
begin
  v_total := public.gerar_notificacoes_base(p_forcar);
  if not p_forcar and (v_hora < 8 or v_hora >= 20) then
    return v_total;
  end if;

  -- No dia previsto para a devolução a uma filial, agente ou departamento:
  -- avisa quem atribuiu e a gestão, uma vez por destinatário.
  insert into public.notificacoes (destinatario_id, tipo, titulo, corpo, url, ferramenta_id, chave)
  select
    d.id,
    'devolucao_prevista',
    'Devolução prevista hoje: ' || f.nome,
    'Prevista para ' || to_char(u.devolucao_prevista at time zone 'Europe/Lisbon', 'HH24:MI')
      || '. Destino: ' || left(u.notas, 300),
    case when d.id = u.utilizador_id then '/minhas' else '/ferramentas/' || u.ferramenta_id || '?separador=utilizacao' end,
    u.ferramenta_id,
    'devprev:' || u.id
  from public.utilizacoes u
  join public.ferramentas f on f.id = u.ferramenta_id
  cross join lateral (
    select p.id from public.perfis p
    where p.ativo and (p.id = u.utilizador_id or p.papel in ('responsavel', 'administrador'))
  ) d
  where u.externo and u.devolvido_em is null and not f.arquivada
    and (u.devolucao_prevista at time zone 'Europe/Lisbon')::date = v_hoje
  on conflict (destinatario_id, chave) do nothing;
  get diagnostics v_n = row_count;
  return v_total + v_n;
end;
$$;

revoke execute on function public.gerar_notificacoes(boolean) from public, anon, authenticated;
