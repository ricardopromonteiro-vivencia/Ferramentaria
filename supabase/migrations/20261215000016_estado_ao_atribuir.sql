-- =====================================================================
-- Estado do equipamento ao atribuir e ao transferir
-- Executar no SQL Editor depois de 20261215000015_estado_ao_levantar.sql
--
-- atribuir_ferramenta (usada também para transferir) ganha p_estado_conservacao, como
-- levantar_ferramenta na 0015. A lógica comum passa para uma função interna.
-- O parâmetro é opcional na base de dados para não quebrar chamadas antigas: sem ele,
-- o estado de conservação não muda.
-- =====================================================================

-- Função interna: aplica o estado indicado, se diferir do registado, e deixa-o no histórico.
-- Só é chamada por funções que já validaram e bloquearam a ferramenta na mesma transação.
create or replace function public.aplicar_estado_conservacao_na_posse(
  p_ferramenta uuid,
  p_estado     public.estado_conservacao,
  p_nota       text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_antes public.estado_conservacao;
begin
  if p_estado is null then
    return;
  end if;
  select estado_conservacao into v_antes from public.ferramentas where id = p_ferramenta;
  if v_antes is distinct from p_estado then
    update public.ferramentas set estado_conservacao = p_estado where id = p_ferramenta;
    insert into public.historico_estado (ferramenta_id, tipo, estado_anterior, estado_novo, nota, autor_id)
    values (p_ferramenta, 'conservacao', v_antes::text, p_estado::text, p_nota, (select auth.uid()));
  end if;
end;
$$;

revoke execute on function public.aplicar_estado_conservacao_na_posse(uuid, public.estado_conservacao, text) from public, anon, authenticated;

-- Levantar: mesma assinatura da 0015, agora com a função interna
create or replace function public.levantar_ferramenta(
  p_ferramenta         uuid,
  p_devolucao_prevista timestamptz default null,
  p_indeterminada      boolean default false,
  p_notas              text default null,
  p_posse_esperada     uuid default null,
  p_estado_conservacao public.estado_conservacao default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not public.e_ativo() then
    raise exception 'Não tem permissão para levantar ferramentas.' using errcode = '42501';
  end if;
  v_id := public.abrir_utilizacao(
    p_ferramenta, (select auth.uid()), p_devolucao_prevista, p_indeterminada, p_notas, p_posse_esperada
  );
  perform public.aplicar_estado_conservacao_na_posse(p_ferramenta, p_estado_conservacao, 'Indicado ao levantar a ferramenta.');
  return v_id;
end;
$$;

-- Atribuir (e transferir): muda de assinatura
drop function if exists public.atribuir_ferramenta(uuid, uuid, timestamptz, boolean, text, uuid);

create or replace function public.atribuir_ferramenta(
  p_ferramenta         uuid,
  p_utilizador         uuid,
  p_devolucao_prevista timestamptz default null,
  p_indeterminada      boolean default false,
  p_notas              text default null,
  p_posse_esperada     uuid default null,
  p_estado_conservacao public.estado_conservacao default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not public.e_gestor() then
    raise exception 'Apenas administradores e responsáveis podem atribuir ferramentas.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.perfis where id = p_utilizador and ativo) then
    raise exception 'O utilizador não existe ou a conta está desativada.' using errcode = 'P0001';
  end if;
  v_id := public.abrir_utilizacao(
    p_ferramenta, p_utilizador, p_devolucao_prevista, p_indeterminada, p_notas, p_posse_esperada
  );
  perform public.aplicar_estado_conservacao_na_posse(p_ferramenta, p_estado_conservacao, 'Indicado ao atribuir a ferramenta.');
  return v_id;
end;
$$;

revoke execute on function public.atribuir_ferramenta(uuid, uuid, timestamptz, boolean, text, uuid, public.estado_conservacao) from public, anon;
grant execute on function public.atribuir_ferramenta(uuid, uuid, timestamptz, boolean, text, uuid, public.estado_conservacao) to authenticated;
